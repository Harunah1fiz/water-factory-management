from rest_framework import serializers
from .models import (
    StaffMember, 
    RawMaterialPurchase, 
    RawMaterialRoll, 
    RawMaterialMovement,
    FleetDriver,
    DriverCommission,
    PettyCashTransaction,
    ProductionBatch,
    PackingSession,
    FinishedStockMovement,
    ExpenseRecord,
    FactoryTruck, DispatchRecord, CustomerAccount, DirectSaleRecord, CustomerPaymentRecord,
    FactoryNotification,
    PettyCashAdvanceRecord,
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
    supplier = serializers.CharField(source="supplier_name")
    specification = serializers.CharField(source="specifications", allow_blank=True)

    class Meta:
        model = RawMaterialPurchase
        fields = ["id", "invoice_number", "supplier", "purchase_date", "specification", "rolls_count", "total_weight_kg", "total_cost", "payment_method", "receipt_name", "notes", "recorded_by", "created_at"]
        read_only_fields = ["id", "created_at"]

class RawMaterialRollSerializer(serializers.ModelSerializer):
    class Meta:
        model = RawMaterialRoll
        fields = "__all__"
        read_only_fields = ["id", "remaining_weight_kg", "status", "created_at"]

class RawMaterialMovementSerializer(serializers.ModelSerializer):
    class Meta:
        model = RawMaterialMovement
        fields = "__all__"
        read_only_fields = ["id", "balance_after_kg", "movement_date"]


class FleetDriverSerializer(serializers.ModelSerializer):
    class Meta:
        model = FleetDriver
        fields = "__all__"

    def validate_commission_rate_per_bag(self, value):
        if value < 0:
            raise serializers.ValidationError("Commission rate cannot be negative.")
        return value


class DriverCommissionSerializer(serializers.ModelSerializer):
    driver_id = serializers.CharField(source="driver.external_id", read_only=True)
    driver_name = serializers.CharField(source="driver.name", read_only=True)

    class Meta:
        model = DriverCommission
        fields = ["id", "driver_id", "driver_name", "dispatch_number", "delivery_date", "bags_delivered", "rate_per_bag", "total_commission", "created_at"]
        read_only_fields = fields


class PettyCashTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = PettyCashTransaction
        fields = ["id", "transaction_type", "date", "category", "description", "amount", "reference", "recorded_by", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Amount must be greater than zero.")
        return value


class ProductionBatchSerializer(serializers.ModelSerializer):
    roll_id = serializers.IntegerField(source="roll.id", read_only=True)
    roll_code = serializers.CharField(source="roll.roll_code", read_only=True)
    net_consumed_kg = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    raw_cost_per_kg = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    expected_bags = serializers.IntegerField(read_only=True)
    packed_bags_so_far = serializers.IntegerField(read_only=True)
    class Meta:
        model = ProductionBatch
        fields = "__all__"
        read_only_fields = ["id", "roll_id", "roll_code", "net_consumed_kg", "raw_cost_per_kg", "expected_bags", "packed_bags_so_far", "status", "created_at"]


class PackingSessionSerializer(serializers.ModelSerializer):
    batch_id = serializers.IntegerField(source="batch.id", read_only=True)
    batch_code = serializers.CharField(source="batch.batch_code", read_only=True)
    class Meta:
        model = PackingSession
        fields = "__all__"
        read_only_fields = ["id", "batch_id", "batch_code", "total_wage", "created_at"]

    def validate(self, attrs):
        if self.instance is not None and set(attrs) - {"payment_status"}:
            raise serializers.ValidationError("Packing records are immutable except for payment status.")
        return attrs


class FinishedStockMovementSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinishedStockMovement
        fields = "__all__"
        read_only_fields = ["id", "balance_after", "created_at"]


class ExpenseRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExpenseRecord
        fields = "__all__"
        read_only_fields = ["id", "created_at"]

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Expense amount must be positive.")
        return value


class FactoryTruckSerializer(serializers.ModelSerializer):
    class Meta:
        model = FactoryTruck
        fields = "__all__"


class DispatchRecordSerializer(serializers.ModelSerializer):
    truck_id = serializers.CharField(source="truck.external_id", read_only=True)
    route_id = serializers.IntegerField(read_only=True)
    truck_code = serializers.SerializerMethodField()
    truck_capacity = serializers.IntegerField(source="capacity_at_load", read_only=True)

    def get_truck_code(self, obj):
        return obj.code_at_load or obj.truck.truck_code

    class Meta:
        model = DispatchRecord
        fields = "__all__"
        read_only_fields = ["id", "truck_id", "truck_code", "truck_capacity", "status", "reconciliation"]


class CustomerAccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomerAccount
        fields = "__all__"


class DirectSaleRecordSerializer(serializers.ModelSerializer):
    customer_id = serializers.CharField(source="customer.external_id", read_only=True)
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    class Meta:
        model = DirectSaleRecord
        fields = "__all__"
        read_only_fields = ["id", "customer_id", "customer_name", "total_value", "outstanding_balance"]


class CustomerPaymentRecordSerializer(serializers.ModelSerializer):
    customer_id = serializers.CharField(source="customer.external_id", read_only=True)
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    class Meta:
        model = CustomerPaymentRecord
        fields = "__all__"
        read_only_fields = ["id", "customer_id", "customer_name"]


class FactoryNotificationSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="external_id")
    targetPage = serializers.CharField(source="target_page")
    targetRecordId = serializers.CharField(source="target_record_id", allow_blank=True, required=False)
    createdAt = serializers.CharField(source="created_at")
    class Meta:
        model = FactoryNotification
        fields = ["id", "createdAt", "category", "severity", "title", "message", "targetPage", "targetRecordId", "read"]


class PettyCashAdvanceSerializer(serializers.ModelSerializer):
    class Meta:
        model = PettyCashAdvanceRecord
        fields = "__all__"
        read_only_fields = ["id"]
