from datetime import date
from apps.common.testing import ApiTestCase
from .installments import schedule
from .models import LedgerEntry, MoneyTransaction


class InstallmentTests(ApiTestCase):
    def setUp(self):
        self.client = self.register()
        response = self.client.post('/api/v1/finance/accounts', {'name': 'Cash', 'kind': 'cash', 'client_id': 'cash'}, format='json')
        self.account = response.json()['id']
        self.body = {'client_id': 'plan', 'name': 'Laptop', 'total_toman': 1000, 'count': 3, 'first_due_date': '2027-01-31'}

    def test_schedule_clamps_months_and_preserves_every_toman(self):
        rows = schedule(1000, 3, date(2027, 1, 31))
        self.assertEqual([x['due_date'] for x in rows], ['2027-01-31', '2027-02-28', '2027-03-31'])
        self.assertEqual([x['amount_toman'] for x in rows], [334, 333, 333])

    def test_create_does_not_move_money_pay_retry_is_once(self):
        for _ in range(2):
            response = self.client.post('/api/v1/finance/installments', self.body, format='json')
            self.assertIn(response.status_code, [200, 201], response.content)
        self.assertEqual(MoneyTransaction.objects.count(), 0)
        self.client.post('/api/v1/finance/transactions', {'request_id':'fund', 'kind':'opening', 'amount_toman':334, 'account_id':self.account}, format='json')
        for _ in range(2):
            response = self.client.post('/api/v1/finance/installments/pay', {'client_id': 'plan', 'index': 0, 'account_id': self.account}, format='json')
            self.assertIn(response.status_code, [200, 201], response.content)
        self.assertEqual(MoneyTransaction.objects.count(), 2)
        self.assertEqual(list(LedgerEntry.objects.values_list('amount_toman', flat=True)), [334, -334])

    def test_other_owner_and_invalid_plan_cannot_post(self):
        self.client.post('/api/v1/finance/installments', self.body, format='json')
        other = self.register(email='other@example.com')
        self.assertEqual(other.get('/api/v1/finance/installments').json(), {'plans': [], 'payments': []})
        response = other.post('/api/v1/finance/installments/pay', {'client_id': 'plan', 'index': 0, 'account_id': self.account}, format='json')
        self.assertEqual(response.status_code, 404)
        for body in ({**self.body, 'count': 361}, {**self.body, 'first_due_date': '2027-02-31'}, {**self.body, 'total_toman': True}):
            response = self.client.post('/api/v1/finance/installments', body, format='json')
            self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(MoneyTransaction.objects.count(), 0)

    def test_insufficient_zero_and_foreign_account_do_not_create_payments(self):
        self.client.post('/api/v1/finance/installments', self.body, format='json')
        payload = {'client_id':'plan', 'index':2, 'account_id':self.account}
        self.assertEqual(self.client.post('/api/v1/finance/installments/pay', payload, format='json').status_code, 400)
        self.client.post('/api/v1/finance/transactions', {'request_id':'fund', 'kind':'opening', 'amount_toman':332, 'account_id':self.account}, format='json')
        self.assertEqual(self.client.post('/api/v1/finance/installments/pay', payload, format='json').status_code, 400)
        other = self.register(email='foreign-installment@example.com')
        foreign = other.post('/api/v1/finance/accounts', {'name':'Other','kind':'cash','client_id':'other'}, format='json').json()['id']
        self.assertEqual(self.client.post('/api/v1/finance/installments/pay', {**payload,'account_id':foreign}, format='json').status_code, 400)
        self.assertEqual(MoneyTransaction.objects.count(), 1)

    def test_final_payment_archives_plan_and_remains_retryable(self):
        plan = {**self.body, "count": 1}
        self.assertEqual(self.client.post("/api/v1/finance/installments", plan, format="json").status_code, 201)
        self.client.post("/api/v1/finance/transactions", {
            "request_id": "fund-final", "kind": "opening", "amount_toman": 1000, "account_id": self.account,
        }, format="json")
        payload = {"client_id": "plan", "index": 0, "account_id": self.account}
        for status in (201, 200):
            self.assertEqual(self.client.post("/api/v1/finance/installments/pay", payload, format="json").status_code, status)
        response = self.client.get("/api/v1/finance/installments").json()
        self.assertTrue(response["plans"][0]["archived"])
        self.assertEqual(len(response["payments"]), 1)
