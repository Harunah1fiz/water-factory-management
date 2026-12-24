from django.conf import settings
from django.db import models


class StaffMember(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="staff_profile",
    )
    name = models.CharField(max_length=150)
    role = models.CharField(max_length=50)
    role_label = models.CharField(max_length=100)
    phone = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    department = models.CharField(max_length=100, blank=True)
    status = models.CharField(max_length=20, default="active")
    joined_date = models.DateField()
    avatar_url = models.URLField(blank=True)

    def __str__(self):
        return self.name


class RawMaterialPurchase(models.Model):
    invoice_number = models.CharField(max_length=100, unique=True)
    supplier_name = models.CharField(max_length=150)
    purchase_date = models.DateField()
    specifications = models.CharField(max_length=255, blank=True)
    rolls_count = models.PositiveIntegerField()
    total_weight_kg = models.DecimalField(max_digits=12, decimal_places=2)
    total_cost = models.DecimalField(max_digits=12, decimal_places=2)
    payment_method= models.CharField(max_length=50, blank=True)
    receipt_name = models.CharField(max_length=150, blank=True)
    notes = models.TextField(blank=True)
    recorded_by = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    def __str__(self):
        return self.invoice_number


class RawMaterialRoll(models.Model):
    purchase = models.ForeignKey(
        RawMaterialPurchase,
        on_delete=models.PROTECT,
        related_name="rolls"
    )
    roll_code = models.CharField(max_length=100, unique=True)
    specification = models.CharField(max_length=100)
    original_weight_kg = models.DecimalField(max_digits=10, decimal_places=2)
    remaining_weight_kg = models.DecimalField(max_digits=10, decimal_places=2)
    cost_per_kg = models.DecimalField(max_digits=12, decimal_places=2)
    supplier = models.CharField(max_length=200)
    purchase_date = models.DateField()

    STATUS_CHOICES = [
        ("available", "Available"),
        ("in_use", "In Use"),
        ("depleted", "Depleted"),
    ]

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default="available"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.roll_code



class RawMaterialMovement(models.Model):
    MOVEMENT_TYPES = [
        ("received", "Material Received"),
        ("issued", "Issued to Production"),
        ("returned_usable", "Usable Material Returned"),
        ("waste", "Waste Deduction"),
        ("adjustment", "Stock Adjustment"),
    ]

    roll = models.ForeignKey(
        RawMaterialRoll,
        on_delete=models.PROTECT,
        related_name="movements"
    )

    movement_type = models.CharField(
        max_length=30,
        choices=MOVEMENT_TYPES
    )

    weight_change_kg = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    balance_after_kg = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    reference = models.CharField(max_length=100, blank=True)
    notes = models.TextField(blank=True)
    recorded_by = models.CharField(max_length=200)
    movement_date = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.roll.roll_code} - {self.movement_type}"


class FleetDriver(models.Model):
    external_id = models.CharField(max_length=100, unique=True)
    name = models.CharField(max_length=150)
    phone = models.CharField(max_length=30, blank=True)
    license_number = models.CharField(max_length=100, blank=True)
    assigned_truck_id = models.CharField(max_length=100, blank=True)
    commission_rate_per_bag = models.DecimalField(max_digits=10, decimal_places=2, default=4)

    def __str__(self):
        return self.name


class DriverCommission(models.Model):
    driver = models.ForeignKey(FleetDriver, on_delete=models.PROTECT, related_name="commissions")
    dispatch_number = models.CharField(max_length=100, unique=True)
    delivery_date = models.DateField()
    bags_delivered = models.PositiveIntegerField()
    rate_per_bag = models.DecimalField(max_digits=10, decimal_places=2)
    total_commission = models.DecimalField(max_digits=14, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-delivery_date", "-id"]

    def save(self, *args, **kwargs):
        self.total_commission = self.rate_per_bag * self.bags_delivered
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.dispatch_number} — {self.driver.name}"

class PettyCashAccount(models.Model):
    """Single factory petty-cash fund; balance is derived from its transactions."""
    opening_balance = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)


class PettyCashTransaction(models.Model):
    TYPES = [("opening", "Opening Balance"), ("replenishment", "Replenishment"), ("expense", "Expense")]
    account = models.ForeignKey(PettyCashAccount, on_delete=models.PROTECT, related_name="transactions")
    transaction_type = models.CharField(max_length=20, choices=TYPES)
    date = models.DateField()
    category = models.CharField(max_length=100, blank=True)
    description = models.CharField(max_length=255)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    reference = models.CharField(max_length=100, blank=True, unique=True, null=True)
    recorded_by = models.CharField(max_length=150)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
        constraints = [models.CheckConstraint(condition=models.Q(amount__gt=0), name="pettycash_amount_positive")]

class ProductionBatch(models.Model):
    SHIFT_CHOICES = [("Morning (6am - 2pm)", "Morning"), ("Afternoon (2pm - 10pm)", "Afternoon"), ("Night (10pm - 6am)", "Night")]
    batch_code = models.CharField(max_length=100, unique=True)
    date = models.DateField()
    shift = models.CharField(max_length=40, choices=SHIFT_CHOICES)
    specification = models.CharField(max_length=150)
    roll = models.ForeignKey(RawMaterialRoll, on_delete=models.PROTECT, related_name="batches")
    issued_kg = models.DecimalField(max_digits=10, decimal_places=2)
    usable_returned_kg = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    waste_kg = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    net_consumed_kg = models.DecimalField(max_digits=10, decimal_places=2)
    raw_cost_per_kg = models.DecimalField(max_digits=12, decimal_places=2)
    machine = models.CharField(max_length=100)
    operator = models.CharField(max_length=150)
    expected_yield_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    expected_bags = models.PositiveIntegerField()
    actual_produced_bags = models.PositiveIntegerField()
    accepted_bags = models.PositiveIntegerField()
    rejected_bags = models.PositiveIntegerField()
    packed_bags_so_far = models.PositiveIntegerField(default=0)
    supervisor_notes = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=[("normal", "Normal"), ("review_required", "Review Required")])
    recorded_by = models.CharField(max_length=150, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]


class PackingSession(models.Model):
    PAYMENT_STATUS = [("paid", "Paid"), ("unpaid", "Unpaid")]
    session_code = models.CharField(max_length=100, unique=True)
    batch = models.ForeignKey(ProductionBatch, on_delete=models.PROTECT, related_name="packing_sessions")
    date = models.DateField()
    worker_or_team = models.CharField(max_length=150)
    accepted_bags_packed = models.PositiveIntegerField()
    rejected_bags_found = models.PositiveIntegerField(default=0)
    rate_per_bag = models.DecimalField(max_digits=10, decimal_places=2)
    total_wage = models.DecimalField(max_digits=14, decimal_places=2)
    payment_status = models.CharField(max_length=10, choices=PAYMENT_STATUS, default="unpaid")
    notes = models.TextField(blank=True)
    recorded_by = models.CharField(max_length=150, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]


class FinishedStockAccount(models.Model):
    opening_stock = models.PositiveIntegerField(default=3200)


class FinishedStockMovement(models.Model):
    TYPES = [("production_in", "Production In"), ("truck_dispatch", "Truck Dispatch"), ("direct_sale", "Direct Sale"), ("good_return", "Good Return"), ("damaged", "Damaged"), ("reconciliation_adjustment", "Reconciliation Adjustment")]
    date = models.DateField()
    movement_type = models.CharField(max_length=40, choices=TYPES)
    quantity_change = models.IntegerField()
    balance_after = models.IntegerField()
    reference = models.CharField(max_length=100)
    reason = models.CharField(max_length=255)
    recorded_by = models.CharField(max_length=150)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
        constraints = [models.UniqueConstraint(fields=["movement_type", "reference"], name="unique_finished_stock_reference_type")]


class ExpenseRecord(models.Model):
    reference = models.CharField(max_length=100, unique=True)
    date = models.DateField()
    category = models.CharField(max_length=80)
    description = models.CharField(max_length=255)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    recipient = models.CharField(max_length=150)
    payment_method = models.CharField(max_length=50)
    submitted_by_id = models.CharField(max_length=100)
    submitted_by_name = models.CharField(max_length=150)
    receipt_reference = models.CharField(max_length=100, blank=True)
    has_receipt = models.BooleanField(default=False)
    notes = models.TextField(blank=True)
    status = models.CharField(max_length=20, default="recorded")
    history = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]


class FactoryTruck(models.Model):
    STATUS = [("available", "Available"), ("on_trip", "On Trip"), ("maintenance", "Maintenance")]
    external_id = models.CharField(max_length=100, unique=True)
    truck_code = models.CharField(max_length=50, unique=True)
    registration_number = models.CharField(max_length=50, unique=True)
    model = models.CharField(max_length=100, blank=True)
    capacity_bags = models.PositiveIntegerField()
    assigned_driver_id = models.CharField(max_length=100, blank=True)
    status = models.CharField(max_length=20, choices=STATUS, default="available")
    maintenance_notes = models.TextField(blank=True)


class DistributionRoute(models.Model):
    name = models.CharField(max_length=150, unique=True)
    price = models.DecimalField(max_digits=12, decimal_places=2)
    active = models.BooleanField(default=True)


class CommissionPolicy(models.Model):
    BASIS = [('sold', 'Bags sold'), ('loaded', 'New bags loaded')]
    sales_rate = models.DecimalField(max_digits=10, decimal_places=2, default=3)
    loading_rate = models.DecimalField(max_digits=10, decimal_places=2, default=3)
    sales_basis = models.CharField(max_length=6, choices=BASIS, default='sold')
    loading_basis = models.CharField(max_length=6, choices=BASIS, default='sold')


class DailySettlement(models.Model):
    truck = models.ForeignKey(FactoryTruck, on_delete=models.PROTECT)
    date = models.DateField()
    status = models.CharField(max_length=12, default='draft')
    version = models.PositiveIntegerField(default=1)
    # Frozen inputs and calculated decimal strings, including itemized expenses.
    statement = models.JSONField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['truck', 'date'],
            condition=~models.Q(status='voided'), name='one_active_truck_day')]


class SettlementEvent(models.Model):
    settlement = models.ForeignKey(DailySettlement, on_delete=models.PROTECT, related_name='events')
    actor = models.CharField(max_length=150)
    created = models.DateTimeField(auto_now_add=True)
    action = models.CharField(max_length=20)
    reason = models.TextField(blank=True)
    snapshot = models.JSONField()


class DispatchRecord(models.Model):
    trip_number = models.PositiveIntegerField(null=True)
    route = models.ForeignKey(DistributionRoute, null=True, on_delete=models.PROTECT)
    capacity_at_load = models.PositiveIntegerField(null=True)
    code_at_load = models.CharField(max_length=50, blank=True)
    registration_at_load = models.CharField(max_length=50, blank=True)
    carry_in = models.PositiveIntegerField(default=0)
    outcome = models.JSONField(null=True)
    settlement = models.ForeignKey(DailySettlement, null=True, on_delete=models.PROTECT, related_name='trips')
    STATUS = [("dispatched", "Dispatched"), ("reconciled", "Reconciled"), ("discrepancy", "Discrepancy")]
    dispatch_number = models.CharField(max_length=100, unique=True)
    date_time = models.CharField(max_length=40)
    date = models.DateField()
    driver_id = models.CharField(max_length=100)
    driver_name = models.CharField(max_length=150)
    truck = models.ForeignKey(FactoryTruck, on_delete=models.PROTECT, related_name="dispatches")
    bags_loaded = models.PositiveIntegerField()
    capacity_override_reason = models.TextField(blank=True)
    destination = models.CharField(max_length=150)
    customer_summary = models.CharField(max_length=255, blank=True)
    selling_price_per_bag = models.DecimalField(max_digits=12, decimal_places=2)
    estimated_fuel_and_trip_expense = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=STATUS, default="dispatched")
    reconciliation = models.JSONField(null=True, blank=True)

    class Meta:
        ordering = ["-date", "-id"]
        constraints = [models.UniqueConstraint(fields=['truck', 'date', 'trip_number'],
            name='unique_truck_daily_trip')]


class CustomerAccount(models.Model):
    CATEGORY = [("Wholesale Depot", "Wholesale Depot"), ("Retail Cooler", "Retail Cooler"), ("Event & Catering", "Event & Catering"), ("Walk-in Buyer", "Walk-in Buyer")]
    external_id = models.CharField(max_length=100, unique=True)
    name = models.CharField(max_length=150)
    category = models.CharField(max_length=40, choices=CATEGORY)
    phone = models.CharField(max_length=40, blank=True)
    location = models.CharField(max_length=150, blank=True)
    opening_balance = models.DecimalField(max_digits=14, decimal_places=2, default=0)


class DirectSaleRecord(models.Model):
    route = models.ForeignKey(DistributionRoute, null=True, blank=True, on_delete=models.PROTECT)
    route_name = models.CharField(max_length=150, blank=True)
    reference = models.CharField(max_length=100, unique=True)
    date = models.DateField()
    customer = models.ForeignKey(CustomerAccount, on_delete=models.PROTECT, related_name="sales")
    quantity_bags = models.PositiveIntegerField()
    price_per_bag = models.DecimalField(max_digits=12, decimal_places=2)
    discount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    is_return_or_refund = models.BooleanField(default=False)
    total_value = models.DecimalField(max_digits=14, decimal_places=2)
    payment_method = models.CharField(max_length=30)
    amount_paid = models.DecimalField(max_digits=14, decimal_places=2)
    outstanding_balance = models.DecimalField(max_digits=14, decimal_places=2)
    responsible_staff = models.CharField(max_length=150)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-date", "-id"]


class CustomerPaymentRecord(models.Model):
    reference = models.CharField(max_length=100, unique=True)
    date = models.DateField()
    customer = models.ForeignKey(CustomerAccount, on_delete=models.PROTECT, related_name="payments")
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    payment_method = models.CharField(max_length=30)
    notes = models.TextField(blank=True)
    recorded_by = models.CharField(max_length=150)

    class Meta:
        ordering = ["-date", "-id"]


class FactorySettingsConfig(models.Model):
    data = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)


class FactoryNotification(models.Model):
    external_id = models.CharField(max_length=100, unique=True)
    created_at = models.CharField(max_length=40)
    category = models.CharField(max_length=40)
    severity = models.CharField(max_length=20)
    title = models.CharField(max_length=255)
    message = models.TextField()
    target_page = models.CharField(max_length=50)
    target_record_id = models.CharField(max_length=100, blank=True)
    read = models.BooleanField(default=False)
    class Meta:
        ordering = ["-id"]


class PettyCashAdvanceRecord(models.Model):
    external_id = models.CharField(max_length=100, unique=True)
    reference = models.CharField(max_length=100, unique=True)
    date = models.DateField()
    recipient = models.CharField(max_length=150)
    purpose = models.CharField(max_length=255)
    cash_issued = models.DecimalField(max_digits=14, decimal_places=2)
    expenses_claimed = models.JSONField(default=list, blank=True)
    authorised_deductions = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    cash_returned = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    status = models.CharField(max_length=20, default="open")
    notes = models.TextField(blank=True)
    class Meta:
        ordering = ["-date", "-id"]


class DailyDistribution(models.Model):
    # Superseded versions are retained, including price and driver snapshots.
    truck = models.ForeignKey(FactoryTruck, on_delete=models.PROTECT, related_name="daily_records")
    date = models.DateField()
    request_id = models.UUIDField(unique=True)
    previous = models.OneToOneField("self", null=True, on_delete=models.PROTECT)
    current = models.BooleanField(default=True)
    driver = models.ForeignKey(FleetDriver, on_delete=models.PROTECT)
    driver_name = models.CharField(max_length=150)
    code = models.CharField(max_length=50)
    capacity = models.PositiveIntegerField()
    opening = models.PositiveIntegerField()
    loaded = models.PositiveIntegerField()
    returned = models.PositiveIntegerField()
    damaged = models.PositiveIntegerField()
    missing = models.PositiveIntegerField()
    carry = models.PositiveIntegerField()
    trip_count = models.PositiveIntegerField(null=True)
    notes = models.TextField(blank=True)
    reason = models.TextField(blank=True)
    actor = models.CharField(max_length=150)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["truck","date"],condition=models.Q(current=True),
            name="one_current_daily_distribution")]


class DailyDistributionLine(models.Model):
    distribution = models.ForeignKey(DailyDistribution, on_delete=models.PROTECT, related_name="lines")
    route = models.ForeignKey(DistributionRoute, on_delete=models.PROTECT)
    destination = models.CharField(max_length=150)
    price = models.DecimalField(max_digits=12, decimal_places=2)
    price_override_reason = models.TextField(blank=True)
    sold = models.PositiveIntegerField()
    # The part of this cumulative line already accounted for by physical trips.
    recorded = models.PositiveIntegerField(default=0)
