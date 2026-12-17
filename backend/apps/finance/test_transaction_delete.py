from datetime import date
from apps.common.testing import ApiTestCase
from .models import Account, Debt, DebtSettlement, InstallmentPlan, InstallmentPayment, LedgerEntry, MoneyTransaction, Recurrence, RecurrenceOccurrence
from .services import account_balance, post_transaction


class TransactionDeleteTests(ApiTestCase):
    def setUp(self):
        self.client = self.register()
        self.client.post('/api/v1/finance/accounts', {'client_id':'cash','name':'Cash','kind':'cash'}, format='json')
        self.account = Account.objects.get(client_id='cash')
        self.owner = self.account.user_id
        self.fund = post_transaction(self.owner, 'opening', 1000, self.account.id, 'fund')

    def remove(self, request_id, client=None):
        return (client or self.client).post('/api/v1/finance/transactions/delete', {'request_id':request_id}, format='json')

    def test_owner_scope_and_duplicate_delete_restore_transfer_once(self):
        bank = Account.objects.create(user_id=self.owner,name='Bank',kind='bank')
        post_transaction(self.owner,'transfer',200,self.account.id,'move',destination_id=bank.id)
        stranger = self.register(email='delete-stranger@example.com')
        self.assertEqual(self.remove('move',stranger).status_code,200)
        self.assertEqual(account_balance(self.owner,bank.id),200)
        for _ in range(2):self.assertEqual(self.remove('move').status_code,200)
        self.assertEqual(account_balance(self.owner,self.account.id),1000)
        self.assertEqual(account_balance(self.owner,bank.id),0)

    def test_spent_income_cannot_be_removed_and_rollback_preserves_entries(self):
        post_transaction(self.owner,'expense',100,self.account.id,'spent')
        response=self.remove('fund')
        self.assertEqual(response.status_code,400)
        self.assertEqual(response.json()['error'],'financeInsufficientFunds')
        self.assertEqual(account_balance(self.owner,self.account.id),900)
        self.assertTrue(MoneyTransaction.objects.filter(request_id='fund').exists())
        self.assertEqual(LedgerEntry.objects.count(),2)

    def test_related_payment_records_are_removed_with_ledger_and_state(self):
        row=post_transaction(self.owner,'expense',100,self.account.id,'payment')
        debt=Debt.objects.create(user_id=self.owner,client_id='debt',kind='debt',person='A',subject='B',principal_toman=100)
        DebtSettlement.objects.create(debt=debt,transaction=row)
        plan=InstallmentPlan.objects.create(user_id=self.owner,client_id='plan',name='Plan',total_toman=100,count=1,first_due_date=date(2026,12,16))
        InstallmentPayment.objects.create(user_id=self.owner,plan=plan,index=0,transaction=row)
        schedule=Recurrence.objects.create(user_id=self.owner,client_id='schedule',name='Recurring',kind='expense',amount_toman=100,account=self.account,frequency='monthly',start_date=date(2026,12,16))
        RecurrenceOccurrence.objects.create(user_id=self.owner,schedule=schedule,due_date=date(2026,12,16),transaction=row)
        self.assertEqual(self.remove('payment').status_code,200)
        self.assertEqual(account_balance(self.owner,self.account.id),1000)
        self.assertFalse(DebtSettlement.objects.exists());self.assertFalse(InstallmentPayment.objects.exists());self.assertFalse(RecurrenceOccurrence.objects.exists())
        self.assertEqual([x['request_id'] for x in self.client.get('/api/v1/finance/state').json()['transactions']],['fund'])

    def test_validation(self):
        for value in [None,'',{},'x'*81]:
            self.assertEqual(self.client.post('/api/v1/finance/transactions/delete',{'request_id':value},format='json').status_code,400)
