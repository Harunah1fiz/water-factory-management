from decimal import Decimal

from django.test import TestCase, Client
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from .models import DriverCommission, RawMaterialMovement, RawMaterialPurchase, RawMaterialRoll, ProductionBatch, PackingSession, FinishedStockAccount, FinishedStockMovement, ExpenseRecord, StaffMember, CustomerAccount, FactoryTruck, DispatchRecord, DirectSaleRecord, CustomerPaymentRecord, FleetDriver, FactorySettingsConfig, FactoryNotification, PettyCashAdvanceRecord


def authenticated_api_client(username, role):
    user = get_user_model().objects.create_user(username=username, password="test-pass")
    StaffMember.objects.create(user=user, name=username, role=role, role_label=role.title(), joined_date="2026-01-01")
    client = APIClient()
    client.force_authenticate(user=user)
    return client


class RawMaterialApiTests(TestCase):
    def setUp(self):
        self.client = authenticated_api_client("raw-tester", "manager")

    def test_purchase_creates_rolls_and_received_ledger_atomically(self):
        response = self.client.post(
            "/api/raw-materials/purchases/",
            {
                "invoice_number": "INV-TEST-001",
                "supplier": "Film Supplier",
                "purchase_date": "2026-11-10",
                "specification": "50cl LDPE",
                "total_cost": "600",
                "payment_method": "Bank Transfer",
                "notes": "Test delivery",
                "recorded_by": "Tester",
                "rolls": [
                    {"roll_code": "TEST-ROLL-A", "weight_kg": "25.00"},
                    {"roll_code": "TEST-ROLL-B", "weight_kg": "25.00"},
                ],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.data)
        purchase = RawMaterialPurchase.objects.get(invoice_number="INV-TEST-001")
        self.assertEqual(purchase.supplier_name, "Film Supplier")
        self.assertEqual(purchase.total_weight_kg, Decimal("50.00"))
        self.assertEqual(purchase.rolls_count, 2)
        self.assertEqual(RawMaterialRoll.objects.filter(purchase=purchase).count(), 2)
        self.assertEqual(RawMaterialMovement.objects.filter(roll__purchase=purchase).count(), 2)
        self.assertEqual(RawMaterialRoll.objects.get(roll_code="TEST-ROLL-A").cost_per_kg, Decimal("12.00"))

    def test_duplicate_roll_code_rolls_back_entire_purchase(self):
        RawMaterialRoll.objects.create(
            purchase=RawMaterialPurchase.objects.create(
                invoice_number="INV-EXISTING",
                supplier_name="Old Supplier",
                purchase_date="2026-11-09",
                rolls_count=1,
                total_weight_kg=Decimal("10.00"),
                total_cost=Decimal("100.00"),
            ),
            roll_code="TAKEN-ROLL",
            specification="50cl LDPE",
            original_weight_kg=Decimal("10.00"),
            remaining_weight_kg=Decimal("10.00"),
            cost_per_kg=Decimal("10.00"),
            supplier="Old Supplier",
            purchase_date="2026-11-09",
        )
        response = self.client.post(
            "/api/raw-materials/purchases/",
            {
                "invoice_number": "INV-TEST-002",
                "supplier": "Film Supplier",
                "purchase_date": "2026-11-10",
                "specification": "50cl LDPE",
                "total_cost": "100",
                "payment_method": "Cash",
                "rolls": [{"roll_code": "TAKEN-ROLL", "weight_kg": "10"}],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertFalse(RawMaterialPurchase.objects.filter(invoice_number="INV-TEST-002").exists())
        self.assertEqual(RawMaterialMovement.objects.count(), 0)

    def test_stock_movement_updates_balance_and_rejects_negative_stock(self):
        purchase = RawMaterialPurchase.objects.create(
            invoice_number="INV-TEST-003",
            supplier_name="Film Supplier",
            purchase_date="2026-11-10",
            rolls_count=1,
            total_weight_kg=Decimal("10.00"),
            total_cost=Decimal("100.00"),
        )
        roll = RawMaterialRoll.objects.create(
            purchase=purchase,
            roll_code="MOVEMENT-ROLL",
            specification="50cl LDPE",
            original_weight_kg=Decimal("10.00"),
            remaining_weight_kg=Decimal("10.00"),
            cost_per_kg=Decimal("10.00"),
            supplier="Film Supplier",
            purchase_date="2026-11-10",
        )

        response = self.client.post(
            "/api/raw-materials/movements/",
            {"roll": roll.id, "movement_type": "issued", "weight_change_kg": "-3", "reference": "BATCH-1", "recorded_by": "Tester"},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        roll.refresh_from_db()
        self.assertEqual(roll.remaining_weight_kg, Decimal("7.00"))
        self.assertEqual(roll.status, "in_use")

        rejected = self.client.post(
            "/api/raw-materials/movements/",
            {"roll": roll.id, "movement_type": "issued", "weight_change_kg": "-8", "reference": "BATCH-2", "recorded_by": "Tester"},
            format="json",
        )
        self.assertEqual(rejected.status_code, 400)
        roll.refresh_from_db()
        self.assertEqual(roll.remaining_weight_kg, Decimal("7.00"))
        self.assertEqual(RawMaterialMovement.objects.filter(roll=roll).count(), 1)


class DriverCommissionApiTests(TestCase):
    def setUp(self):
        self.client = authenticated_api_client("driver-tester", "dispatch")

    def post_commission(self, dispatch, rate, bags):
        return self.client.post(
            "/api/driver-commissions/",
            {
                "external_id": "driver-1",
                "name": "Amina Driver",
                "phone": "08000000000",
                "license_number": "LIC-1",
                "assigned_truck_id": "truck-1",
                "commission_rate_per_bag": str(rate),
                "dispatch_number": dispatch,
                "delivery_date": "2026-11-10",
                "bags_delivered": bags,
            },
            format="json",
        )

    def test_six_and_four_naira_rates_use_delivered_bags(self):
        six_rate = self.post_commission("DSP-100", 6, 1000)
        four_rate = self.post_commission("DSP-101", 4, 1000)

        self.assertEqual(six_rate.status_code, 201, six_rate.data)
        self.assertEqual(six_rate.data["total_commission"], "6000.00")
        self.assertEqual(six_rate.data["bags_delivered"], 1000)
        self.assertEqual(four_rate.status_code, 201, four_rate.data)
        self.assertEqual(four_rate.data["total_commission"], "4000.00")

    def test_duplicate_dispatch_keeps_original_rate_and_amount(self):
        original = self.post_commission("DSP-200", 6, 1000)
        changed = self.client.post(
            "/api/drivers/",
            {
                "external_id": "driver-1",
                "name": "Amina Driver",
                "phone": "08000000000",
                "license_number": "LIC-1",
                "assigned_truck_id": "truck-1",
                "commission_rate_per_bag": "4.00",
            },
            format="json",
        )
        duplicate = self.post_commission("DSP-200", 4, 1200)

        self.assertEqual(changed.status_code, 200)
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(duplicate.data["rate_per_bag"], "6.00")
        self.assertEqual(duplicate.data["total_commission"], "6000.00")
        self.assertEqual(DriverCommission.objects.count(), 1)

    def test_negative_rate_and_zero_delivered_bags_are_rejected(self):
        negative = self.post_commission("DSP-300", -1, 1000)
        zero_delivery = self.post_commission("DSP-301", 4, 0)
        self.assertEqual(negative.status_code, 400)
        self.assertEqual(zero_delivery.status_code, 400)


class PettyCashLedgerApiTests(TestCase):
    def setUp(self):
        self.client = authenticated_api_client("cash-tester", "accountant")
        self.url = "/api/petty-cash/"

    def post_entry(self, kind, amount, reference):
        return self.client.post(self.url, {
            "transaction_type": kind,
            "date": "2026-11-10",
            "category": "Supplies",
            "description": "Test petty cash entry",
            "amount": str(amount),
            "reference": reference,
            "recorded_by": "Tester",
        }, format="json")

    def test_opening_balance_replenishment_and_expense_update_balance(self):
        self.assertEqual(self.post_entry("opening", "50000", "PC-OPEN-1").status_code, 201)
        self.assertEqual(self.post_entry("expense", "12000", "PC-EXP-1").status_code, 201)
        self.assertEqual(self.post_entry("replenishment", "20000", "PC-ADD-1").status_code, 201)
        ledger = self.client.get(self.url)
        self.assertEqual(ledger.data["opening_balance"], "50000.00")
        self.assertEqual(ledger.data["current_balance"], "58000.00")
        self.assertEqual(len(ledger.data["transactions"]), 3)

    def test_insufficient_balance_and_duplicate_reference_are_rejected(self):
        self.post_entry("opening", "100", "PC-OPEN-2")
        insufficient = self.post_entry("expense", "101", "PC-EXP-2")
        self.assertEqual(insufficient.status_code, 400)
        first = self.post_entry("replenishment", "10", "PC-DUP-1")
        duplicate = self.post_entry("replenishment", "10", "PC-DUP-1")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(duplicate.status_code, 400)

    def test_opening_balance_can_only_be_recorded_once(self):
        self.post_entry("opening", "100", "PC-OPEN-3")
        duplicate_opening = self.post_entry("opening", "200", "PC-OPEN-4")
        self.assertEqual(duplicate_opening.status_code, 400)

    def test_advance_issue_and_cash_return_flow_through_the_petty_cash_ledger(self):
        self.post_entry("opening", "50000", "PC-OPEN-ADV")
        advance = self.client.post("/api/petty-cash/advances/", {"external_id":"ADV-1", "reference":"PC-ADV-1", "date":"2026-11-11", "recipient":"Staff One", "purpose":"Transport", "cash_issued":"20000", "expenses_claimed":[], "authorised_deductions":"0", "cash_returned":"0", "status":"open", "notes":""}, format="json")
        self.assertEqual(advance.status_code, 201, advance.data)
        self.assertEqual(self.client.get(self.url).data["current_balance"], "30000.00")
        reconciled = self.client.patch("/api/petty-cash/advances/", {"id":"ADV-1", "expenses_claimed":[], "authorised_deductions":"0", "cash_returned":"5000", "status":"reconciled", "notes":""}, format="json")
        self.assertEqual(reconciled.status_code, 200, reconciled.data)
        self.assertEqual(self.client.get(self.url).data["current_balance"], "35000.00")
        self.assertEqual(PettyCashAdvanceRecord.objects.get(external_id="ADV-1").status, "reconciled")


class ProductionAndFinishedStockApiTests(TestCase):
    def setUp(self):
        self.client = authenticated_api_client("production-tester", "supervisor")
        purchase = RawMaterialPurchase.objects.create(invoice_number="INV-PROD-1", supplier_name="Film", purchase_date="2026-11-10", rolls_count=1, total_weight_kg=Decimal("100.00"), total_cost=Decimal("1000.00"))
        self.roll = RawMaterialRoll.objects.create(purchase=purchase, roll_code="PROD-ROLL-1", specification="50cl", original_weight_kg=Decimal("100.00"), remaining_weight_kg=Decimal("100.00"), cost_per_kg=Decimal("10.00"), supplier="Film", purchase_date="2026-11-10")

    def test_production_and_packing_update_raw_and_finished_stock_atomically(self):
        batch = self.client.post("/api/production-batches/", {"batch_code":"BATCH-1", "date":"2026-11-10", "shift":"Morning (6am - 2pm)", "specification":"50cl", "roll":self.roll.id, "issued_kg":"50", "usable_returned_kg":"5", "waste_kg":"1", "machine":"M1", "operator":"Operator", "expected_yield_per_kg":"20", "actual_produced_bags":900, "accepted_bags":850, "rejected_bags":50, "supervisor_notes":"", "recorded_by":"Tester"}, format="json")
        self.assertEqual(batch.status_code, 201, batch.data)
        self.roll.refresh_from_db()
        self.assertEqual(self.roll.remaining_weight_kg, Decimal("55.00"))
        session = self.client.post("/api/packing-sessions/", {"session_code":"PACK-1", "batch":batch.data["id"], "date":"2026-11-10", "worker_or_team":"Team A", "accepted_bags_packed":800, "rejected_bags_found":2, "rate_per_bag":"2.50", "payment_status":"unpaid", "notes":"", "recorded_by":"Tester"}, format="json")
        self.assertEqual(session.status_code, 201, session.data)
        ledger = self.client.get("/api/finished-stock/")
        self.assertEqual(ledger.data["current_stock"], 4000)
        self.assertEqual(ledger.data["movements"][0]["reference"], "PACK-1")

    def test_finished_stock_rejects_negative_balance_and_requires_authentication(self):
        anonymous = APIClient().get("/api/finished-stock/")
        self.assertEqual(anonymous.status_code, 403)
        denied = self.client.post("/api/finished-stock/", {"date":"2026-11-10", "movement_type":"damaged", "quantity_change":-3201, "reference":"DAMAGE-1", "reason":"Test", "recorded_by":"Tester"}, format="json")
        self.assertEqual(denied.status_code, 400)
        self.assertEqual(FinishedStockMovement.objects.count(), 0)


class ExpenseApiTests(TestCase):
    def setUp(self):
        self.client = authenticated_api_client("expense-tester", "accountant")

    def test_expenses_persist_and_can_be_marked_paid_without_approval_flow(self):
        data = {"reference":"EXP-TEST-1", "date":"2026-11-10", "category":"Fuel and transport", "description":"Generator diesel", "amount":"12500", "recipient":"Fuel Station", "payment_method":"Cash", "submitted_by_id":"1", "submitted_by_name":"Tester", "receipt_reference":"RCPT-1", "has_receipt":True, "notes":"", "status":"recorded", "history":[]}
        created = self.client.post("/api/expenses/", data, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        paid = self.client.patch(f"/api/expenses/{created.data['id']}/", {"status":"paid", "actor_name":"Tester", "actor_role":"Accountant", "date":"2026-11-10 16:00"}, format="json")
        self.assertEqual(paid.status_code, 200, paid.data)
        self.assertEqual(paid.data["status"], "paid")
        self.assertEqual(paid.data["history"][-1]["action"], "paid")
        self.assertEqual(ExpenseRecord.objects.count(), 1)

    def test_staff_role_cannot_read_another_roles_module(self):
        response = self.client.get("/api/production-batches/")
        self.assertEqual(response.status_code, 403)


class StaffAccountApiTests(TestCase):
    def setUp(self):
        self.client = authenticated_api_client("owner-tester", "owner")

    def test_staff_creation_provisions_a_linked_login_account(self):
        response = self.client.post("/api/staff/", {"name":"New Supervisor", "role":"supervisor", "role_label":"Production Supervisor", "phone":"08000000000", "email":"supervisor@example.com", "department":"Production", "status":"active", "joined_date":"2026-11-10", "avatar_url":"", "username":"new-supervisor", "password":"SafeInitialPass123"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        staff = StaffMember.objects.get(pk=response.data["id"])
        self.assertEqual(staff.user.username, "new-supervisor")
        self.assertTrue(staff.user.check_password("SafeInitialPass123"))


class SalesAndDispatchApiTests(TestCase):
    def setUp(self):
        self.client = authenticated_api_client("dispatch-tester", "dispatch")

    def test_direct_sale_and_return_update_finished_stock(self):
        customer = self.client.post("/api/customers/", {"external_id":"C-1", "name":"Depot", "category":"Wholesale Depot", "phone":"", "location":"Lagos", "opening_balance":"0"}, format="json")
        self.assertEqual(customer.status_code, 201, customer.data)
        sale = self.client.post("/api/direct-sales/", {"reference":"SALE-1", "date":"2026-11-11", "customer_external_id":"C-1", "quantity_bags":100, "price_per_bag":"350", "discount":"0", "is_return_or_refund":False, "payment_method":"Cash", "amount_paid":"35000", "responsible_staff":"Tester", "notes":""}, format="json")
        self.assertEqual(sale.status_code, 201, sale.data)
        self.assertEqual(self.client.get("/api/finished-stock/").data["current_stock"], 3100)
        returned = self.client.post("/api/direct-sales/", {"reference":"RETURN-1", "date":"2026-11-11", "customer_external_id":"C-1", "quantity_bags":10, "price_per_bag":"350", "discount":"0", "is_return_or_refund":True, "payment_method":"Cash", "amount_paid":"0", "responsible_staff":"Tester", "notes":""}, format="json")
        self.assertEqual(returned.status_code, 201, returned.data)
        self.assertEqual(self.client.get("/api/finished-stock/").data["current_stock"], 3110)

    def test_dispatch_updates_truck_and_reconciliation_returns_stock_and_records_commission(self):
        truck = self.client.post("/api/trucks/", {"external_id":"T-1", "truck_code":"TRK-1", "registration_number":"ABC-123", "model":"Van", "capacity_bags":1000, "assigned_driver_id":"D-1", "status":"available", "maintenance_notes":""}, format="json")
        self.assertEqual(truck.status_code, 201, truck.data)
        driver = self.client.post("/api/drivers/", {"external_id":"D-1", "name":"Driver One", "phone":"08000000000", "license_number":"LIC-1", "assigned_truck_id":"T-1", "commission_rate_per_bag":"4"}, format="json")
        self.assertEqual(driver.status_code, 201, driver.data)
        trip = self.client.post("/api/dispatches/", {"dispatch_number":"DSP-1", "date_time":"2026-11-11T09:00", "date":"2026-11-11", "driver_id":"D-1", "driver_name":"Driver One", "truck_external_id":"T-1", "bags_loaded":100, "destination":"Ikeja", "customer_summary":"", "selling_price_per_bag":"350", "estimated_fuel_and_trip_expense":"0", "recorded_by":"Tester"}, format="json")
        self.assertEqual(trip.status_code, 201, trip.data)
        self.assertEqual(FactoryTruck.objects.get(external_id="T-1").status, "on_trip")
        reconciled = self.client.patch("/api/dispatches/", {"id":trip.data["id"], "reconciliation":{"bagsSold":90, "goodBagsReturned":10, "damagedBags":0, "otherAdjustments":0, "adjustmentNotes":"", "cashCollected":31500, "bankTransfersReceived":0, "creditSalesAmount":0, "actualTripExpenses":0, "notes":""}}, format="json")
        self.assertEqual(reconciled.status_code, 200, reconciled.data)
        self.assertEqual(self.client.get("/api/finished-stock/").data["current_stock"], 3110)
        self.assertEqual(DriverCommission.objects.get(dispatch_number="DSP-1").total_commission, Decimal("360.00"))


class SettingsAndNotificationApiTests(TestCase):
    def setUp(self):
        self.client = authenticated_api_client("settings-owner", "owner")

    def test_factory_settings_and_notification_read_state_persist(self):
        settings = {"factoryName":"Anasam Pure Water", "notifications":{"lowStock":True}}
        saved = self.client.put("/api/settings/", settings, format="json")
        self.assertEqual(saved.status_code, 200, saved.data)
        self.assertEqual(FactorySettingsConfig.objects.get(pk=1).data, settings)
        notification = {"id":"ntf-test", "createdAt":"2026-11-11 10:00", "category":"low_stock", "severity":"warning", "title":"Low stock", "message":"Stock is low", "targetPage":"raw-materials", "targetRecordId":"", "read":False}
        created = self.client.post("/api/notifications/", notification, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        updated = self.client.patch("/api/notifications/", {"id":"ntf-test"}, format="json")
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertTrue(FactoryNotification.objects.get(external_id="ntf-test").read)


class DeploymentIntegrationTests(TestCase):
    def test_spa_root_and_refresh_paths_serve_the_built_frontend(self):
        client = Client()
        for path in ("/", "/dashboard", "/settings"):
            response = client.get(path)
            self.assertEqual(response.status_code, 200, path)
            self.assertContains(response, 'id="root"')

    def test_session_login_csrf_and_logout_round_trip(self):
        user = get_user_model().objects.create_user(username="login-owner", password="SafeLoginPass123")
        StaffMember.objects.create(
            user=user,
            name="Login Owner",
            role="owner",
            role_label="Owner",
            status="active",
            joined_date="2026-01-01",
        )
        client = APIClient(enforce_csrf_checks=True)
        csrf_response = client.get("/api/csrf/")
        self.assertEqual(csrf_response.status_code, 200)
        csrf_token = client.cookies["csrftoken"].value

        login_response = client.post(
            "/api/login/",
            {"username": "login-owner", "password": "SafeLoginPass123"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(login_response.status_code, 200, login_response.data)
        self.assertIn("sessionid", client.cookies)
        self.assertEqual(client.get("/api/me/").status_code, 200)

        # Django rotates the CSRF token at login; subsequent unsafe requests use
        # the new cookie value, matching the frontend's cookie lookup behavior.
        csrf_token = client.cookies["csrftoken"].value
        logout_response = client.post("/api/logout/", HTTP_X_CSRFTOKEN=csrf_token)
        self.assertEqual(logout_response.status_code, 200, logout_response.data)
        self.assertEqual(client.get("/api/me/").status_code, 403)
