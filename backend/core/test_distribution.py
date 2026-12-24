from decimal import Decimal

from django.test import TestCase, TransactionTestCase
from django.contrib.auth import get_user_model
from django.test import Client
from .tests import authenticated_api_client
from .models import (
    DailySettlement,
    DispatchRecord,
    FinishedStockAccount,
    FinishedStockMovement,
)


class DistributionTests(TestCase):
    def setUp(self):
        FinishedStockAccount.objects.create(pk=1, opening_stock=3200)
        self.owner = authenticated_api_client("boss", "owner")
        self.staff = authenticated_api_client("desk", "dispatch")
        self.create("drivers", dict(external_id="D", name="Ada"))
        self.create(
            "trucks",
            dict(
                external_id="T",
                truck_code="T1",
                registration_number="ABC",
                capacity_bags=200,
                assigned_driver_id="D",
            ),
        )
        self.route = self.create("routes", dict(name="Lagos", price="230"))["id"]

    def create(self, url, data, client=None, expected=201):
        r = (client or self.owner).post("/api/" + url + "/", data, format="json")
        self.assertEqual(r.status_code, expected, r.data)
        return r.data

    def trip(self, n, expected=201):
        return self.create(
            "dispatches",
            dict(
                truck_external_id="T",
                route=self.route,
                bags_loaded=n,
                dispatch_number="DSP-" + str(DispatchRecord.objects.count()),
            ),
            self.staff,
            expected,
        )

    def finish(self, t, **values):
        self.create(f"dispatches/{t['id']}/complete", values, self.staff, 200)

    def settle(self, t, **values):
        return self.create(
            "settlements", dict(truck="T", date=t["date"], **values), expected=200
        )

    def test_five_trips_and_revision(self):
        self.trip(201, 400)
        for i, n in enumerate([200] * 4 + [50]):
            t = self.trip(n)
            self.assertEqual(t["trip_number"], i + 1)
            self.finish(t, sold=n)
        data = dict(actual=165000, fuel=25000, feeding=300)
        row = self.settle(t, **data)
        for k, v in dict(
            gross="195500.00",
            sales="2550.00",
            loading="2550.00",
            deductions="30400.00",
            expected="165100.00",
            variance="-100.00",
            sold=850,
        ).items():
            self.assertEqual(row[k], v)
        path = f"settlements/{row['id']}"
        self.create(
            "settlements", dict(truck="T", date=t["date"], **data), expected=400
        )
        self.create(path + "/submit", dict(version=1), self.staff, 200)
        self.create(path + "/finalize", dict(version=2), self.staff, 403)
        self.create(path + "/finalize", dict(version=2), expected=200)
        data.update(
            actual=165200,
            reason="count corrected",
            version=3,
            truck="T",
            date=t["date"],
        )
        url = "/api/" + path + "/"
        self.assertEqual(self.staff.patch(url, data, format="json").status_code, 403)
        edit = self.owner.patch(url, data, format="json")
        self.assertEqual(edit.data["variance"], "100.00")
        self.assertEqual(self.owner.patch(url, data, format="json").status_code, 400)
        self.create(
            path + "/void", dict(version=4, reason="wrong day"), self.staff, 403
        )
        self.create(path + "/void", dict(version=4, reason="wrong day"), expected=200)
        self.assertEqual(DailySettlement.objects.get().events.count(), 5)
        self.assertEqual(self.settle(t, actual=0)["sold"], 850)
        self.assertEqual(
            sum(
                FinishedStockMovement.objects.values_list("quantity_change", flat=True)
            ),
            -850,
        )

    def test_history_carry_and_returns(self):
        t = self.trip(200)
        self.finish(
            t, sold=160, returned=15, damaged=4, missing=1, carry=20, notes="lost"
        )
        self.create(f"dispatches/{t['id']}/complete", dict(sold=200), self.staff, 400)
        self.trip(181, 400)
        for url, values in [
            ("drivers/D", dict(name="Jane")),
            ("trucks/T", dict(capacity_bags=210)),
            (f"routes/{self.route}", dict(price=250)),
            ("commission-policy", dict(loading_basis="loaded")),
        ]:
            path = "/api/" + url + "/"
            self.assertEqual(
                self.staff.patch(path, values, format="json").status_code, 403
            )
            self.assertEqual(
                self.owner.patch(path, values, format="json").status_code, 200
            )
        t2 = self.trip(180)
        self.finish(t2, sold=200)
        row = self.settle(t, actual=0)
        self.assertEqual(row["gross"], "86800.00")
        self.assertEqual(row["loading"], "1140.00")
        self.assertEqual(row["sales"], "1080.00")
        old = self.owner.get("/api/dispatches/").data[-1]
        self.assertEqual(
            (old["truck_capacity"], old["driver_name"], old["selling_price_per_bag"]),
            (200, "Ada", "230.00"),
        )
        self.assertEqual(
            sum(
                FinishedStockMovement.objects.values_list("quantity_change", flat=True)
            ),
            -365,
        )

    def test_roles_reports_adjustments_receipts_and_void(self):
        from .models import ExpenseRecord

        accountant = authenticated_api_client("books", "accountant")
        supervisor = authenticated_api_client("line", "supervisor")
        manager = authenticated_api_client("mgr", "manager")
        self.assertEqual(supervisor.get("/api/settlements/").status_code, 403)
        self.assertEqual(self.staff.get("/api/reports/distribution/").status_code, 403)
        self.create("dispatches", {}, accountant, 403)
        t = self.trip(100)
        self.finish(t, sold=90, returned=10)
        data = dict(
            truck="T",
            date=t["date"],
            actual=20000,
            fuel=50,
            fuel_receipt=" fuel-22 ",
            extras=[dict(amount=50, description="toll", receipt="toll-2")],
            sales_adjusted=300,
        )
        self.create("settlements", data, expected=400)
        data["adjustment_reason"] = "Extra handling"
        self.create("settlements", data, self.staff, 403)
        row = self.create("settlements", data, manager, 200)
        self.assertEqual(row["expected"], "20030.00")
        path = f"settlements/{row['id']}"
        self.create(path + "/submit", dict(version=1), self.staff, 200)
        self.create(path + "/finalize", dict(version=2), accountant, 200)
        url = "/api/reports/distribution/"
        result = accountant.get(url).data
        self.assertEqual(len(result["groups"]), 3)
        self.assertTrue(all(g["gross"] == "20700.00" for g in result["groups"]))
        self.assertFalse(result["pending"])
        self.assertFalse(ExpenseRecord.objects.exists())
        self.create(
            "expenses",
            dict(
                reference="new",
                date=t["date"],
                category="Fuel",
                description="Route fuel",
                amount=50,
                recipient="Station",
                payment_method="Cash",
                submitted_by_id="1",
                submitted_by_name="Tester",
                receipt_reference="FUEL-22",
                has_receipt=True,
            ),
            expected=400,
        )
        self.create(path + "/void", dict(version=3, reason="error"), manager, 403)
        self.create(path + "/void", dict(version=3, reason="error"), expected=200)
        self.assertEqual(accountant.get(url).data["groups"], [])
        self.assertEqual(FinishedStockMovement.objects.count(), 2)
        self.assertEqual(self.settle(t, actual=0)["sold"], 90)
        self.assertEqual(FinishedStockMovement.objects.count(), 2)

    def test_reassignment_price_and_gate_sale(self):
        from .models import CustomerAccount, DirectSaleRecord

        t = self.trip(50)
        self.create(
            "dispatches",
            dict(
                truck_external_id="T",
                route=self.route,
                bags_loaded=50,
                dispatch_number=t["dispatch_number"],
            ),
            self.staff,
            400,
        )
        self.finish(t, sold=50)
        self.create("drivers", dict(external_id="B", name="Bisi"))
        self.assertEqual(
            self.owner.patch(
                "/api/trucks/T/", dict(assigned_driver_id="B"), format="json"
            ).status_code,
            200,
        )
        self.assertEqual(self.trip(1)["driver_name"], "Bisi")
        self.assertEqual(DispatchRecord.objects.get(pk=t["id"]).driver_name, "Ada")
        CustomerAccount.objects.create(external_id="C", name="Buyer")
        data = dict(
            reference="SALE",
            date=t["date"],
            customer_external_id="C",
            route=self.route,
            price_per_bag="1",
            quantity_bags=2,
            discount=0,
            is_return_or_refund=False,
            payment_method="Cash",
            amount_paid=460,
            responsible_staff="Desk",
        )
        self.create("direct-sales", data, self.staff)
        self.owner.patch(f"/api/routes/{self.route}/", dict(price=260), format="json")
        self.assertEqual(DirectSaleRecord.objects.get().total_value, 460)
        self.create(
            "direct-sales", dict(data, reference=t["dispatch_number"]), self.staff, 400
        )
        self.assertEqual(DirectSaleRecord.objects.count(), 1)

    def admin_client(self, with_staff_profile=True):
        if with_staff_profile:
            user = get_user_model().objects.get(username="boss")
        else:
            user = get_user_model().objects.create_user(
                username="site-admin", password="test-pass"
            )
        user.is_staff = True
        user.is_superuser = True
        user.save(update_fields=("is_staff", "is_superuser"))
        client = Client()
        client.force_login(user)
        return client

    def test_admin_price_correction_requires_reason_and_updates_reconciliation(self):
        from django.contrib.admin.models import LogEntry

        from .models import DistributionRoute, SettlementEvent

        trip = self.trip(100)
        self.finish(trip, sold=100)
        statement = self.settle(trip, actual=0)
        path = f"settlements/{statement['id']}"
        self.create(path + "/submit", {"version": 1}, self.staff, 200)
        self.create(path + "/finalize", {"version": 2}, expected=200)
        url = f"/admin/core/dispatchrecord/{trip['id']}/change/"
        client = self.admin_client()

        response = client.post(
            url,
            {
                "selling_price_per_bag": "310.00",
                "price_correction_reason": "",
                "_save": "Save",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            DispatchRecord.objects.get(pk=trip["id"]).selling_price_per_bag,
            Decimal("230.00"),
        )

        response = client.post(
            url,
            {
                "selling_price_per_bag": "310.00",
                "price_correction_reason": "Corrected to the actual dispatch price",
                "_save": "Save",
            },
        )
        self.assertEqual(response.status_code, 302)
        corrected = DispatchRecord.objects.get(pk=trip["id"])
        settlement = DailySettlement.objects.get(pk=statement["id"])
        self.assertEqual(corrected.selling_price_per_bag, Decimal("310.00"))
        self.assertEqual(settlement.statement["gross"], "31000.00")
        self.assertEqual(settlement.statement["expected"], "30400.00")
        self.assertEqual(settlement.statement["cash_due"], "30400.00")
        self.assertEqual(settlement.statement["variance"], "-30400.00")
        self.assertEqual(settlement.version, 4)
        self.assertEqual(DistributionRoute.objects.get(pk=self.route).price, Decimal("230.00"))
        event = SettlementEvent.objects.get(
            settlement=settlement, action="price_correction"
        )
        self.assertIn("actual dispatch price", event.reason)
        admin_log = LogEntry.objects.filter(object_id=str(trip["id"])).latest(
            "action_time"
        )
        self.assertIn("actual dispatch price", admin_log.get_change_message())

    def test_admin_price_correction_revises_bulk_line_without_changing_quantities(self):
        from .models import DailyDistribution, DailyDistributionLine
        from uuid import uuid4

        trip = self.trip(100)
        self.finish(trip, sold=100)
        self.create(
            "daily-distributions",
            {
                "truck": "T",
                "driver": "D",
                "date": trip["date"],
                "request_id": str(uuid4()),
                "loaded": 850,
                "sold": 850,
                "returned": 0,
                "damaged": 0,
                "missing": 0,
                "carry": 0,
                "trip_count": 5,
                "lines": [
                    {"route": self.route, "price": "230.00", "sold": 850}
                ],
                "recorded_ids": [trip["id"]],
                "submit": False,
            },
            self.staff,
        )
        statement = self.settle(trip, actual=0)
        original_distribution = DailyDistribution.objects.get(current=True)
        original_line = DailyDistributionLine.objects.get(
            distribution=original_distribution
        )

        response = self.admin_client(with_staff_profile=False).post(
            f"/admin/core/dispatchrecord/{trip['id']}/change/",
            {
                "selling_price_per_bag": "310.00",
                "price_correction_reason": "Corrected historical route price",
                "_save": "Save",
            },
        )
        self.assertEqual(response.status_code, 302)

        original_distribution.refresh_from_db()
        revised = DailyDistribution.objects.get(current=True)
        revised_lines = list(revised.lines.order_by("price"))
        settlement = DailySettlement.objects.get(pk=statement["id"])
        self.assertFalse(original_distribution.current)
        self.assertEqual(original_line.price, Decimal("230.00"))
        self.assertEqual(sum(line.sold for line in revised_lines), 850)
        self.assertEqual(sum(line.recorded for line in revised_lines), 100)
        corrected_trip_line = next(
            line for line in revised_lines if line.price == Decimal("310.00")
        )
        self.assertEqual(corrected_trip_line.sold, 100)
        self.assertEqual(corrected_trip_line.recorded, 100)
        self.assertEqual(settlement.statement["distribution"], revised.pk)
        self.assertEqual(settlement.statement["gross"], "203500.00")


class DistributionUpgradeTests(TransactionTestCase):
    def test_legacy_prices_commissions_and_movements_are_not_replayed(self):
        from django.db import connection
        from django.db.migrations.executor import MigrationExecutor
        from .models import DriverCommission

        target = [("core", "0012_pettycashadvancerecord")]
        executor = MigrationExecutor(connection)
        executor.migrate(target)
        old = executor.loader.project_state(target).apps

        def create(model, **kw):
            return old.get_model("core", model).objects.create(**kw)

        try:
            truck = create(
                "FactoryTruck",
                external_id="X",
                capacity_bags=200,
                truck_code="C",
                registration_number="Z",
            )
            driver = create(
                "FleetDriver", external_id="D", name="Ana", assigned_truck_id="X"
            )
            day = "2026-10-01"
            for i in range(2):
                create(
                    "DispatchRecord",
                    truck=truck,
                    dispatch_number=str(i),
                    date=day,
                    driver_id="D",
                    driver_name="A",
                    bags_loaded=150,
                    selling_price_per_bag="230.50",
                    reconciliation={"bagsSold": 150, "cashCollected": 34575},
                    status="reconciled",
                )
                create(
                    "DriverCommission",
                    driver=driver,
                    dispatch_number=str(i),
                    delivery_date=day,
                    bags_delivered=150,
                    rate_per_bag=4,
                    total_commission=600,
                )
                create(
                    "FinishedStockMovement",
                    reference=str(i),
                    movement_type="truck_dispatch",
                    date=day,
                    quantity_change=-150,
                    balance_after=1000 - i * 150,
                )
        finally:
            executor = MigrationExecutor(connection)
            executor.migrate(executor.loader.graph.leaf_nodes())
        self.assertEqual(
            DispatchRecord.objects.filter(
                trip_number=None,
                driver_name="A",
                selling_price_per_bag="230.50",
                reconciliation__bagsSold=150,
            ).count(),
            2,
        )
        self.assertEqual(
            DriverCommission.objects.filter(total_commission=600).count(), 2
        )
        self.assertEqual(FinishedStockMovement.objects.count(), 2)
        self.assertFalse(DailySettlement.objects.exists())


class HybridTests(TestCase):
    setUp = DistributionTests.setUp
    create = DistributionTests.create
    trip = DistributionTests.trip
    finish = DistributionTests.finish
    settle = DistributionTests.settle

    def payload(self, **updates):
        from uuid import uuid4
        from django.utils import timezone
        from zoneinfo import ZoneInfo

        data = dict(
            truck="T",
            driver="D",
            date=str(timezone.localdate(timezone=ZoneInfo("Africa/Lagos"))),
            request_id=str(uuid4()),
            loaded=850,
            sold=850,
            lines=[dict(route=self.route, price=230, sold=850)],
            submit=True,
            actual=165100,
            fuel=25000,
            feeding=300,
        )
        data.update(updates)
        return data

    def stock(self):
        return self.staff.get("/api/finished-stock/").data["current_stock"]

    def test_daily_without_count_and_duplicate(self):
        data = self.payload()
        preview = self.create("daily-distributions/preview", data, self.staff, 200)
        self.assertEqual(preview["statement"]["expected"], "165100.00")
        self.assertEqual(self.stock(), 3200)
        row = self.create("daily-distributions", data, self.staff)["statement"]
        self.assertFalse(DispatchRecord.objects.exists())
        self.assertIsNone(row["trip_count"])
        self.assertEqual(row["status"], "submitted")
        self.assertEqual(
            [
                row[k]
                for k in [
                    "gross",
                    "sales",
                    "loading",
                    "deductions",
                    "expected",
                    "variance",
                ]
            ],
            ["195500.00", "2550.00", "2550.00", "30400.00", "165100.00", "0.00"],
        )
        self.create("daily-distributions", data, self.staff, 400)
        self.create("daily-distributions", self.payload(), self.staff, 400)
        self.assertEqual(self.stock(), 2350)
        self.assertEqual(DailySettlement.objects.count(), 1)
        self.create(f"settlements/{row['id']}/finalize", dict(version=1), expected=200)
        groups = self.owner.get("/api/reports/distribution/").data["groups"]
        self.assertEqual(len(groups), 3)
        self.assertTrue(
            all(g["trips"] is None and g["gross"] == "195500.00" for g in groups)
        )
        self.create(
            f"settlements/{row['id']}/void",
            dict(version=2, reason="error"),
            expected=200,
        )
        self.assertEqual(self.stock(), 2350)
        self.assertEqual(self.settle(data, actual=0)["sold"], 850)

    def test_partial_day(self):
        self.trip(250, 400)
        ids = []
        for _ in range(2):
            trip = self.trip(200)
            self.finish(trip, sold=200)
            ids.append(trip["id"])
        self.create("daily-distributions", self.payload(), self.staff, 400)
        self.create(
            "daily-distributions",
            self.payload(recorded_ids=ids, loaded=300, sold=300),
            self.staff,
            400,
        )
        data = self.payload(recorded_ids=ids, trip_count=5)
        result = self.create("daily-distributions", data, self.staff)
        self.assertEqual(result["load_delta"], 450)
        self.assertEqual(result["statement"]["expected"], "165100.00")
        self.assertEqual(self.stock(), 2350)
        self.assertEqual(DispatchRecord.objects.count(), 2)
        self.create(
            f"settlements/{result['statement']['id']}/finalize",
            dict(version=1),
            expected=200,
        )
        groups = self.owner.get("/api/reports/distribution/").data["groups"]
        self.assertTrue(
            all(g["gross"] == "195500.00" and g["sold"] == 850 for g in groups)
        )
        self.assertEqual(next(g for g in groups if g["kind"] == "Truck")["trips"], 5)

    def test_multiple_prices_corrections_and_stock(self):
        second = self.create("routes", dict(name="Other", price=250))["id"]
        lines = [
            dict(route=self.route, price=230, sold=400),
            dict(route=second, price=250, sold=400),
        ]
        data = self.payload(
            submit=False, lines=lines, sold=800, returned=30, damaged=10, carry=10
        )
        row = self.create("daily-distributions", data, self.staff)
        self.assertEqual(self.stock(), 2380)
        self.trip(10, 400)
        self.owner.patch(f"/api/routes/{self.route}/", dict(price=300), format="json")
        self.assertEqual(
            self.staff.get("/api/daily-distributions/").data[0]["gross"], "192000.00"
        )
        correction = self.payload(
            previous=row["id"],
            reason="recount",
            submit=False,
            lines=lines,
            loaded=845,
            sold=800,
            returned=25,
            damaged=10,
            carry=10,
        )
        self.create("daily-distributions", correction, self.staff, 403)
        self.create("daily-distributions", correction, self.owner)
        self.assertEqual(self.stock(), 2380)
        self.assertEqual(self.settle(data, actual=0)["gross"], "192000.00")

    def test_daily_route_price_override_requires_authorized_reason(self):
        overridden = self.payload(
            lines=[
                dict(
                    route=self.route,
                    price="240.50",
                    sold=850,
                    override_reason="Temporary market adjustment",
                )
            ]
        )
        without_reason = {
            **overridden,
            "lines": [{k: v for k, v in overridden["lines"][0].items() if k != "override_reason"}],
        }
        self.create("daily-distributions", without_reason, self.owner, 400)
        self.create("daily-distributions", overridden, self.staff, 403)
        result = self.create("daily-distributions", overridden, self.owner)
        line = self.staff.get("/api/daily-distributions/").data[0]["lines"][0]
        self.assertEqual(line["price"], "240.50")
        self.assertEqual(line["override_reason"], "Temporary market adjustment")
        self.assertEqual(result["gross"], "204425.00")

    def test_daily_distribution_rejects_invalid_configured_route_price(self):
        from .models import DistributionRoute

        DistributionRoute.objects.filter(pk=self.route).update(price="0.00")
        self.create("daily-distributions", self.payload(), self.owner, 400)
        self.assertEqual(self.stock(), 3200)

    def test_backdating_and_rollback(self):
        from datetime import date, timedelta

        day = str(date.fromisoformat(self.payload()["date"]) - timedelta(days=1))
        data = self.payload(
            date=day,
            submit=False,
            loaded=850,
            sold=830,
            carry=20,
            lines=[dict(route=self.route, price=230, sold=830)],
        )
        self.create("daily-distributions", data, self.staff, 403)
        self.create("daily-distributions", data, self.owner)
        self.trip(181, 400)
        t = self.trip(180)
        self.assertEqual(t["carry_in"], 20)
        self.finish(t, sold=200)
        earlier = self.payload(
            date=str(date.fromisoformat(day) - timedelta(days=1)),
            loaded=3000,
            sold=3000,
            lines=[dict(route=self.route, price=230, sold=3000)],
        )
        self.create("daily-distributions", earlier, self.owner, 400)
        self.assertEqual(self.stock(), 2170)
        self.create(
            "daily-distributions",
            self.payload(recorded_ids=[t["id"]], loaded=830, actual=-2),
            self.staff,
            400,
        )
        self.assertEqual(self.stock(), 2170)
        self.assertFalse(DailySettlement.objects.exists())

    def test_effective_running_balance_and_continuity(self):
        from datetime import date, timedelta

        self.trip(200)
        day = str(date.fromisoformat(self.payload()["date"]) - timedelta(days=1))
        conflict = self.payload(date=day, submit=False, carry=10, loaded=860)
        self.create("daily-distributions", conflict, expected=400)
        data = self.payload(date=day, submit=False)
        self.create("daily-distributions", data)
        ledger = self.staff.get("/api/finished-stock/").data
        self.assertEqual(ledger["current_stock"], 2150)
        self.assertEqual(
            [x["balance_after"] for x in ledger["movements"]], [2150, 2350]
        )

    def test_daily_permissions_and_inconsistent_counts(self):
        for role in ["supervisor", "accountant"]:
            client = authenticated_api_client("daily-" + role, role)
            self.create("daily-distributions", self.payload(), client, 403)
        self.create("daily-distributions", self.payload(trip_count=1), self.staff, 400)
        self.create(
            "daily-distributions",
            self.payload(lines=[dict(route=self.route, price=20, sold=850)]),
            self.staff,
            403,
        )
        self.create(
            "daily-distributions",
            self.payload(loading_adjusted=0, adjustment_reason="test"),
            self.staff,
            403,
        )
        self.assertEqual(self.stock(), 3200)
        self.assertFalse(DailySettlement.objects.exists())
