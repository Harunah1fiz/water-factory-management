from rest_framework import serializers
from .models import (
    StaffMember, 
    RawMaterialPurchase, 
    RawMaterialRoll, 
    RawMaterialMovement
)


class StaffMemberSerializer(serializers.ModelSerializer):
    class Meta:
        model = StaffMember
        fields = [
            "id",
            "name",
            "role",
            "role_label",
            "phone",
            "email",
            "department",
            "status",
            "joined_date",
            "avatar_url",
            ]


class RawMaterialPurchaseSerializer(serializers.ModelSerializer):
    class Meta:
        model = RawMaterialPurchase
        fields = "__all__"

class RawMaterialRollSerializer(serializers.ModelSerializer):
    class Meta:
        model = RawMaterialRoll
        fields = "__all__"

class RawMaterialMovementSerializer(serializers.ModelSerializer):
    class Meta:
        model = RawMaterialMovement
        fields = "__all__"