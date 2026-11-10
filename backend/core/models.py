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
