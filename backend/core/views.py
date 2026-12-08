from django.shortcuts import get_object_or_404
from django.http import HttpResponse
from django.conf import settings
from django.views.decorators.http import require_GET
from django.db import transaction, IntegrityError
from django.db.models import Sum
from django.utils.dateparse import parse_date
from django.utils import timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from rest_framework.exceptions import ValidationError
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth import get_user_model
from django.views.decorators.csrf import ensure_csrf_cookie, csrf_protect

from rest_framework.decorators import (
    api_view,
    permission_classes,
    authentication_classes,
)

from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.authentication import SessionAuthentication

from .models import (
    RawMaterialPurchase,
    RawMaterialRoll,
    RawMaterialMovement,
    StaffMember,
    FleetDriver,
    DriverCommission,
    PettyCashAccount,
    PettyCashTransaction,
    ProductionBatch,
    PackingSession,
    FinishedStockAccount,
    FinishedStockMovement,
    ExpenseRecord,
    FactoryTruck, DispatchRecord, CustomerAccount, DirectSaleRecord, CustomerPaymentRecord,
    FactorySettingsConfig, FactoryNotification,
    PettyCashAdvanceRecord,
)
from .serializers import (
    StaffMemberSerializer,
    RawMaterialPurchaseSerializer,
    RawMaterialRollSerializer,
    RawMaterialMovementSerializer,
    FleetDriverSerializer,
    DriverCommissionSerializer,
    PettyCashTransactionSerializer,
    ProductionBatchSerializer,
    PackingSessionSerializer,
    FinishedStockMovementSerializer,
    ExpenseRecordSerializer,
    FactoryTruckSerializer, DispatchRecordSerializer, CustomerAccountSerializer, DirectSaleRecordSerializer, CustomerPaymentRecordSerializer,
    FactoryNotificationSerializer,
    PettyCashAdvanceSerializer,
)
# Create your views here.
@require_GET
def frontend_app(request):
    """Serve Vite's built entry point; static assets are collected separately."""
    index_file = settings.BASE_DIR / 'static' / 'frontend' / 'index.html'
    if not index_file.is_file():
        return HttpResponse(
            'Frontend build missing. Run npm run build from ghajiwater-main.',
            status=503,
            content_type='text/plain; charset=utf-8',
        )
    return HttpResponse(index_file.read_text(encoding='utf-8'), content_type='text/html; charset=utf-8')


@api_view(['GET'])
def api_home(request):
    return Response({
        "message": "Anasam Table Water API is running!",
        "status": "success",
    })

# Give the frontend a CSRF cookie before login
@ensure_csrf_cookie
@api_view(["GET"])
@permission_classes([AllowAny])
def csrf_token(request):
    return Response({"message": "CSRF cookie set."})


# Login
@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@csrf_protect
def login_view(request):
    username = request.data.get("username", "").strip()
    password = request.data.get("password", "")

    if not username or not password:
        return Response(
            {"error": "Username and password are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    user = authenticate(
        request,
        username=username,
        password=password,
    )

    if user is None:
        return Response(
            {"error": "Invalid username or password."},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if not user.is_active:
        return Response(
            {"error": "This account is inactive."},
            status=status.HTTP_403_FORBIDDEN,
        )

    try:
        staff = user.staff_profile
    except StaffMember.DoesNotExist:
        return Response(
            {"error": "This account has no linked staff profile."},
            status=status.HTTP_403_FORBIDDEN,
        )

    if staff.status != "active":
        return Response({"error": "This staff profile is inactive."}, status=status.HTTP_403_FORBIDDEN)

    login(request, user)

    return Response({
        "message": "Login successful.",
        "user": {
            "id": staff.id,
            "name": staff.name,
            "role": staff.role,
            "role_label": staff.role_label,
            "email": staff.email,
        },
    })

# Check the currently logged-in user
@api_view(["GET"])
@authentication_classes([SessionAuthentication])
@permission_classes([IsAuthenticated])
def current_user(request):
    try:
        staff = request.user.staff_profile
    except StaffMember.DoesNotExist:
        return Response(
            {"error": "No staff profile is linked to this account."},
            status=status.HTTP_404_NOT_FOUND,
        )

    return Response({
        "id": staff.id,
        "name": staff.name,
        "role": staff.role,
        "role_label": staff.role_label,
        "email": staff.email,
    })

# Logout
@api_view(["POST"])
@authentication_classes([SessionAuthentication])
@permission_classes([IsAuthenticated])
@csrf_protect
def logout_view(request):
    logout(request)
    return Response({"message": "Logout successful."})



@api_view(["GET", "POST"])
def staff_list(request):
    if request.method == "GET":
        staff = StaffMember.objects.all().order_by("id")
        serializer = StaffMemberSerializer(staff, many=True)
        return Response(serializer.data)

    serializer = StaffMemberSerializer(data = request.data)

    if serializer.is_valid():
        username = request.data.get("username", "").strip()
        password = request.data.get("password", "")
        if not username or len(password) < 12:
            return Response({"account": "A login username and an initial password of at least 12 characters are required."}, status=status.HTTP_400_BAD_REQUEST)
        if get_user_model().objects.filter(username=username).exists():
            return Response({"username": "This login username already exists."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            with transaction.atomic():
                user = get_user_model().objects.create_user(username=username, password=password, email=request.data.get("email", ""))
                staff = serializer.save(user=user)
        except IntegrityError:
            return Response({"account": "Could not create this staff account."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            StaffMemberSerializer(staff).data,
            status = status.HTTP_201_CREATED,
        )

    return Response(
        serializer.errors,
        status= status.HTTP_400_BAD_REQUEST,
    )

@api_view(["GET", "PUT", "PATCH", "DELETE"])
def staff_detail(request, pk):
    #find the staff member using their database ID.
    staff = get_object_or_404(StaffMember, pk=pk)

    if request.method == "GET":
        serializer = StaffMemberSerializer(staff)
        return Response(serializer.data)

    #Update: replace or partially update a staff member.
    elif request.method in ["PUT", "PATCH"]:
        serializer = StaffMemberSerializer(
            staff, 
            data = request.data,
            partial = (request.method =="PATCH")
        )
        if serializer.is_valid():
            serializer.save()
            if staff.user_id:
                staff.user.is_active = staff.status == "active"
                staff.user.save(update_fields=["is_active"])
            return Response(serializer.data)

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )
    #Delete : remove a staff member
    elif request.method == "DELETE":
        if staff.user_id:
            staff.user.is_active = False
            staff.user.save(update_fields=["is_active"])
        staff.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# Raw Material Purchase Views

@api_view(["GET", "POST"])
def raw_material_purchase_list(request):
    if request.method == "GET":
        purchases = RawMaterialPurchase.objects.all().order_by("-id")
        serializer = RawMaterialPurchaseSerializer(purchases, many=True)
        return Response(serializer.data)

    rolls_data = request.data.get("rolls")
    if not isinstance(rolls_data, list) or not rolls_data:
        return Response({"rolls": "Add at least one roll to the purchase."}, status=status.HTTP_400_BAD_REQUEST)

    try:
        if any(not isinstance(item, dict) for item in rolls_data):
            raise ValueError("Each roll must be an object.")
        roll_weights = [Decimal(str(item.get("weight_kg", "0"))) for item in rolls_data]
    except (InvalidOperation, ValueError, TypeError):
        return Response({"rolls": "Enter a valid weight for every roll."}, status=status.HTTP_400_BAD_REQUEST)
    if any(weight <= 0 for weight in roll_weights):
        return Response({"rolls": "Every roll must have a weight greater than zero."}, status=status.HTTP_400_BAD_REQUEST)
    total_weight = sum(roll_weights, Decimal("0"))

    purchase_data = request.data.copy()
    purchase_data["rolls_count"] = len(rolls_data)
    purchase_data["total_weight_kg"] = str(total_weight)
    serializer = RawMaterialPurchaseSerializer(data=purchase_data)
    if serializer.is_valid():
        try:
            with transaction.atomic():
                purchase = serializer.save()
                cost_per_kg = purchase.total_cost / total_weight
                for item in rolls_data:
                    weight = Decimal(str(item["weight_kg"]))
                    roll = RawMaterialRoll.objects.create(
                        purchase=purchase,
                        roll_code=item.get("roll_code", "").strip(),
                        specification=purchase.specifications or "",
                        original_weight_kg=weight,
                        remaining_weight_kg=weight,
                        cost_per_kg=cost_per_kg,
                        supplier=purchase.supplier_name,
                        purchase_date=purchase.purchase_date,
                    )
                    RawMaterialMovement.objects.create(
                        roll=roll,
                        movement_type="received",
                        weight_change_kg=weight,
                        balance_after_kg=weight,
                        reference=purchase.invoice_number,
                        notes=purchase.notes or f"Purchased from {purchase.supplier_name}",
                        recorded_by=purchase.recorded_by,
                    )
        except (ValueError, InvalidOperation, KeyError, IntegrityError) as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(["GET", "POST"])
def raw_material_roll_list(request):
    if request.method == "GET":
        rolls = RawMaterialRoll.objects.all().order_by("-id")
        serializer = RawMaterialRollSerializer(rolls, many=True)
        return Response(serializer.data)

    serializer = RawMaterialRollSerializer(data=request.data)

    if serializer.is_valid():
        serializer.save()
        return Response(
            serializer.data,
            status=status.HTTP_201_CREATED,
        )

    return Response(
        serializer.errors,
        status=status.HTTP_400_BAD_REQUEST,
    )



@api_view(["GET", "POST"])
def raw_material_movement_list(request):
    if request.method == "GET":
        movements = RawMaterialMovement.objects.all().order_by("-id")
        serializer = RawMaterialMovementSerializer(movements, many=True)
        return Response(serializer.data)

    with transaction.atomic():
        # Get the roll ID and weight change from the request.
        roll_id = request.data.get("roll")
        weight_value = request.data.get("weight_change_kg")

        if not roll_id or weight_value is None:
            return Response(
                {"error": "Roll and weight change are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            weight_change = Decimal(str(weight_value))
        except (InvalidOperation, ValueError):
            return Response(
                {"error": "Enter a valid weight change."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if weight_change == 0:
            return Response(
                {"error": "Weight change cannot be zero."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Lock the roll while updating it.
        roll = get_object_or_404(
            RawMaterialRoll.objects.select_for_update(),
            pk=roll_id,
        )

        movement_type = request.data.get("movement_type")

        # Check that the weight direction matches the movement.
        if movement_type in ["issued", "waste"] and weight_change > 0:
            return Response(
                {"error": "Issued and waste movements must have a negative weight change."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if movement_type == "returned_usable" and weight_change < 0:
            return Response(
                {"error": "Returned usable material must have a positive weight change."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Calculate the new balance.
        new_balance = roll.remaining_weight_kg + weight_change

        if new_balance < 0:
            return Response(
                {"error": "This movement would make the roll balance negative."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Prepare the movement record.
        movement_data = request.data.copy()
        if not movement_data.get("recorded_by"):
            movement_data["recorded_by"] = (
                request.user.username
                if request.user.is_authenticated
                else "System"
            )

        serializer = RawMaterialMovementSerializer(data=movement_data)

        if serializer.is_valid():
            serializer.save(balance_after_kg=new_balance)

            # Update the roll's remaining weight.
            roll.remaining_weight_kg = new_balance

            if new_balance == 0:
                roll.status = "depleted"
            elif new_balance < roll.original_weight_kg:
                roll.status = "in_use"
            else:
                roll.status = "available"

            roll.save(update_fields=["remaining_weight_kg", "status"])

            return Response(
                serializer.data,
                status=status.HTTP_201_CREATED,
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )


@api_view(["GET", "POST"])
def fleet_driver_list(request):
    if request.method == "GET":
        return Response(FleetDriverSerializer(FleetDriver.objects.all().order_by("name"), many=True).data)
    external_id = request.data.get("external_id")
    instance = FleetDriver.objects.filter(external_id=external_id).first() if external_id else None
    serializer = FleetDriverSerializer(instance, data=request.data)
    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK if instance else status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(["GET", "POST"])
def driver_commission_list(request):
    if request.method == "GET":
        records = DriverCommission.objects.select_related("driver").all()
        external_id = request.query_params.get("driver")
        start_date = request.query_params.get("start_date")
        end_date = request.query_params.get("end_date")
        if external_id:
            records = records.filter(driver__external_id=external_id)
        if start_date:
            parsed_start = parse_date(start_date)
            if not parsed_start:
                return Response({"start_date": "Enter a valid date in YYYY-MM-DD format."}, status=status.HTTP_400_BAD_REQUEST)
            records = records.filter(delivery_date__gte=parsed_start)
        if end_date:
            parsed_end = parse_date(end_date)
            if not parsed_end:
                return Response({"end_date": "Enter a valid date in YYYY-MM-DD format."}, status=status.HTTP_400_BAD_REQUEST)
            records = records.filter(delivery_date__lte=parsed_end)
        return Response(DriverCommissionSerializer(records, many=True).data)

    dispatch_number = str(request.data.get("dispatch_number", "")).strip()
    existing = DriverCommission.objects.select_related("driver").filter(dispatch_number=dispatch_number).first()
    if existing:
        return Response(DriverCommissionSerializer(existing).data, status=status.HTTP_200_OK)

    try:
        bags_delivered = int(request.data.get("bags_delivered", 0))
        rate = Decimal(str(request.data.get("commission_rate_per_bag", "4")))
    except (TypeError, ValueError, InvalidOperation):
        return Response({"error": "Enter a valid delivered bag count and commission rate."}, status=status.HTTP_400_BAD_REQUEST)
    delivery_date = parse_date(str(request.data.get("delivery_date", "")))
    external_id = str(request.data.get("external_id", "")).strip()
    if not dispatch_number or not external_id or not delivery_date:
        return Response({"error": "Dispatch number, driver, and delivery date are required."}, status=status.HTTP_400_BAD_REQUEST)
    if bags_delivered <= 0:
        return Response({"bags_delivered": "Delivered bags must be greater than zero."}, status=status.HTTP_400_BAD_REQUEST)
    if not rate.is_finite() or rate < 0 or rate.as_tuple().exponent < -2:
        return Response({"commission_rate_per_bag": "Enter a non-negative rate with at most two decimal places."}, status=status.HTTP_400_BAD_REQUEST)
    if rate * bags_delivered > Decimal("999999999999.99"):
        return Response({"error": "Calculated commission exceeds the supported amount."}, status=status.HTTP_400_BAD_REQUEST)

    profile_data = {
        "external_id": external_id,
        "name": request.data.get("name", "").strip(),
        "phone": request.data.get("phone", ""),
        "license_number": request.data.get("license_number", ""),
        "assigned_truck_id": request.data.get("assigned_truck_id", ""),
        "commission_rate_per_bag": str(rate),
    }
    driver_instance = FleetDriver.objects.filter(external_id=external_id).first()
    driver_serializer = FleetDriverSerializer(driver_instance, data=profile_data)
    if not driver_serializer.is_valid():
        return Response(driver_serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    try:
        with transaction.atomic():
            driver = driver_serializer.save()
            commission = DriverCommission.objects.create(
                driver=driver,
                dispatch_number=dispatch_number,
                delivery_date=delivery_date,
                bags_delivered=bags_delivered,
                rate_per_bag=rate,
                total_commission=rate * bags_delivered,
            )
    except IntegrityError:
        commission = DriverCommission.objects.select_related("driver").get(dispatch_number=dispatch_number)
        return Response(DriverCommissionSerializer(commission).data, status=status.HTTP_200_OK)
    return Response(DriverCommissionSerializer(commission).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
def petty_cash_ledger(request):
    account, _ = PettyCashAccount.objects.get_or_create(pk=1)
    if request.method == "GET":
        transactions = account.transactions.all()
        replenished = transactions.filter(transaction_type="replenishment").aggregate(total=Sum("amount"))["total"] or Decimal("0")
        spent = transactions.filter(transaction_type="expense").aggregate(total=Sum("amount"))["total"] or Decimal("0")
        balance = account.opening_balance + replenished - spent
        return Response({"opening_balance": str(account.opening_balance), "current_balance": str(balance), "transactions": PettyCashTransactionSerializer(transactions, many=True).data})

    data = request.data.copy()
    data.setdefault("recorded_by", request.user.username if request.user.is_authenticated else "System")
    serializer = PettyCashTransactionSerializer(data=data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    try:
        with transaction.atomic():
            account = PettyCashAccount.objects.select_for_update().get(pk=1)
            kind = serializer.validated_data["transaction_type"]
            amount = serializer.validated_data["amount"]
            if kind == "opening":
                if account.transactions.exists() or account.opening_balance != 0:
                    return Response({"error": "Opening balance can only be recorded once."}, status=status.HTTP_400_BAD_REQUEST)
                account.opening_balance = amount
                account.save(update_fields=["opening_balance"])
            else:
                transactions = account.transactions.all()
                replenished = transactions.filter(transaction_type="replenishment").aggregate(total=Sum("amount"))["total"] or Decimal("0")
                spent = transactions.filter(transaction_type="expense").aggregate(total=Sum("amount"))["total"] or Decimal("0")
                current = account.opening_balance + replenished - spent
                if kind == "expense" and amount > current:
                    return Response({"error": "This expense is greater than the available petty cash balance."}, status=status.HTTP_400_BAD_REQUEST)
            transaction_record = serializer.save(account=account)
    except IntegrityError:
        return Response({"reference": "This reference has already been recorded."}, status=status.HTTP_400_BAD_REQUEST)

    return Response(PettyCashTransactionSerializer(transaction_record).data, status=status.HTTP_201_CREATED)

@api_view(["GET", "POST"])
def production_batch_list(request):
    if request.method == "GET":
        batches = ProductionBatch.objects.select_related("roll").all()
        return Response(ProductionBatchSerializer(batches, many=True).data)
    serializer = ProductionBatchSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    values = serializer.validated_data
    issued = values["issued_kg"]
    returned = values.get("usable_returned_kg", Decimal("0"))
    waste = values.get("waste_kg", Decimal("0"))
    if issued <= 0 or returned < 0 or waste < 0 or returned > issued:
        return Response({"error": "Issued weight must be positive; return and waste cannot be negative, and return cannot exceed issue."}, status=status.HTTP_400_BAD_REQUEST)
    net = issued - returned
    try:
        with transaction.atomic():
            roll = RawMaterialRoll.objects.select_for_update().get(pk=values["roll"].pk)
            if net > roll.remaining_weight_kg:
                return Response({"error": "Not enough remaining raw material on this roll."}, status=status.HTTP_400_BAD_REQUEST)
            expected = int((net * values["expected_yield_per_kg"]).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
            accepted = values["accepted_bags"]
            variance = ((Decimal(accepted - expected) / Decimal(expected)) * 100) if expected else Decimal("0")
            batch = serializer.save(
                roll=roll,
                net_consumed_kg=net,
                raw_cost_per_kg=roll.cost_per_kg,
                expected_bags=expected,
                status="review_required" if variance < Decimal("-5") else "normal",
            )
            balance = roll.remaining_weight_kg - net
            RawMaterialMovement.objects.create(
                roll=roll, movement_type="issued", weight_change_kg=-net,
                balance_after_kg=balance, reference=batch.batch_code,
                notes=f"Issued {issued} kg to {batch.machine}; {returned} kg usable returned ({batch.shift}).",
                recorded_by=values.get("recorded_by", ""),
            )
            roll.remaining_weight_kg = balance
            roll.status = "depleted" if balance == 0 else ("in_use" if balance < roll.original_weight_kg else "available")
            roll.save(update_fields=["remaining_weight_kg", "status"])
    except IntegrityError:
        return Response({"batch_code": "This production batch code already exists."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(ProductionBatchSerializer(batch).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST", "PATCH"])
def packing_session_list(request):
    if request.method == "GET":
        sessions = PackingSession.objects.select_related("batch").all()
        return Response(PackingSessionSerializer(sessions, many=True).data)
    if request.method == "PATCH":
        session = get_object_or_404(PackingSession, pk=request.data.get("id"))
        serializer = PackingSessionSerializer(session, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response(PackingSessionSerializer(session).data)
    serializer = PackingSessionSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    values = serializer.validated_data
    amount = values["accepted_bags_packed"]
    if amount <= 0 or values["rate_per_bag"] < 0:
        return Response({"error": "Packed quantity must be positive and the wage rate cannot be negative."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        with transaction.atomic():
            batch = ProductionBatch.objects.select_for_update().get(pk=values["batch"].pk)
            if batch.packed_bags_so_far + amount > batch.accepted_bags:
                return Response({"error": "Packed quantity exceeds accepted bags remaining in this batch."}, status=status.HTTP_400_BAD_REQUEST)
            account, _ = FinishedStockAccount.objects.select_for_update().get_or_create(pk=1, defaults={"opening_stock": 3200})
            current = account.opening_stock + sum(m.quantity_change for m in FinishedStockMovement.objects.all())
            total_wage = (Decimal(amount) * values["rate_per_bag"]).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
            session = serializer.save(batch=batch, total_wage=total_wage)
            batch.packed_bags_so_far += amount
            batch.save(update_fields=["packed_bags_so_far"])
            FinishedStockMovement.objects.create(
                date=session.date, movement_type="production_in", quantity_change=amount,
                balance_after=current + amount, reference=session.session_code,
                reason=f"Packed from {batch.batch_code} by {session.worker_or_team}",
                recorded_by=values.get("recorded_by", ""),
            )
    except IntegrityError:
        return Response({"session_code": "This packing session code already exists."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(PackingSessionSerializer(session).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
def finished_stock_ledger(request):
    account, _ = FinishedStockAccount.objects.get_or_create(pk=1, defaults={"opening_stock": 3200})
    if request.method == "GET":
        movements = FinishedStockMovement.objects.all()
        balance = account.opening_stock + sum(m.quantity_change for m in movements)
        return Response({"opening_stock": account.opening_stock, "current_stock": balance, "movements": FinishedStockMovementSerializer(movements, many=True).data})
    serializer = FinishedStockMovementSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    change = serializer.validated_data["quantity_change"]
    if change == 0:
        return Response({"quantity_change": "Movement quantity cannot be zero."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        with transaction.atomic():
            account = FinishedStockAccount.objects.select_for_update().get(pk=1)
            movements = FinishedStockMovement.objects.all()
            balance = account.opening_stock + sum(m.quantity_change for m in movements)
            if balance + change < 0:
                return Response({"error": "This movement would make finished stock negative."}, status=status.HTTP_400_BAD_REQUEST)
            movement = serializer.save(balance_after=balance + change)
    except IntegrityError:
        return Response({"reference": "This reference has already been posted for this movement type."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(FinishedStockMovementSerializer(movement).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
def expense_list(request):
    if request.method == "GET":
        return Response(ExpenseRecordSerializer(ExpenseRecord.objects.all(), many=True).data)
    serializer = ExpenseRecordSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    try:
        record = serializer.save()
    except IntegrityError:
        return Response({"reference": "This expense reference already exists."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(ExpenseRecordSerializer(record).data, status=status.HTTP_201_CREATED)


@api_view(["PATCH"])
def expense_detail(request, pk):
    record = get_object_or_404(ExpenseRecord, pk=pk)
    if request.data.get("status") != "paid":
        return Response({"status": "Only marking a recorded expense as paid is supported."}, status=status.HTTP_400_BAD_REQUEST)
    if record.status == "paid":
        return Response(ExpenseRecordSerializer(record).data)
    history = list(record.history)
    history.append({"date": request.data.get("date"), "actorName": request.data.get("actor_name", ""), "actorRole": request.data.get("actor_role", ""), "action": "paid"})
    record.status = "paid"
    record.history = history
    record.save(update_fields=["status", "history"])
    return Response(ExpenseRecordSerializer(record).data)


@api_view(["GET", "POST"])
def customer_list(request):
    if request.method == "GET":
        return Response(CustomerAccountSerializer(CustomerAccount.objects.all(), many=True).data)
    serializer = CustomerAccountSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    try:
        customer = serializer.save()
    except IntegrityError:
        return Response({"external_id": "Customer ID already exists."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(CustomerAccountSerializer(customer).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
def direct_sale_list(request):
    if request.method == "GET":
        sales = DirectSaleRecord.objects.select_related("customer").all()
        return Response(DirectSaleRecordSerializer(sales, many=True).data)
    payload = request.data.copy()
    customer_id = payload.pop("customer_external_id", None)
    customer = get_object_or_404(CustomerAccount, external_id=customer_id)
    payload["customer"] = customer.pk
    serializer = DirectSaleRecordSerializer(data=payload)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    values = serializer.validated_data
    qty, price, discount = values["quantity_bags"], values["price_per_bag"], values["discount"]
    if qty <= 0 or price < 0 or discount < 0:
        return Response({"error": "Quantity must be positive and price/discount cannot be negative."}, status=status.HTTP_400_BAD_REQUEST)
    gross = Decimal(qty) * price
    total = max(Decimal("0"), gross - discount)
    outstanding = -(total - values["amount_paid"]) if values["is_return_or_refund"] else max(Decimal("0"), total - values["amount_paid"])
    delta = qty if values["is_return_or_refund"] else -qty
    try:
        with transaction.atomic():
            account, _ = FinishedStockAccount.objects.select_for_update().get_or_create(pk=1, defaults={"opening_stock": 3200})
            movements = FinishedStockMovement.objects.all()
            balance = account.opening_stock + sum(m.quantity_change for m in movements)
            if balance + delta < 0:
                return Response({"error": "Not enough finished stock for this sale."}, status=status.HTTP_400_BAD_REQUEST)
            sale = serializer.save(total_value=total, outstanding_balance=outstanding)
            FinishedStockMovement.objects.create(date=sale.date, movement_type="good_return" if sale.is_return_or_refund else "direct_sale", quantity_change=delta, balance_after=balance + delta, reference=sale.reference, reason=f"{'Customer return' if sale.is_return_or_refund else 'Direct sale'} ({customer.name})", recorded_by=sale.responsible_staff)
    except IntegrityError:
        return Response({"reference": "This sale reference already exists."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(DirectSaleRecordSerializer(sale).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
def customer_payment_list(request):
    if request.method == "GET":
        return Response(CustomerPaymentRecordSerializer(CustomerPaymentRecord.objects.select_related("customer").all(), many=True).data)
    payload = request.data.copy()
    customer_id = payload.pop("customer_external_id", None)
    customer = get_object_or_404(CustomerAccount, external_id=customer_id)
    payload["customer"] = customer.pk
    serializer = CustomerPaymentRecordSerializer(data=payload)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    if serializer.validated_data["amount"] <= 0:
        return Response({"amount": "Payment must be positive."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        payment = serializer.save()
    except IntegrityError:
        return Response({"reference": "This payment reference already exists."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(CustomerPaymentRecordSerializer(payment).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
def truck_list(request):
    if request.method == "GET":
        return Response(FactoryTruckSerializer(FactoryTruck.objects.all(), many=True).data)
    serializer = FactoryTruckSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    try:
        truck, created = FactoryTruck.objects.update_or_create(external_id=serializer.validated_data["external_id"], defaults=serializer.validated_data)
    except IntegrityError:
        return Response({"truck_code": "Truck code or registration number already exists."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(FactoryTruckSerializer(truck).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(["GET", "POST", "PATCH"])
def dispatch_list(request):
    if request.method == "GET":
        return Response(DispatchRecordSerializer(DispatchRecord.objects.select_related("truck").all(), many=True).data)
    if request.method == "POST":
        payload = request.data.copy()
        truck_external_id = payload.pop("truck_external_id", None)
        truck = get_object_or_404(FactoryTruck, external_id=truck_external_id)
        payload["truck"] = truck.pk
        serializer = DispatchRecordSerializer(data=payload)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        values = serializer.validated_data
        if values["bags_loaded"] <= 0 or values["selling_price_per_bag"] < 0 or truck.status != "available":
            return Response({"error": "Dispatch quantity and price must be valid and the truck must be available."}, status=status.HTTP_400_BAD_REQUEST)
        if values["bags_loaded"] > truck.capacity_bags and not values.get("capacity_override_reason", "").strip():
            return Response({"error": "Truck capacity override explanation is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            with transaction.atomic():
                account, _ = FinishedStockAccount.objects.select_for_update().get_or_create(pk=1, defaults={"opening_stock": 3200})
                balance = account.opening_stock + sum(m.quantity_change for m in FinishedStockMovement.objects.all())
                if values["bags_loaded"] > balance:
                    return Response({"error": "Not enough finished stock for this dispatch."}, status=status.HTTP_400_BAD_REQUEST)
                dispatch = serializer.save()
                truck.status = "on_trip"
                truck.save(update_fields=["status"])
                FinishedStockMovement.objects.create(date=dispatch.date, movement_type="truck_dispatch", quantity_change=-dispatch.bags_loaded, balance_after=balance - dispatch.bags_loaded, reference=dispatch.dispatch_number, reason=f"Dispatched {truck.truck_code} ({dispatch.driver_name}) to {dispatch.destination}", recorded_by=request.data.get("recorded_by", ""))
        except IntegrityError:
            return Response({"dispatch_number": "This dispatch number already exists."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(DispatchRecordSerializer(dispatch).data, status=status.HTTP_201_CREATED)
    dispatch = get_object_or_404(DispatchRecord.objects.select_related("truck"), pk=request.data.get("id"))
    if dispatch.reconciliation is not None:
        return Response({"error": "This dispatch has already been reconciled."}, status=status.HTTP_409_CONFLICT)
    rec = request.data.get("reconciliation")
    if not isinstance(rec, dict):
        return Response({"reconciliation": "A reconciliation object is required."}, status=status.HTTP_400_BAD_REQUEST)
    bags_sold = int(rec.get("bagsSold", 0))
    returned = int(rec.get("goodBagsReturned", 0))
    if min(bags_sold, returned, int(rec.get("damagedBags", 0)), int(rec.get("otherAdjustments", 0))) < 0:
        return Response({"error": "Reconciled bag counts cannot be negative."}, status=status.HTTP_400_BAD_REQUEST)
    driver = FleetDriver.objects.filter(external_id=dispatch.driver_id).first()
    if bags_sold and driver is None:
        return Response({"driver": "The dispatch driver is missing from the fleet register."}, status=status.HTTP_400_BAD_REQUEST)
    stock_difference = dispatch.bags_loaded - bags_sold - returned - int(rec.get("damagedBags", 0)) - int(rec.get("otherAdjustments", 0))
    expected_revenue = Decimal(bags_sold) * dispatch.selling_price_per_bag
    accounted_revenue = Decimal(str(rec.get("cashCollected", 0))) + Decimal(str(rec.get("bankTransfersReceived", 0))) + Decimal(str(rec.get("creditSalesAmount", 0)))
    cash_difference = expected_revenue - accounted_revenue
    rec.update({"reconciledAt": timezone.now().isoformat(), "stockDifference": stock_difference, "cashDifference": float(cash_difference)})
    try:
        with transaction.atomic():
            if returned:
                account = FinishedStockAccount.objects.select_for_update().get(pk=1)
                balance = account.opening_stock + sum(m.quantity_change for m in FinishedStockMovement.objects.all())
                FinishedStockMovement.objects.create(date=dispatch.date, movement_type="good_return", quantity_change=returned, balance_after=balance + returned, reference=dispatch.dispatch_number, reason=f"Good unsold bags returned from {dispatch.dispatch_number}", recorded_by=request.user.username)
            if bags_sold:
                rate = driver.commission_rate_per_bag
                DriverCommission.objects.get_or_create(driver=driver, dispatch_number=dispatch.dispatch_number, defaults={"delivery_date": dispatch.date, "bags_delivered": bags_sold, "rate_per_bag": rate, "total_commission": Decimal(bags_sold) * rate})
            dispatch.reconciliation = rec
            dispatch.status = "discrepancy" if stock_difference or cash_difference else "reconciled"
            dispatch.save(update_fields=["reconciliation", "status"])
            dispatch.truck.status = "available"
            dispatch.truck.save(update_fields=["status"])
    except IntegrityError:
        return Response({"error": "Reconciliation conflicts with an existing ledger reference."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(DispatchRecordSerializer(dispatch).data)


@api_view(["GET", "PUT"])
def factory_settings(request):
    if request.method == "GET":
        row = FactorySettingsConfig.objects.filter(pk=1).first()
        return Response({"settings": row.data if row else None})
    if not isinstance(request.data, dict) or not request.data:
        return Response({"settings": "A non-empty settings object is required."}, status=status.HTTP_400_BAD_REQUEST)
    row, _ = FactorySettingsConfig.objects.update_or_create(pk=1, defaults={"data": request.data})
    return Response({"settings": row.data})


@api_view(["GET", "POST", "PATCH"])
def notification_list(request):
    if request.method == "GET":
        return Response(FactoryNotificationSerializer(FactoryNotification.objects.all(), many=True).data)
    if request.method == "PATCH":
        if request.data.get("mark_all"):
            FactoryNotification.objects.filter(read=False).update(read=True)
        else:
            row = get_object_or_404(FactoryNotification, external_id=request.data.get("id"))
            row.read = True
            row.save(update_fields=["read"])
        return Response(FactoryNotificationSerializer(FactoryNotification.objects.all(), many=True).data)
    serializer = FactoryNotificationSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    row, created = FactoryNotification.objects.update_or_create(external_id=serializer.validated_data["external_id"], defaults=serializer.validated_data)
    return Response(FactoryNotificationSerializer(row).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(["GET", "POST", "PATCH"])
def petty_cash_advance_list(request):
    if request.method == "GET":
        return Response(PettyCashAdvanceSerializer(PettyCashAdvanceRecord.objects.all(), many=True).data)
    if request.method == "POST":
        serializer = PettyCashAdvanceSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        values = serializer.validated_data
        if values["cash_issued"] <= 0:
            return Response({"cash_issued": "Advance amount must be positive."}, status=status.HTTP_400_BAD_REQUEST)
        account, _ = PettyCashAccount.objects.get_or_create(pk=1)
        try:
            with transaction.atomic():
                account = PettyCashAccount.objects.select_for_update().get(pk=1)
                txns = account.transactions.all()
                inflow = txns.filter(transaction_type="replenishment").aggregate(total=Sum("amount"))["total"] or Decimal("0")
                outflow = txns.filter(transaction_type="expense").aggregate(total=Sum("amount"))["total"] or Decimal("0")
                if values["cash_issued"] > account.opening_balance + inflow - outflow:
                    return Response({"error": "Advance is greater than available petty cash balance."}, status=status.HTTP_400_BAD_REQUEST)
                advance = serializer.save()
                PettyCashTransaction.objects.create(account=account, transaction_type="expense", date=advance.date, category="Staff imprest", description=f"Cash advance to {advance.recipient}: {advance.purpose}", amount=advance.cash_issued, reference=advance.reference, recorded_by=request.user.username)
        except IntegrityError:
            return Response({"reference": "Advance reference or ID already exists."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(PettyCashAdvanceSerializer(advance).data, status=status.HTTP_201_CREATED)
    advance = get_object_or_404(PettyCashAdvanceRecord, external_id=request.data.get("id"))
    if advance.status != "open":
        return Response({"error": "This advance has already been reconciled."}, status=status.HTTP_409_CONFLICT)
    serializer = PettyCashAdvanceSerializer(advance, data=request.data, partial=True)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    values = serializer.validated_data
    cash_returned = values.get("cash_returned", advance.cash_returned)
    if cash_returned < 0 or cash_returned > advance.cash_issued:
        return Response({"cash_returned": "Returned cash must be between zero and the issued amount."}, status=status.HTTP_400_BAD_REQUEST)
    if cash_returned < advance.cash_returned:
        return Response({"cash_returned": "Previously recorded cash returns cannot be reduced."}, status=status.HTTP_400_BAD_REQUEST)
    next_status = values.get("status", advance.status)
    if next_status not in {"open", "reconciled"}:
        return Response({"status": "Status must be open or reconciled."}, status=status.HTTP_400_BAD_REQUEST)
    account, _ = PettyCashAccount.objects.get_or_create(pk=1)
    try:
        with transaction.atomic():
            account = PettyCashAccount.objects.select_for_update().get(pk=1)
            returned_delta = cash_returned - advance.cash_returned
            if returned_delta > 0:
                return_number = PettyCashTransaction.objects.filter(reference__startswith=f"{advance.reference}-RETURN-").count() + 1
                PettyCashTransaction.objects.create(account=account, transaction_type="replenishment", date=advance.date, category="Returned imprest", description=f"Cash returned by {advance.recipient} for {advance.reference}", amount=returned_delta, reference=f"{advance.reference}-RETURN-{return_number}", recorded_by=request.user.username)
            advance = serializer.save(status=next_status)
    except IntegrityError:
        return Response({"error": "A return transaction already exists for this advance."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(PettyCashAdvanceSerializer(advance).data)
