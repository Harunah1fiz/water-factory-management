from datetime import date
from decimal import Decimal
from io import StringIO

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection
from django.test import TestCase
from rest_framework.test import APIClient

from .models import (
    DailySettlement,
    DispatchRecord,
    DistributionRoute,
    FactoryTruck,
    SettlementEvent,
    StaffMember,
)


class ResetBusinessDataCommandTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            username="keep-this-user", password="test-pass"
        )
        self.profile = StaffMember.objects.create(
            user=self.user,
            name="Owner",
            role="owner",
            role_label="Owner",
            joined_date=date(2026, 1, 1),
        )
        self.group = Group.objects.create(name="Keep this group")
        self.user.groups.add(self.group)
        self.permission = Permission.objects.first()

        truck = FactoryTruck.objects.create(
            external_id="TRUCK-1",
            truck_code="T1",
            registration_number="ABC-1",
            capacity_bags=100,
        )
        route = DistributionRoute.objects.create(name="Route 1", price=Decimal("10.00"))
        self.settlement = DailySettlement.objects.create(
            truck=truck,
            date=date(2026, 1, 1),
            status="draft",
            statement={"trips": []},
        )
        self.trip = DispatchRecord.objects.create(
            trip_number=1,
            route=route,
            settlement=self.settlement,
            dispatch_number="DSP-1",
            date_time="2026-01-01T10:00:00+01:00",
            date=date(2026, 1, 1),
            driver_id="DRIVER-1",
            driver_name="Driver",
            truck=truck,
            bags_loaded=10,
            destination=route.name,
            selling_price_per_bag=Decimal("10.00"),
        )
        self.event = SettlementEvent.objects.create(
            settlement=self.settlement,
            actor="Owner",
            action="created",
            snapshot={},
        )

    def test_default_run_is_dry_and_database_path_must_match(self):
        output = StringIO()
        call_command("reset_business_data", stdout=output)
        self.assertIn("Dry run only", output.getvalue())
        self.assertTrue(DispatchRecord.objects.filter(pk=self.trip.pk).exists())

        with self.assertRaises(CommandError):
            call_command(
                "reset_business_data",
                confirm="RESET-BUSINESS-DATA",
                confirm_db="/not/the/live/database.sqlite3",
                stdout=StringIO(),
            )
        self.assertTrue(DispatchRecord.objects.filter(pk=self.trip.pk).exists())

    def test_confirmed_reset_preserves_users_and_profiles(self):
        call_command(
            "reset_business_data",
            confirm="RESET-BUSINESS-DATA",
            confirm_db=str(connection.settings_dict["NAME"]),
            stdout=StringIO(),
        )

        self.assertTrue(get_user_model().objects.filter(pk=self.user.pk).exists())
        self.assertTrue(StaffMember.objects.filter(pk=self.profile.pk).exists())
        self.assertTrue(Group.objects.filter(pk=self.group.pk).exists())
        self.assertIsNotNone(self.permission)
        self.assertTrue(Permission.objects.filter(pk=self.permission.pk).exists())
        self.assertTrue(
            get_user_model().objects.get(pk=self.user.pk).groups.filter(
                pk=self.group.pk
            ).exists()
        )
        self.assertFalse(DispatchRecord.objects.exists())
        self.assertFalse(SettlementEvent.objects.exists())
        self.assertFalse(DailySettlement.objects.exists())
        self.assertFalse(FactoryTruck.objects.exists())
        self.assertFalse(DistributionRoute.objects.exists())

        api = APIClient()
        api.force_authenticate(user=self.user)
        stock = api.get("/api/finished-stock/")
        self.assertEqual(stock.status_code, 200)
        self.assertEqual(stock.data["opening_stock"], 0)
        self.assertEqual(stock.data["current_stock"], 0)
