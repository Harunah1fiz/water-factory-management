from django.contrib import admin
from .models import (
    RawMaterialMovement,
    RawMaterialPurchase,
    RawMaterialRoll,
)
# Register your models here.
admin.site.register(RawMaterialPurchase)
admin.site.register(RawMaterialRoll)
admin.site.register(RawMaterialMovement)