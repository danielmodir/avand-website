from unittest.mock import patch
from django.db import OperationalError
from apps.common.testing import ApiTestCase
from apps.finance.models import Debt, LedgerEntry, MoneyTransaction
from .models import AcceptedDebt, FriendActivity


class DebtApprovalTests(ApiTestCase):
    def setUp(self):
        self.a, self.b, self.c = [self.register(f"peer{x}@example.com", first_name=x) for x in ("Alice", "Bob", "Cara")]
        self.aid, self.bid = self.a.tokens["user_id"], self.b.tokens["user_id"]
        self.url = "/api/v1/social/friend-activities/"
        self.a.post(f"/api/v1/social/connections/{self.bid}/request")
        self.b.post(f"/api/v1/social/connections/{self.aid}/respond", {"accept": True}, format="json")

    def create(self, **extra):
        response = self.a.post(self.url, dict(friendId=self.bid, clientId="loan", kind="debt", title="Lunch", amount=120, date="2026-12-11", **extra), format="json")
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["debtStatus"], "pending")
        self.assertFalse(Debt.objects.exists())
        return self.url + response.json()["id"] + "/"

    def decide(self, client, url, decision):
        return client.patch(url, {"decision": decision}, format="json")

    def test_accept_permissions_idempotency_and_no_money(self):
        url = self.create()
        self.assertEqual(self.decide(self.a, url, "accept").status_code, 403)
        self.assertEqual(self.decide(self.c, url, "accept").status_code, 404)
        self.assertEqual(self.b.patch(url, {"done": True}, format="json").status_code, 400)
        for _ in range(2):
            self.assertEqual(self.decide(self.b, url, "accept").json()["debtStatus"], "accepted")
        self.assertEqual(self.decide(self.b, url, "reject").status_code, 409)
        rows = list(Debt.objects.order_by("kind"))
        self.assertEqual(len(rows), 2)
        debtor, creditor = rows
        self.assertEqual(str(debtor.user_id), self.bid)
        self.assertEqual(str(creditor.user_id), self.aid)
        self.assertEqual(str(debtor.friend_id), self.aid)
        self.assertEqual(str(creditor.friend_id), self.bid)
        self.assertEqual(creditor.principal_toman, 120)
        self.assertEqual(creditor.subject, "Lunch")
        self.assertEqual(str(creditor.due_date), "2026-12-11")
        self.assertFalse(creditor.remind)
        self.assertFalse(MoneyTransaction.objects.exists())
        self.assertFalse(LedgerEntry.objects.exists())
        self.assertEqual(self.a.get("/api/v1/finance/state").json()["wallet_balance_toman"], 0)
        self.a.delete(f"/api/v1/social/connections/{self.bid}")
        self.assertEqual(AcceptedDebt.objects.count(), 1)
        self.assertEqual(len(self.b.get("/api/v1/finance/debts").json()["debts"]), 1)

    def test_reject_is_final_and_never_financial(self):
        url = self.create()
        for _ in range(2):
            self.assertEqual(self.decide(self.b, url, "reject").json()["debtStatus"], "rejected")
        self.assertEqual(self.decide(self.b, url, "accept").status_code, 409)
        self.assertFalse(AcceptedDebt.objects.exists())
        self.assertEqual(self.a.get("/api/v1/finance/debts").json()["debts"], [])

    def test_interrupted_delivery_repairs_on_retry_or_read(self):
        url = self.create()
        with patch("apps.finance.peer_debts.materialize", side_effect=OperationalError("interrupted")):
            self.assertEqual(self.decide(self.b, url, "accept").status_code, 503)
        self.assertEqual(FriendActivity.objects.get().debt_status, "accepted")
        self.assertFalse(Debt.objects.exists())
        self.assertEqual(self.decide(self.b, url, "accept").status_code, 200)
        self.assertEqual(Debt.objects.count(), 2)
        # A missing projection is repaired even after the friendship disappears.
        Debt.objects.filter(user_id=self.bid).delete()
        self.a.delete(f"/api/v1/social/connections/{self.bid}")
        self.assertEqual(len(self.b.get("/api/v1/finance/debts").json()["debts"]), 1)
        self.assertEqual(Debt.objects.count(), 2)

    def test_title_limit_and_reserved_personal_id(self):
        response = self.a.post(self.url, dict(friendId=self.bid, clientId="too-long", kind="debt", title="x" * 161, amount=1), format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.a.post("/api/v1/finance/debts", {"client_id": "peer-reserved"}, format="json").status_code, 400)

    def test_sender_debt_direction_and_immutable_retry(self):
        url = self.create(debtDirection="sender")
        self.assertEqual(self.decide(self.b, url, "accept").status_code, 200)
        self.assertEqual(Debt.objects.get(user_id=self.aid).kind, "debt")
        self.assertEqual(Debt.objects.get(user_id=self.bid).kind, "receivable")
        response = self.a.post(self.url, dict(friendId=self.bid, clientId="loan", kind="debt", title="Lunch", amount=120, date="2026-12-11"), format="json")
        self.assertEqual(response.status_code, 409)

    def test_second_finance_insert_failure_rolls_back_both(self):
        from django.db.models.query import QuerySet
        original = QuerySet.get_or_create
        calls = []

        def failing(query, *args, **kwargs):
            if query.model is Debt:
                calls.append(True)
                if len(calls) == 2:
                    raise OperationalError("second insert interrupted")
            return original(query, *args, **kwargs)

        url = self.create()
        with patch.object(QuerySet, "get_or_create", failing):
            self.assertEqual(self.decide(self.b, url, "accept").status_code, 503)
        self.assertFalse(Debt.objects.exists())
        self.assertEqual(AcceptedDebt.objects.count(), 1)
        self.assertEqual(self.decide(self.b, url, "accept").status_code, 200)
        self.assertEqual(Debt.objects.count(), 2)

    def test_unset_activity_dates_have_one_nullable_contract(self):
        for i, date in enumerate((None, "")):
            body = dict(friendId=self.bid, clientId=f"empty-date-{i}", kind="task", title="Read", amount=0, date=date)
            response = self.a.post(self.url, body, format="json")
            self.assertEqual(response.status_code, 201, response.content)
            self.assertIsNone(response.json()["date"])
            replay = self.a.post(self.url, body, format="json")
            self.assertEqual(replay.status_code, 200)
            self.assertIsNone(replay.json()["date"])
