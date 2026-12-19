from datetime import datetime, timezone
from django.db import connections
from django.test.utils import CaptureQueriesContext
from apps.common.testing import ApiTestCase
from .models import Account, MoneyTransaction
from .services import post_transaction


class FinanceReadPerformanceTests(ApiTestCase):
    def setUp(self):
        self.client_owner=self.register(username='read_perf')
        self.owner=self.client_owner.tokens['user_id']
        self.account=Account.objects.create(user_id=self.owner,name='Cash',kind='cash')

    def read(self,query=''):
        return self.client_owner.get('/api/v1/finance/state'+query)

    def test_transaction_entries_are_batched_in_five_queries(self):
        post_transaction(self.owner,'income',1,self.account.id,'first')
        with CaptureQueriesContext(connections['finance']) as one:
            self.assertEqual(self.read().status_code,200)
        for i in range(49):post_transaction(self.owner,'income',1,self.account.id,'more-'+str(i))
        with CaptureQueriesContext(connections['finance']) as many:
            response=self.read()
        self.assertEqual(len(response.json()['transactions']),50)
        self.assertLessEqual(len(many),5,f'Finance queries: one transaction={len(one)}, fifty={len(many)}')

    def test_keyset_pages_have_no_gaps_or_duplicates_even_with_equal_timestamps(self):
        instant=datetime(2026,12,14,9,tzinfo=timezone.utc)
        for i in range(13):post_transaction(self.owner,'income',1,self.account.id,'page-'+str(i),occurred_at=instant)
        ids=[];before=None
        for _ in range(4):
            response=self.read('?limit=5'+('&before_id='+str(before) if before else ''))
            self.assertEqual(response.status_code,200,response.content)
            body=response.json();ids.extend(row['id'] for row in body['transactions'])
            self.assertEqual(body['wallet_balance_toman'],13)
            page=body['transaction_page'];before=page['next_before_id']
            if not page['has_more']:break
        self.assertEqual(len(ids),13);self.assertEqual(len(set(ids)),13)
        self.assertEqual(ids,sorted(ids,reverse=True))
        self.assertEqual(self.read('?limit=0').status_code,400)
        self.assertEqual(self.read('?before_id=not-an-id').status_code,400)
        other=self.register('other_perf@example.com',username='other_perf')
        account=Account.objects.create(user_id=other.tokens['user_id'],name='Other',kind='cash')
        foreign=post_transaction(other.tokens['user_id'],'income',1,account.id,'foreign')
        self.assertEqual(self.read('?before_id='+str(foreign.id)).status_code,404)
