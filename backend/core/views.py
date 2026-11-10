from django.shortcuts import get_object_or_404
from django.db import transaction
from decimal import Decimal, InvalidOperation
from rest_framework.exceptions import ValidationError
from django.contrib.auth import authenticate, login, logout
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
    StaffMember
)
from .serializers import (
    StaffMemberSerializer,
    RawMaterialPurchaseSerializer,
    RawMaterialRollSerializer,
    RawMaterialMovementSerializer,
)
# Create your views here.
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
        serializer.save()
        return Response(
            serializer.data,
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
            return Response(serializer.data)

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )
    #Delete : remove a staff member
    elif request.method == "DELETE":
        staff.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# Raw Material Purchase Views

@api_view(["GET", "POST"])
def raw_material_purchase_list(request):
    if request.method == "GET":
        purchases = RawMaterialPurchase.objects.all().order_by("-id")
        serializer = RawMaterialPurchaseSerializer(purchases, many=True)
        return Response(serializer.data)

    serializer = RawMaterialPurchaseSerializer(data=request.data)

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
        movement_data["balance_after_kg"] = str(new_balance)

        if not movement_data.get("recorded_by"):
            movement_data["recorded_by"] = (
                request.user.username
                if request.user.is_authenticated
                else "System"
            )

        serializer = RawMaterialMovementSerializer(data=movement_data)

        if serializer.is_valid():
            serializer.save()

            # Update the roll's remaining weight.
            roll.remaining_weight_kg = new_balance

            if new_balance == 0:
                roll.status = "depleted"
            elif roll.status == "depleted":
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
