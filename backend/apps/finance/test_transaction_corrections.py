from apps.common.testing import ApiTestCase


class TransactionCorrectionTests(ApiTestCase):
    def test_owner_can_edit_and_void_manual_expense_once(self):
        client = self.register()
        root = "/api/v1/finance/"
        account = client.post(root+"accounts", {"name":"Wallet","kind":"cash","client_id":"cash"}, format="json").json()["id"]
        for key, kind, amount in (("fund", "income", 700), ("expense", "expense", 200)):
            client.post(root+"transactions", {"request_id":key,"kind":kind,"amount_toman":amount,"account_id":account}, format="json")
        path = root+"transactions/correct"
        edit = {"request_id":"expense","correction_id":"edit","expected_amount_toman":200,
                "expected_note":"","amount_toman":250,"note":"Lunch","remove":False}
        other = self.register(email="finance-other@example.com")
        self.assertEqual(other.post(path, edit, format="json").status_code, 404)
        for _ in range(2):
            self.assertEqual(client.post(path, edit, format="json").status_code, 200)
        state = client.get(root+"state").json()
        self.assertEqual(state["wallet_balance_toman"], 450)
        self.assertEqual(next(row for row in state["transactions"] if row["request_id"] == "expense")["note"], "Lunch")
        self.assertEqual(client.post(path, {**edit,"correction_id":"stale"}, format="json").status_code, 409)
        removal = {"request_id":"expense","correction_id":"delete","expected_amount_toman":250,
                   "expected_note":"Lunch","remove":True}
        for _ in range(2):
            self.assertEqual(client.post(path, removal, format="json").status_code, 200)
        state = client.get(root+"state").json()
        self.assertEqual(state["wallet_balance_toman"], 700)
        self.assertEqual([row["request_id"] for row in state["transactions"]], ["fund"])
