from decimal import Decimal, InvalidOperation
from uuid import uuid4

from django import forms
from django.contrib import admin
from django.core.exceptions import ObjectDoesNotExist, PermissionDenied, ValidationError
from django.db import transaction

from .models import (
    DailyDistribution,
    DailyDistributionLine,
    DailySettlement,
    DispatchRecord,
    RawMaterialMovement,
    RawMaterialPurchase,
    RawMaterialRoll,
    SettlementEvent,
)


def _staff_role(user):
    try:
        return user.staff_profile.role
    except ObjectDoesNotExist:
        return "owner" if user.is_superuser else ""


def _daily_price_revision_plan(trip, old_price, new_price, lock=False):
    sold = trip.outcome.get("sold", 0)
    if not sold:
        return None

    distributions = DailyDistribution.objects.filter(
        truck=trip.truck, date=trip.date, current=True
    )
    if lock:
        distributions = distributions.select_for_update()
    distribution = distributions.first()
    if not distribution:
        return None
    if not trip.route_id:
        raise ValidationError(
            "This trip has no saved route, so its daily sales line cannot be updated."
        )

    lines = distribution.lines.select_related("route").order_by("pk")
    if lock:
        lines = lines.select_for_update()
    lines = list(lines)
    matches = [
        index
        for index, line in enumerate(lines)
        if line.route_id == trip.route_id and line.price == old_price
    ]
    targets = [
        index
        for index, line in enumerate(lines)
        if line.route_id == trip.route_id and line.price == new_price
    ]
    if len(matches) != 1 or len(targets) > 1:
        raise ValidationError(
            "The daily sales lines do not uniquely match this trip and price. "
            "Review the daily distribution before correcting this dispatch."
        )

    old_line = lines[matches[0]]
    if old_line.recorded < sold or old_line.sold < sold:
        raise ValidationError(
            "The daily sales line does not contain this trip's recorded quantity."
        )
    return {
        "distribution": distribution,
        "lines": lines,
        "old_index": matches[0],
        "new_index": targets[0] if targets else None,
        "sold": sold,
    }


def _updated_statement(statement, delta):
    fields = ("gross", "deductions", "transfer", "credit", "actual")
    try:
        amounts = {
            field: Decimal(str(statement[field]))
            for field in fields
        }
    except (KeyError, InvalidOperation, TypeError, ValueError):
        raise ValidationError(
            "The linked reconciliation has incomplete monetary values and cannot "
            "be safely corrected here."
        )

    gross = (amounts["gross"] + delta).quantize(Decimal("0.01"))
    if gross < 0 or amounts["transfer"] + amounts["credit"] > gross:
        raise ValidationError(
            "This price would make the saved non-cash sales exceed gross revenue."
        )
    expected = gross - amounts["deductions"]
    cash_due = expected - amounts["transfer"] - amounts["credit"]
    result = dict(statement)
    result.update(
        gross=f"{gross:.2f}",
        expected=f"{expected:.2f}",
        cash_due=f"{cash_due:.2f}",
        variance=f"{amounts['actual'] - cash_due:.2f}",
    )
    return result


def _price_correction_plan(trip, old_price, new_price, lock=False):
    if not trip.outcome:
        raise ValidationError(
            "Only completed dispatches with recorded sales can have their price corrected."
        )

    active_settlements = DailySettlement.objects.filter(
        truck=trip.truck, date=trip.date
    ).exclude(status="voided")
    if lock:
        active_settlements = active_settlements.select_for_update()
    active_settlements = list(active_settlements[:2])
    if len(active_settlements) > 1:
        raise ValidationError(
            "More than one active reconciliation exists for this truck and date."
        )

    settlement = active_settlements[0] if active_settlements else None
    if settlement:
        if trip.settlement_id != settlement.pk:
            raise ValidationError(
                "An active reconciliation exists but is not linked to this dispatch. "
                "Review the reconciliation before correcting the price."
            )
        if trip.pk not in settlement.statement.get("trips", []):
            raise ValidationError(
                "The linked reconciliation does not contain this dispatch."
            )

    delta = Decimal(trip.outcome.get("sold", 0)) * (new_price - old_price)
    updated_statement = (
        _updated_statement(settlement.statement, delta) if settlement else None
    )
    daily_plan = _daily_price_revision_plan(
        trip, old_price, new_price, lock=lock
    )
    if settlement and daily_plan:
        if settlement.statement.get("distribution") != daily_plan["distribution"].pk:
            raise ValidationError(
                "The reconciliation does not reference the current daily distribution. "
                "Review both records before correcting the price."
            )

    return {
        "settlement": settlement,
        "statement": updated_statement,
        "daily": daily_plan,
    }


class DistributionRecordAdmin(admin.ModelAdmin):
    def get_readonly_fields(self, request, obj=None):
        return tuple(field.name for field in self.model._meta.concrete_fields)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return self.has_view_permission(request, obj)

    def has_delete_permission(self, request, obj=None):
        return False


class DispatchRecordAdminForm(forms.ModelForm):
    selling_price_per_bag = forms.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01"),
        help_text=(
            "This changes the saved price for this dispatch only; it does not change "
            "the route's configured price."
        ),
    )
    price_correction_reason = forms.CharField(
        required=False,
        max_length=1000,
        widget=forms.Textarea(attrs={"rows": 3}),
        help_text="Required when changing the saved price.",
    )

    class Meta:
        model = DispatchRecord
        fields = "__all__"

    def clean(self):
        cleaned_data = super().clean()
        if "selling_price_per_bag" not in self.changed_data:
            if cleaned_data.get("price_correction_reason"):
                self.add_error(
                    "price_correction_reason",
                    "Change the selling price to submit a price correction.",
                )
            return cleaned_data

        reason = (cleaned_data.get("price_correction_reason") or "").strip()
        if not reason:
            self.add_error(
                "price_correction_reason",
                "Enter a reason for changing this dispatch's selling price.",
            )
            return cleaned_data

        try:
            old_price = Decimal(str(self.initial["selling_price_per_bag"]))
            _price_correction_plan(
                self.instance,
                old_price,
                cleaned_data["selling_price_per_bag"],
            )
        except ValidationError as error:
            self.add_error("selling_price_per_bag", error)
        return cleaned_data


@admin.register(DispatchRecord)
class DispatchRecordAdmin(DistributionRecordAdmin):
    form = DispatchRecordAdminForm
    list_display = (
        "dispatch_number",
        "date",
        "truck",
        "driver_name",
        "destination",
        "selling_price_per_bag",
        "status",
        "settlement",
    )
    list_filter = ("date", "status", "truck")
    search_fields = ("dispatch_number", "driver_name", "destination", "route__name")

    def _can_correct_price(self, request, obj=None):
        role = _staff_role(request.user)
        if (
            role not in ("owner", "manager")
            or not request.user.has_perm("core.change_dispatchrecord")
        ):
            return False
        if (
            obj
            and obj.settlement_id
            and obj.settlement.status == "finalized"
            and role != "owner"
        ):
            return False
        return True

    def get_readonly_fields(self, request, obj=None):
        fields = super().get_readonly_fields(request, obj)
        if self._can_correct_price(request, obj):
            return tuple(field for field in fields if field != "selling_price_per_bag")
        return fields

    def get_fields(self, request, obj=None):
        fields = super().get_fields(request, obj)
        if not self._can_correct_price(request, obj):
            return [field for field in fields if field != "price_correction_reason"]
        return fields

    def save_model(self, request, obj, form, change):
        if "selling_price_per_bag" not in form.changed_data:
            return super().save_model(request, obj, form, change)
        if not self._can_correct_price(request, obj):
            raise PermissionDenied("Only management may correct a dispatch price.")

        reason = form.cleaned_data["price_correction_reason"].strip()
        with transaction.atomic():
            original = (
                DispatchRecord.objects.select_for_update()
                .select_related("truck", "route", "settlement")
                .get(pk=obj.pk)
            )
            old_price = original.selling_price_per_bag
            if old_price != Decimal(str(form.initial["selling_price_per_bag"])):
                raise ValidationError(
                    "This dispatch changed while you were editing it. Reload and retry."
                )

            plan = _price_correction_plan(
                original,
                old_price,
                obj.selling_price_per_bag,
                lock=True,
            )
            daily_plan = plan["daily"]
            revised_daily = None
            if daily_plan:
                distribution = daily_plan["distribution"]
                sold = daily_plan["sold"]
                values = [
                    {
                        "route": line.route,
                        "destination": line.destination,
                        "price": line.price,
                        "price_override_reason": line.price_override_reason,
                        "sold": line.sold,
                        "recorded": line.recorded,
                    }
                    for line in daily_plan["lines"]
                ]
                old_line = values[daily_plan["old_index"]]
                old_line["sold"] -= sold
                old_line["recorded"] -= sold
                new_index = daily_plan["new_index"]
                if new_index is None:
                    values.append(
                        {
                            "route": original.route,
                            "destination": old_line["destination"],
                            "price": obj.selling_price_per_bag,
                            "price_override_reason": (
                                f"Historical price correction: {reason}"
                            ),
                            "sold": sold,
                            "recorded": sold,
                        }
                    )
                else:
                    new_line = values[new_index]
                    new_line["sold"] += sold
                    new_line["recorded"] += sold
                    new_line["price_override_reason"] = (
                        f"{new_line['price_override_reason']}\n"
                        if new_line["price_override_reason"]
                        else ""
                    ) + f"Historical price correction: {reason}"

                if sum(item["sold"] for item in values) != sum(
                    line.sold for line in daily_plan["lines"]
                ):
                    raise ValidationError(
                        "The correction would change the daily sold quantity."
                    )

                distribution.current = False
                distribution.save(update_fields=("current",))
                revised_daily = DailyDistribution.objects.create(
                    truck=distribution.truck,
                    date=distribution.date,
                    request_id=uuid4(),
                    previous=distribution,
                    current=True,
                    driver=distribution.driver,
                    driver_name=distribution.driver_name,
                    code=distribution.code,
                    capacity=distribution.capacity,
                    opening=distribution.opening,
                    loaded=distribution.loaded,
                    returned=distribution.returned,
                    damaged=distribution.damaged,
                    missing=distribution.missing,
                    carry=distribution.carry,
                    trip_count=distribution.trip_count,
                    notes=distribution.notes,
                    reason=reason,
                    actor=request.user.get_username(),
                )
                DailyDistributionLine.objects.bulk_create(
                    [
                        DailyDistributionLine(
                            distribution=revised_daily,
                            route=item["route"],
                            destination=item["destination"],
                            price=item["price"],
                            price_override_reason=item["price_override_reason"],
                            sold=item["sold"],
                            recorded=item["recorded"],
                        )
                        for item in values
                    ]
                )

            super().save_model(request, obj, form, change)

            settlement = plan["settlement"]
            if settlement:
                statement = plan["statement"]
                if revised_daily:
                    statement["distribution"] = revised_daily.pk
                settlement.statement = statement
                settlement.version += 1
                settlement.save(update_fields=("statement", "version"))
                snapshot = dict(
                    id=settlement.pk,
                    truck=settlement.truck.external_id,
                    date=settlement.date.isoformat(),
                    status=settlement.status,
                    version=settlement.version,
                    **settlement.statement,
                )
                SettlementEvent.objects.create(
                    settlement=settlement,
                    actor=request.user.get_username(),
                    action="price_correction",
                    reason=reason,
                    snapshot=snapshot,
                )

    def construct_change_message(self, request, form, formsets, add=False):
        if "selling_price_per_bag" in form.changed_data:
            return [
                {
                    "changed": {
                        "fields": [
                            "selling_price_per_bag; correction reason: "
                            f"{form.cleaned_data['price_correction_reason'].strip()}"
                        ]
                    }
                }
            ]
        return super().construct_change_message(request, form, formsets, add)


@admin.register(DailySettlement)
class DailySettlementAdmin(DistributionRecordAdmin):
    list_display = ("date", "truck", "status", "version")
    list_filter = ("date", "status", "truck")


@admin.register(SettlementEvent)
class SettlementEventAdmin(DistributionRecordAdmin):
    list_display = ("settlement", "created", "actor", "action")
    list_filter = ("created", "action")
    search_fields = ("actor", "reason")


@admin.register(DailyDistribution)
class DailyDistributionAdmin(DistributionRecordAdmin):
    list_display = (
        "date",
        "truck",
        "driver_name",
        "loaded",
        "returned",
        "damaged",
        "missing",
        "current",
    )
    list_filter = ("date", "current", "truck")
    search_fields = ("driver_name", "code", "actor")


@admin.register(DailyDistributionLine)
class DailyDistributionLineAdmin(DistributionRecordAdmin):
    list_display = ("distribution", "route", "destination", "price", "sold", "recorded")
    list_filter = ("route",)
    search_fields = ("destination", "route__name")


admin.site.register(RawMaterialPurchase)
admin.site.register(RawMaterialRoll)
admin.site.register(RawMaterialMovement)
