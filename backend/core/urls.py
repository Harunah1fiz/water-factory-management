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
]