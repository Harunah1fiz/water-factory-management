from django.urls import path
from . import views

urlpatterns = [
    path('', views.api_home, name='api_home'),

    # Authentication
    path('csrf/', views.csrf_token, name='csrf_token'),
    path('login/', views.login_view, name='login'),
    path("me/", views.current_user, name="current_user"),
    path("logout/", views.logout_view, name="logout"),

    # Staff
    path("staff/", views.staff_list, name="staff_list"),
    path("staff/<int:pk>/", views.staff_detail, name="staff_detail"),

    # Raw Materials
    path("raw-materials/purchases/", views.raw_material_purchase_list, name="raw_material_purchase_list"),
    path("raw-materials/rolls/", views.raw_material_roll_list, name="raw_material_roll_list"),
    path("raw-materials/movements/", views.raw_material_movement_list, name="raw_material_movement_list"),

    # Fleet drivers and delivery commissions
    path("drivers/", views.fleet_driver_list, name="fleet_driver_list"),
    path("driver-commissions/", views.driver_commission_list, name="driver_commission_list"),
    path("petty-cash/", views.petty_cash_ledger, name="petty_cash_ledger"),
    path("petty-cash/advances/", views.petty_cash_advance_list, name="petty_cash_advance_list"),
    path("production-batches/", views.production_batch_list, name="production_batch_list"),
    path("packing-sessions/", views.packing_session_list, name="packing_session_list"),
    path("finished-stock/", views.finished_stock_ledger, name="finished_stock_ledger"),
    path("expenses/", views.expense_list, name="expense_list"),
    path("expenses/<int:pk>/", views.expense_detail, name="expense_detail"),
    path("customers/", views.customer_list, name="customer_list"),
    path("direct-sales/", views.direct_sale_list, name="direct_sale_list"),
    path("customer-payments/", views.customer_payment_list, name="customer_payment_list"),
    path("trucks/", views.truck_list, name="truck_list"),
    path("dispatches/", views.dispatch_list, name="dispatch_list"),
    path("settings/", views.factory_settings, name="factory_settings"),
    path("notifications/", views.notification_list, name="notification_list"),
]
