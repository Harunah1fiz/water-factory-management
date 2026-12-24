from decimal import Decimal
from uuid import uuid4
from zoneinfo import ZoneInfo

from django.db import transaction
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers as s
from rest_framework.decorators import api_view
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from .models import (
    ExpenseRecord,
    CustomerAccount,
    CommissionPolicy,
    DailySettlement,
    DailyDistribution,
    DailyDistributionLine,
    DispatchRecord,
    DistributionRoute,
    DriverCommission,
    FactoryTruck,
    FinishedStockAccount,
    FinishedStockMovement,
    FleetDriver,
    SettlementEvent,
)
from .serializers import (
    DispatchRecordSerializer,
    FactoryTruckSerializer,
    FleetDriverSerializer,
)


def require(condition, message):
    if not condition:
        raise ValidationError({"error": message})


def validate(serializer):
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


class RouteSerializer(s.ModelSerializer):
    class Meta:
        model = DistributionRoute
        fields = "__all__"
        extra_kwargs = {"price": {"min_value": Decimal("0.01")}}


class PolicySerializer(s.ModelSerializer):
    class Meta:
        model = CommissionPolicy
        exclude = ["id"]
        extra_kwargs = {
            k: {"min_value": Decimal(0)} for k in ("sales_rate", "loading_rate")
        }


@api_view(["GET", "PATCH"])
@transaction.atomic
def policy(request):
    row, _ = CommissionPolicy.objects.get_or_create(pk=1)
    if request.method == "PATCH":
        serializer = PolicySerializer(row, data=request.data, partial=True)
        validate(serializer)
        serializer.save()
    return Response(PolicySerializer(row).data)


@api_view(["GET", "POST", "PATCH"])
@transaction.atomic
def register(request, kind, key=None):
    model, serializer = {
        "routes": (DistributionRoute, RouteSerializer),
        "drivers": (FleetDriver, FleetDriverSerializer),
        "trucks": (FactoryTruck, FactoryTruckSerializer),
    }[kind]
    if request.method == "GET":
        if key is not None:
            field = "pk" if kind == "routes" else "external_id"
            return Response(serializer(get_object_or_404(model, **{field: key})).data)
        return Response(serializer(model.objects.order_by("pk"), many=True).data)
    require(isinstance(request.data, dict), "Expected a JSON object.")
    require(
        (key is None) == (request.method == "POST"),
        "Use PATCH on a specific record to edit.",
    )
    lookup = "pk" if kind == "routes" else "external_id"
    row = (
        get_object_or_404(model.objects.select_for_update(), **{lookup: key})
        if key is not None
        else None
    )
    data = request.data.copy()
    if kind != "routes":
        data["external_id"] = key or data.get("external_id") or str(uuid4())
    if kind == "drivers":
        require(
            not data.pop("assigned_truck_id", ""), "Manage assignments on the truck."
        )
    if kind == "drivers" and data.get("phone"):
        import re

        require(
            re.fullmatch(r"[+]?[-0-9 ()]+", str(data["phone"]))
            and 7 <= len(re.sub(r"[^0-9]", "", data["phone"])) <= 15,
            "Enter a valid phone number.",
        )
    form = serializer(row, data=data, partial=bool(key))
    values = validate(form)
    if kind == "trucks":
        require(values.get("capacity_bags", 1) > 0, "Capacity must be positive.")
        require(values.get("status") != "on_trip", "Only dispatch can start a trip.")
        if row:
            require(
                row.status != "on_trip",
                "Complete the active trip before editing this truck.",
            )
            if truck_stock(row):
                require(
                    values.get("capacity_bags", row.capacity_bags) >= truck_stock(row),
                    "Capacity is below the stock still on board.",
                )
        driver = values.get("assigned_driver_id", row.assigned_driver_id if row else "")
        if driver:
            require(
                FleetDriver.objects.filter(external_id=driver).exists(),
                "Choose a registered driver.",
            )
            require(
                not FactoryTruck.objects.exclude(external_id=data["external_id"])
                .filter(assigned_driver_id=driver)
                .exists(),
                "Driver already assigned. Unassign the previous truck first.",
            )
        FleetDriver.objects.filter(assigned_truck_id=data["external_id"]).update(
            assigned_truck_id=""
        )
        if driver:
            FleetDriver.objects.filter(external_id=driver).update(
                assigned_truck_id=data["external_id"]
            )
    form.save()
    return Response(form.data, status=200 if row else 201)


class Load(s.Serializer):
    dispatch_number = s.CharField(max_length=100)
    truck_external_id = s.CharField(max_length=100)
    route = s.IntegerField(min_value=1)
    bags_loaded = s.IntegerField(min_value=1)
    customer_summary = s.CharField(max_length=255, default="", allow_blank=True)


def move(trip, delta, actor):
    account, _ = FinishedStockAccount.objects.select_for_update().get_or_create(
        pk=1, defaults={"opening_stock": 3200}
    )
    balance = account.opening_stock + (
        FinishedStockMovement.objects.aggregate(total=Sum("quantity_change"))["total"]
        or 0
    )
    require(balance + delta >= 0, "Not enough finished stock.")
    FinishedStockMovement.objects.create(
        date=trip.date,
        reference=trip.dispatch_number,
        movement_type="truck_dispatch" if delta < 0 else "good_return",
        quantity_change=delta,
        balance_after=balance + delta,
        recorded_by=actor,
        reason=f"{trip.code_at_load} / {trip.destination}",
    )


def active(truck, day):
    return DailySettlement.objects.filter(truck=truck, date=day).exclude(
        status="voided"
    )


@transaction.atomic
def load(request):
    data = validate(Load(data=request.data))
    truck = get_object_or_404(
        FactoryTruck.objects.select_for_update(), external_id=data["truck_external_id"]
    )
    ref = data["dispatch_number"]
    require(
        not DispatchRecord.objects.filter(dispatch_number=ref).exists()
        and not DriverCommission.objects.filter(dispatch_number=ref).exists(),
        "Duplicate trip reference.",
    )
    require(truck.status == "available", "Truck is not available.")
    driver = FleetDriver.objects.filter(external_id=truck.assigned_driver_id).first()
    require(driver, "Assign a registered driver first.")
    route = get_object_or_404(DistributionRoute, pk=data["route"], active=True)
    require(
        not FinishedStockMovement.objects.filter(reference=ref).exists(),
        "Stock reference already used.",
    )
    now = timezone.localtime(timezone.now(), ZoneInfo("Africa/Lagos"))
    day = now.date()
    require(
        not active(truck, day).exists(),
        "This day already has a settlement. Void it before adding trips.",
    )
    require(
        not truck.daily_records.filter(date=day, current=True).exists(),
        "Daily totals already recorded. Use an authorized correction.",
    )
    carry = truck_stock(truck)
    require(
        data["bags_loaded"] + carry <= truck.capacity_bags,
        "New load plus carry exceeds capacity.",
    )
    trip = DispatchRecord.objects.create(
        dispatch_number=ref,
        date_time=now.isoformat(),
        date=day,
        truck=truck,
        code_at_load=truck.truck_code,
        registration_at_load=truck.registration_number,
        capacity_at_load=truck.capacity_bags,
        driver_id=driver.external_id,
        driver_name=driver.name,
        bags_loaded=data["bags_loaded"],
        customer_summary=data["customer_summary"],
        carry_in=carry,
        destination=route.name,
        route=route,
        selling_price_per_bag=route.price,
        trip_number=truck.dispatches.filter(date=day).count() + 1,
    )
    move(trip, -trip.bags_loaded, request.user.username)
    truck.status = "on_trip"
    truck.save(update_fields=["status"])
    return Response(DispatchRecordSerializer(trip).data, status=201)


class Outcome(s.Serializer):
    sold = s.IntegerField(min_value=0)
    returned = s.IntegerField(min_value=0, default=0)
    damaged = s.IntegerField(min_value=0, default=0)
    missing = s.IntegerField(min_value=0, default=0)
    carry = s.IntegerField(min_value=0, default=0)
    notes = s.CharField(default="", allow_blank=True, max_length=1000)


@api_view(["POST"])
@transaction.atomic
def complete(request, pk):
    trip = get_object_or_404(DispatchRecord.objects.select_for_update(), pk=pk)
    require(trip.trip_number and not trip.outcome, "Not an open daily trip.")
    result = validate(Outcome(data=request.data))
    require(
        sum(result[k] for k in ("sold", "returned", "damaged", "missing", "carry"))
        == trip.bags_loaded + trip.carry_in,
        "Account for every bag including carry-in.",
    )
    require(not result["missing"] or result["notes"], "Explain the missing stock.")
    if result["returned"]:
        move(trip, result["returned"], request.user.username)
    trip.outcome = dict(
        result, actor=request.user.username, at=timezone.now().isoformat()
    )
    trip.save(update_fields=["outcome"])
    truck = trip.truck
    truck.status = "available"
    truck.save(update_fields=["status"])
    return Response(DispatchRecordSerializer(trip).data)


def money(**options):
    return s.DecimalField(
        max_digits=16, decimal_places=2, min_value=Decimal(0), **options
    )


class Expense(s.Serializer):
    description = s.CharField(max_length=250)
    receipt = s.CharField(max_length=100, default="", allow_blank=True)
    amount = money()


class Entry(s.Serializer):
    truck = s.CharField()
    date = s.DateField()
    fuel_receipt = s.CharField(max_length=100, default="", allow_blank=True)
    fuel = money(default=Decimal("0.00"))
    feeding = money(default=Decimal("0.00"))
    actual = money()
    transfer = money(default=Decimal("0.00"))
    credit = money(default=Decimal("0.00"))
    customer = s.CharField(default="", allow_blank=True)
    extras = Expense(many=True, default=list)
    sales_adjusted = money(required=False)
    loading_adjusted = money(required=False)
    adjustment_reason = s.CharField(default="", allow_blank=True)
    notes = s.CharField(default="", allow_blank=True)


def statement(data, trips, rates, role, previous, bulk=None):
    require(
        (trips or bulk) and all(t.outcome for t in trips),
        "Complete all trips for this truck and day first.",
    )
    totals = {
        k: sum(t.outcome[k] for t in trips)
        for k in ("sold", "returned", "damaged", "missing")
    }
    totals["loaded"] = sum(t.bags_loaded for t in trips)
    gross = sum(t.outcome["sold"] * t.selling_price_per_bag for t in trips)
    if bulk:
        totals = {
            k: bulk[k] for k in ("sold", "returned", "damaged", "missing", "loaded")
        }
        gross = Decimal(bulk["gross"])
    require(
        data["transfer"] + data["credit"] <= gross,
        "Non-cash sales exceed gross revenue.",
    )
    require(
        not data["credit"]
        or CustomerAccount.objects.filter(external_id=data["customer"]).exists(),
        "Select a customer for credit sales.",
    )
    result = dict(
        totals,
        customer=data["customer"],
        fuel_receipt=data["fuel_receipt"],
        trips=[t.pk for t in trips],
        drivers=list(
            dict.fromkeys(
                [t.driver_name for t in trips] + ([bulk["driver_name"]] if bulk else [])
            )
        ),
        code=bulk["code"] if bulk else trips[-1].code_at_load,
        distribution=bulk["id"] if bulk else None,
        trip_count=bulk["trip_count"] if bulk else len(trips),
        policy=rates,
        gross=str(gross),
        notes=data["notes"],
        adjustment_reason=data["adjustment_reason"],
        carry=bulk["carry"] if bulk else trips[-1].outcome["carry"],
    )
    other = sum((x["amount"] for x in data["extras"]), Decimal("0.00"))
    result["extras"] = [
        dict(
            description=x["description"], receipt=x["receipt"], amount=str(x["amount"])
        )
        for x in data["extras"]
    ]
    deductions = other + data["fuel"] + data["feeding"]
    for name in ("sales", "loading"):
        amount = Decimal(rates[name + "_rate"]) * totals[rates[name + "_basis"]]
        result[name + "_original"] = str(amount)
        key = name + "_adjusted"
        if key in data:
            require(data["adjustment_reason"], "Explain the commission adjustment.")
            result[key] = str(data[key])
            amount = data[key]
        if role not in ("owner", "manager") and (
            result.get(key) != previous.get(key)
            or data["adjustment_reason"] != previous.get("adjustment_reason", "")
        ):
            raise PermissionDenied("Only management can adjust commissions.")
        result[name] = str(amount)
        deductions += amount
    expected = gross - deductions
    due = expected - data["transfer"] - data["credit"]
    for key in ("actual", "fuel", "feeding", "transfer", "credit"):
        result[key] = str(data[key])
    result.update(
        other=str(other),
        deductions=str(deductions),
        expected=str(expected),
        cash_due=str(due),
        variance=str(data["actual"] - due),
    )
    return result


def receipts(statement):
    refs = [statement.get("fuel_receipt")] + [
        item.get("receipt") for item in statement.get("extras", [])
    ]
    return [ref.strip().casefold() for ref in refs if ref and ref.strip()]


def render(row):
    return dict(
        id=row.pk,
        truck=row.truck.external_id,
        date=row.date.isoformat(),
        status=row.status,
        version=row.version,
        **row.statement,
    )


@api_view(["GET", "POST", "PATCH"])
@transaction.atomic
def settlements(request, pk=None, action=None):
    return settle_request(request, pk, action)


def settle_request(request, pk=None, action=None, submit=False):
    role = request.user.staff_profile.role
    require(isinstance(request.data, dict), "Expected a JSON object.")
    if request.method == "GET":
        require(not action, "Use POST for this action.")
        rows = DailySettlement.objects.select_related("truck").order_by("-date", "-pk")
        if pk:
            row = get_object_or_404(rows, pk=pk)
            if role == "dispatch":
                raise PermissionDenied()
            return Response(
                dict(render(row), events=list(row.events.order_by("pk").values()))
            )
        return Response([render(r) for r in rows])
    row = (
        get_object_or_404(DailySettlement.objects.select_for_update(), pk=pk)
        if pk
        else None
    )
    reason = s.CharField(allow_blank=True).run_validation(
        request.data.get("reason", "")
    )
    if row:
        require(
            row.status != "voided" and row.version == request.data.get("version"),
            "Record changed or voided. Refresh before continuing.",
        )
        if action == "void":
            if role != "owner":
                raise PermissionDenied()
            require(reason, "A void reason is required.")
            row.trips.update(settlement=None)
            row.status = "voided"
        elif action == "finalize":
            if role == "dispatch":
                raise PermissionDenied()
            require(
                row.status == "submitted", "Submit the statement before finalizing."
            )
            row.status = "finalized"
        elif action == "submit":
            require(row.status == "draft", "Only drafts can be submitted.")
            row.status = "submitted"
        else:
            require(
                request.method == "PATCH" or action == "recalculate",
                "Use PATCH to edit.",
            )
            if row.status != "draft" and role not in ("owner", "manager"):
                raise PermissionDenied()
            require(reason or action == "recalculate", "An edit reason is required.")
        row.version += 1
    if action in (None, "preview", "recalculate"):
        data = validate(Entry(data=request.data))
        truck = get_object_or_404(
            FactoryTruck.objects.select_for_update(), external_id=data["truck"]
        )
        day = data["date"]
        if row:
            require(
                (truck, day) == (row.truck, row.date),
                "Cannot move a statement to another day or truck.",
            )
        else:
            require(
                request.method == "POST" and not active(truck, day).exists(),
                "Day already settled.",
            )
        trips = list(
            truck.dispatches.filter(date=day, trip_number__isnull=False).order_by(
                "trip_number"
            )
        )
        require(all(t.settlement_id == pk for t in trips), "Trip already linked.")
        rates = (
            row.statement["policy"]
            if row
            else PolicySerializer(CommissionPolicy.objects.get_or_create(pk=1)[0]).data
        )
        bulk = truck.daily_records.filter(current=True, date=day).first()
        values = statement(
            data,
            trips,
            rates,
            role,
            row.statement if row else {},
            daily_summary(bulk) if bulk else None,
        )
        refs = receipts(values)
        if refs:
            used = (
                DailySettlement.objects.exclude(status="voided")
                .exclude(pk=pk)
                .values_list("statement", flat=True)
            )
            require(
                len(set(refs)) == len(refs)
                and not any(set(refs).intersection(receipts(x)) for x in used),
                "A receipt has already been used in distribution.",
            )
            for ref in refs:
                require(
                    not ExpenseRecord.objects.filter(receipt_reference__iexact=ref)
                    .exclude(status="rejected")
                    .exists(),
                    "This receipt already exists in general expenses.",
                )
        if action in ("preview", "recalculate"):
            return Response(values)
        if not row:
            row = DailySettlement.objects.create(
                truck=truck, date=day, statement=values
            )
            DispatchRecord.objects.filter(pk__in=values["trips"]).update(settlement=row)
        row.statement = values
    if submit:
        row.status = "submitted"
    row.save()
    result = render(row)
    row.events.create(
        actor=request.user.username,
        action="submit" if submit else action or ("edit" if pk else "create"),
        reason=reason,
        snapshot=result,
    )
    return Response(result)


@api_view(["GET"])
def report(request):
    if request.user.staff_profile.role not in ("owner", "manager", "accountant"):
        raise PermissionDenied()
    groups = {}
    pending = set()
    trips = DispatchRecord.objects.filter(trip_number__isnull=False).select_related(
        "settlement", "truck"
    )
    days = (
        DailyDistribution.objects.filter(current=True)
        .select_related("truck", "driver")
        .prefetch_related("lines")
    )
    for key, field in [("start", "date__gte"), ("end", "date__lte")]:
        if request.query_params.get(key):
            days = days.filter(
                **{field: s.DateField().run_validation(request.query_params[key])}
            )
            trips = trips.filter(
                **{field: s.DateField().run_validation(request.query_params[key])}
            )
    for t in trips:
        if not t.settlement or t.settlement.status != "finalized":
            pending.add((t.date.isoformat(), t.truck.external_id))
            continue
        for kind, uid, label in [
            ("Truck", t.truck_id, t.code_at_load),
            ("Driver", t.driver_id, t.driver_name),
            ("Route", t.route_id, t.destination),
        ]:
            group = groups.setdefault(
                (t.date, kind, uid),
                dict(
                    date=t.date.isoformat(),
                    kind=kind,
                    label=label,
                    trips=0,
                    sold=0,
                    gross=Decimal("0.00"),
                ),
            )
            group["trips"] += 1
            group["sold"] += t.outcome["sold"]
            group["gross"] += t.outcome["sold"] * t.selling_price_per_bag
    finalized = {
        r.statement.get("distribution")
        for r in DailySettlement.objects.filter(status="finalized")
    }
    for day in days:
        if day.pk not in finalized:
            pending.add((day.date.isoformat(), day.truck.external_id))
            continue
        # Individual trip portions were counted above. Attribute only the difference.
        lines = list(day.lines.all())
        for line in lines:
            extra = line.sold - line.recorded
            for kind, uid, label in [
                ("Truck", day.truck_id, day.code),
                ("Driver", day.driver.external_id, day.driver_name),
                ("Route", line.route_id, line.destination),
            ]:
                group = groups.setdefault(
                    (day.date, kind, uid),
                    dict(
                        date=day.date.isoformat(),
                        kind=kind,
                        label=label,
                        trips=0,
                        sold=0,
                        gross=Decimal("0.00"),
                    ),
                )
                group["sold"] += extra
                group["gross"] += extra * line.price
                if kind == "Truck":
                    group["trips"] = day.trip_count
                elif extra:
                    # Total trip counts do not identify the route or driver of each journey.
                    group["trips"] = None
    return Response(
        dict(
            groups=[dict(g, gross=str(g["gross"])) for g in groups.values()],
            pending=[dict(date=d, truck=truck) for d, truck in sorted(pending)],
        )
    )


class BulkLine(s.Serializer):
    route = s.IntegerField(min_value=1)
    price = s.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    sold = s.IntegerField(min_value=0)
    override_reason = s.CharField(default="", allow_blank=True, max_length=1000)


class BulkEntry(s.Serializer):
    request_id = s.UUIDField()
    truck = s.CharField()
    driver = s.CharField()
    date = s.DateField()
    previous = s.IntegerField(required=False)
    reason = s.CharField(default="", allow_blank=True)
    notes = s.CharField(default="", allow_blank=True)
    loaded = s.IntegerField(min_value=0)
    sold = s.IntegerField(min_value=0)
    returned = s.IntegerField(min_value=0, default=0)
    damaged = s.IntegerField(min_value=0, default=0)
    missing = s.IntegerField(min_value=0, default=0)
    carry = s.IntegerField(min_value=0, default=0)
    trip_count = s.IntegerField(min_value=1, allow_null=True, default=None)
    lines = BulkLine(many=True, allow_empty=False)
    recorded_ids = s.ListField(child=s.IntegerField(), default=list)
    submit = s.BooleanField(default=False)


def daily_summary(record):
    lines = [
        dict(
            route=x.route_id,
            destination=x.destination,
            price=str(x.price),
            override_reason=x.price_override_reason,
            sold=x.sold,
            recorded=x.recorded,
        )
        for x in record.lines.all()
    ]
    return dict(
        id=record.pk,
        truck=record.truck.external_id,
        date=record.date.isoformat(),
        driver=record.driver.external_id,
        driver_name=record.driver_name,
        code=record.code,
        capacity=record.capacity,
        opening=record.opening,
        loaded=record.loaded,
        returned=record.returned,
        damaged=record.damaged,
        missing=record.missing,
        carry=record.carry,
        trip_count=record.trip_count,
        notes=record.notes,
        sold=sum(x["sold"] for x in lines),
        lines=lines,
        gross=str(sum(Decimal(x["price"]) * x["sold"] for x in lines)),
    )


def truck_stock(truck, before=None):
    trips = truck.dispatches.filter(trip_number__isnull=False)
    days = truck.daily_records.filter(current=True)
    if before:
        trips = trips.filter(date__lt=before)
        days = days.filter(date__lt=before)
    last = trips.order_by("-date", "-pk").first()
    bulk = days.order_by("-date").first()
    if bulk and (not last or bulk.date >= last.date):
        return bulk.carry
    require(not last or last.outcome, "Complete the preceding trip first.")
    return last.outcome["carry"] if last else 0


def post_bulk_stock(record, load_delta, return_delta, preview):
    # Effective order is business date then posting id. Never rewrite prior movements.
    account, _ = FinishedStockAccount.objects.select_for_update().get_or_create(
        pk=1, defaults={"opening_stock": 3200}
    )
    movements = FinishedStockMovement.objects
    balance = account.opening_stock + (
        movements.filter(date__lte=record.date).aggregate(q=Sum("quantity_change"))["q"]
        or 0
    )
    for kind, delta in [("truck_dispatch", -load_delta), ("good_return", return_delta)]:
        if not delta:
            continue
        balance += delta
        require(balance >= 0, "Insufficient stock on the selected business date.")
        if not preview:
            movements.create(
                date=record.date,
                reference=f"DAY-{record.request_id}-{kind}",
                movement_type=(
                    "reconciliation_adjustment" if record.previous_id else kind
                ),
                quantity_change=delta,
                balance_after=balance,
                recorded_by=record.actor,
                reason=f"Daily {kind}: {record.code} / {record.reason}"[:255],
            )
    for delta in (
        movements.filter(date__gt=record.date)
        .order_by("date", "id")
        .values_list("quantity_change", flat=True)
    ):
        balance += delta
        require(balance >= 0, "This entry would cause negative stock on a later date.")


@api_view(["GET", "POST"])
@transaction.atomic
def daily(request, preview=False):
    rows = DailyDistribution.objects.select_related("truck", "driver").prefetch_related(
        "lines"
    )
    if request.method == "GET":
        return Response(
            [
                daily_summary(x)
                for x in rows.filter(current=True).order_by("-date", "-id")
            ]
        )
    data = validate(BulkEntry(data=request.data))
    manager = request.user.staff_profile.role in ("owner", "manager")
    day = data["date"]
    today = timezone.localdate(timezone=ZoneInfo("Africa/Lagos"))
    require(day <= today, "Future distribution is not allowed.")
    if not manager and (day != today or data.get("previous")):
        raise PermissionDenied("Only management may backdate or correct distribution.")
    truck = get_object_or_404(
        FactoryTruck.objects.select_for_update(), external_id=data["truck"]
    )
    driver = get_object_or_404(FleetDriver, external_id=data["driver"])
    if not manager and truck.assigned_driver_id != driver.external_id:
        raise PermissionDenied("Use the assigned driver.")
    require(
        not rows.filter(request_id=data["request_id"]).exists(),
        "Already recorded. Refresh the day.",
    )
    old = rows.filter(truck=truck, date=day, current=True).first()
    require(
        (old.pk if old else None) == data.get("previous"),
        "Daily record changed. Refresh and use Correct.",
    )
    require(not old or data["reason"], "A correction reason is required.")
    require(
        not active(truck, day).exists(),
        "The owner must void the active statement before correcting stock.",
    )
    trips = list(truck.dispatches.filter(date=day).order_by("pk"))
    require(
        all(t.trip_number for t in trips),
        "Legacy records exist for this day. Review separately to avoid duplication.",
    )
    require(
        all(t.outcome for t in trips),
        "Complete all open trips before recording cumulative totals.",
    )
    require(
        sorted(data["recorded_ids"]) == [t.pk for t in trips],
        "Recorded trips changed. Refresh and review the totals.",
    )
    opening = trips[0].carry_in if trips else truck_stock(truck, day)
    capacity = (
        old.capacity
        if old
        else (trips[-1].capacity_at_load if trips else truck.capacity_bags)
    )
    require(
        opening + data["loaded"] > 0,
        "Enter the full-day loading or account for opening stock.",
    )
    require(data["carry"] <= capacity, "Closing stock exceeds truck capacity.")
    require(
        data["loaded"] + opening
        == sum(data[k] for k in ("sold", "returned", "damaged", "missing", "carry")),
        f"Account for every bag including {opening} opening bags.",
    )
    require(not data["missing"] or data["notes"], "Explain missing stock.")
    recorded_load = sum(t.bags_loaded for t in trips)
    recorded_returns = sum(t.outcome["returned"] for t in trips)
    require(
        data["loaded"] >= recorded_load
        and all(
            data[k] >= sum(t.outcome[k] for t in trips)
            for k in ("sold", "returned", "damaged", "missing")
        ),
        "Totals conflict with completed trips. Review the original records.",
    )
    count = data["trip_count"]
    require(
        count is None or count >= len(trips) + int(data["loaded"] > recorded_load),
        "Trip count conflicts with recorded loads.",
    )
    if count is not None:
        require(
            data["loaded"] - recorded_load <= (count - len(trips)) * capacity,
            "The stated trips cannot carry that much new stock. Correct the count or leave it blank if unknown.",
        )
    later = (
        truck.dispatches.filter(date__gt=day, trip_number__isnull=False)
        .order_by("date", "pk")
        .first()
    )
    future = (
        truck.daily_records.filter(date__gt=day, current=True).order_by("date").first()
    )
    next_opening = later.carry_in if later else None
    if future and (not later or future.date <= later.date):
        next_opening = future.opening
    require(
        next_opening is None or next_opening == data["carry"],
        "Closing stock conflicts with the next recorded opening.",
    )
    # Client supplies full-day sales by route and price. Preserve each completed sale.
    recorded = {}
    for t in trips:
        key = (t.route_id, t.selling_price_per_bag)
        recorded[key] = recorded.get(key, 0) + t.outcome["sold"]
    original = (
        {(x.route_id, x.price): x for x in old.lines.all()} if old else {}
    )
    lines = []
    seen = set()
    for item in data["lines"]:
        key = (item["route"], item["price"])
        require(key not in seen, "Combine identical route and price lines.")
        seen.add(key)
        prior = recorded.pop(key, 0)
        require(
            item["sold"] >= prior,
            "Sales are below an existing trip for that route and price.",
        )
        route = get_object_or_404(DistributionRoute, pk=item["route"])
        require(
            route.price >= Decimal("0.01"),
            f"{route.name} does not have a valid configured selling price. Update the route price before recording sales.",
        )
        previous_line = original.get(key)
        preserving_previous_price = previous_line is not None
        price_overridden = item["price"] != route.price and not preserving_previous_price
        if item["sold"] > prior or not prior:
            if not manager and (not route.active or route.price != item["price"]):
                raise PermissionDenied("Only management can override a route price.")
        if price_overridden:
            require(
                manager,
                "Only management can override a route price.",
            )
            require(
                item["override_reason"].strip(),
                "A reason is required when overriding a route price.",
            )
        lines.append(
            DailyDistributionLine(
                route=route,
                destination=previous_line.destination if previous_line else route.name,
                price=item["price"],
                price_override_reason=(
                    item["override_reason"].strip()
                    or (
                        previous_line.price_override_reason
                        if previous_line
                        else ""
                    )
                ),
                sold=item["sold"],
                recorded=prior,
            )
        )
    require(
        not any(recorded.values()),
        "Include every previously recorded route and selling price.",
    )
    require(
        sum(x.sold for x in lines) == data["sold"],
        "Sales lines must equal cumulative bags sold.",
    )
    record = DailyDistribution(
        truck=truck,
        driver=driver,
        driver_name=(
            old.driver_name if old and old.driver_id == driver.id else driver.name
        ),
        opening=opening,
        capacity=capacity,
        code=old.code if old else truck.truck_code,
        previous=old,
        actor=request.user.username,
        **{
            k: data[k]
            for k in (
                "date",
                "request_id",
                "loaded",
                "returned",
                "damaged",
                "missing",
                "carry",
                "trip_count",
                "notes",
                "reason",
            )
        },
    )
    load_delta = record.loaded - (old.loaded if old else recorded_load)
    return_delta = record.returned - (old.returned if old else recorded_returns)
    post_bulk_stock(record, load_delta, return_delta, preview)
    gross = sum(x.price * x.sold for x in lines)
    result = dict(
        opening=opening,
        recorded_load=recorded_load,
        load_delta=load_delta,
        return_delta=return_delta,
        gross=str(gross),
    )
    if preview:
        if data["submit"]:
            inputs = validate(Entry(data=request.data))
            rates = PolicySerializer(
                CommissionPolicy.objects.get_or_create(pk=1)[0]
            ).data
            result["statement"] = statement(
                inputs,
                trips,
                rates,
                request.user.staff_profile.role,
                {},
                dict(
                    data,
                    driver_name=driver.name,
                    code=record.code,
                    gross=str(gross),
                    id=None,
                ),
            )
        return Response(result)
    if old:
        old.current = False
        old.save(update_fields=["current"])
    record.save()
    for line in lines:
        line.distribution = record
    DailyDistributionLine.objects.bulk_create(lines)
    if data["submit"]:
        result["statement"] = settle_request(request, submit=True).data
    return Response(dict(result, id=record.pk), status=201)
