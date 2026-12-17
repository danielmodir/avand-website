from datetime import date
from apps.common.testing import ApiTestCase
from .models import Account, InstallmentPlan, InstallmentPayment, MoneyTransaction
from .services import account_balance, post_transaction


class TransactionUpdateTests(ApiTestCase):
    def setUp(self):
        self.client = self.register()
        self.client.post('/api/v1/finance/accounts', {'client_id': 'cash', 'name': 'Cash', 'kind': 'cash'}, format='json')
        self.account = Account.objects.get(client_id='cash')
        self.owner = self.account.user_id
        post_transaction(self.owner, 'opening', 1000, self.account.id, 'fund')
        self.row = post_transaction(self.owner, 'expense', 100, self.account.id, 'expense', note='Lunch')
        self.body = {'request_id': 'expense', 'amount_toman': 150, 'note': 'Dinner', 'occurred_at': self.row.occurred_at.isoformat(),
                     'expected': {'amount_toman': 100, 'note': 'Lunch', 'occurred_at': self.row.occurred_at.isoformat()}}

    def edit(self, body=None, client=None):
        return (client or self.client).post('/api/v1/finance/transactions/update', body or self.body, format='json')

    def test_edit_and_lost_ack_retry_change_balance_once(self):
        for _ in range(2):
            self.assertEqual(self.edit().status_code, 200)
            self.assertEqual(account_balance(self.owner, self.account.id), 850)
        row = MoneyTransaction.objects.get(request_id='expense')
        self.assertEqual((row.amount_toman, row.note), (150, 'Dinner'))
        # A late retry of the original creation remains recognized and cannot undo the edit.
        post_transaction(self.owner, 'expense', 100, self.account.id, 'expense', note='Lunch', occurred_at=None)
        self.assertEqual(account_balance(self.owner, self.account.id), 850)

    def test_stale_snapshot_and_foreign_owner_cannot_modify_transaction(self):
        self.assertEqual(self.edit().status_code, 200)
        self.assertEqual(self.edit({**self.body, 'amount_toman': 175}).status_code, 409)
        stranger = self.register(email='edit-stranger@example.com')
        self.assertEqual(self.edit(client=stranger).status_code, 404)
        self.assertEqual(account_balance(self.owner, self.account.id), 850)

    def test_insufficient_funds_roll_back_both_record_and_entries(self):
        self.assertEqual(self.edit({**self.body, 'amount_toman': 1100}).status_code, 400)
        self.assertEqual(account_balance(self.owner, self.account.id), 900)
        self.row.refresh_from_db()
        self.assertEqual((self.row.amount_toman, self.row.note), (100, 'Lunch'))

    def test_linked_payment_amount_is_protected_but_note_and_date_can_change(self):
        plan = InstallmentPlan.objects.create(user_id=self.owner, client_id='plan', name='Plan', total_toman=300, count=3, first_due_date=date(2027, 1, 1))
        InstallmentPayment.objects.create(user_id=self.owner, plan=plan, index=0, transaction=self.row)
        self.assertEqual(self.edit().status_code, 400)
        body = {**self.body, 'amount_toman': 100, 'occurred_at': '2027-01-02T08:30:00Z'}
        self.assertEqual(self.edit(body).status_code, 200)
        self.assertEqual(InstallmentPayment.objects.count(), 1)
        self.assertEqual(account_balance(self.owner, self.account.id), 900)

    def test_invalid_inputs_are_rejected(self):
        for amount in (True, 0, -1, 1.5, '200', 9000000000000001):
            self.assertEqual(self.edit({**self.body, 'amount_toman': amount}).status_code, 400)
        for expected in (None, {}, {'amount_toman': 100, 'note': 'Lunch', 'occurred_at': 'invalid'}):
            self.assertEqual(self.edit({**self.body, 'expected': expected}).status_code, 400)
        self.assertEqual(self.edit({**self.body, 'occurred_at': 'invalid'}).status_code, 400)
