from unittest.mock import patch
from django.db import DatabaseError
from apps.common.testing import ApiTestCase
from apps.finance.models import Debt, LedgerEntry, MoneyTransaction
from .models import AcceptedDebt, Group, GroupMember, GroupSplit


class GroupSplitTests(ApiTestCase):
    def setUp(self):
        self.payer = self.register('split_payer@example.com')
        self.member = self.register('split_member@example.com')
        self.other = self.register('split_other@example.com')
        self.payer_id = self.payer.tokens['user_id']
        self.member_id = self.member.tokens['user_id']
        self.other_id = self.other.tokens['user_id']
        self.group = Group.objects.create(name='Dinner', owner_user_id=self.payer_id, invite_token='split-test')
        for user in (self.payer_id, self.member_id, self.other_id):
            GroupMember.objects.create(group=self.group, user_id=user, color='#876543')
        self.url = f'/api/v1/groups/{self.group.pk}/splits'
        self.body = dict(clientId='dinner-1', title='Dinner', amount=100,
                         members=[self.other_id, self.payer_id, self.member_id])

    def create(self, client=None, body=None):
        response = (client or self.payer).post(self.url, body or self.body, format='json')
        self.assertIn(response.status_code, (200, 201), response.content)
        return response.json()

    def decide(self, client, share, decision='accept'):
        return client.patch(self.url + '/shares/' + share['id'], {'decision': decision}, format='json')

    def test_exact_split_records_debts_and_requires_a_writable_role(self):
        self.assertEqual(self.member.post(self.url, self.body, format="json").status_code, 403)
        GroupMember.objects.filter(group=self.group, user_id=self.member_id).update(role="editor")
        bill = self.create(self.member)
        self.assertEqual(sum(s['amount'] for s in bill['shares']), 100)
        ordered = sorted(bill['shares'], key=lambda s: s['recipientId'])
        self.assertEqual([s['amount'] for s in ordered], [34, 33, 33])
        self.assertEqual([s['status'] for s in bill['shares']].count('payer'), 1)
        self.assertEqual([s['status'] for s in bill['shares']].count('accepted'), 2)
        self.assertEqual(Debt.objects.count(), 4)
        self.assertFalse(MoneyTransaction.objects.exists())
        self.assertFalse(LedgerEntry.objects.exists())
        self.assertEqual(self.create(self.member)['id'], bill['id'])
        self.assertEqual(GroupSplit.objects.count(), 1)
        bad = {**self.body, 'amount': 101}
        self.assertEqual(self.member.post(self.url, bad, format='json').status_code, 409)

    def test_immediate_shares_cannot_be_cancelled_by_a_decision_or_duplicated(self):
        bill = self.create()
        share = next(s for s in bill['shares'] if s['recipientId'] == self.member_id)
        rejected = next(s for s in bill['shares'] if s['recipientId'] == self.other_id)
        self.assertEqual(self.decide(self.payer, share).status_code, 404)
        self.assertEqual(self.decide(self.other, share).status_code, 404)
        self.assertEqual(self.decide(self.member, share).status_code, 200)
        self.assertEqual(self.decide(self.member, share).status_code, 200)
        self.assertEqual(Debt.objects.count(), 4)
        self.assertEqual(Debt.objects.get(user_id=self.member_id).kind, 'debt')
        self.assertEqual(Debt.objects.filter(user_id=self.payer_id).first().kind, 'receivable')
        self.assertEqual(Debt.objects.get(user_id=self.member_id).principal_toman, share['amount'])
        self.assertEqual(self.decide(self.member, share, 'reject').status_code, 409)
        self.assertEqual(self.decide(self.other, rejected, 'reject').status_code, 409)
        self.assertEqual(self.decide(self.other, rejected, 'reject').status_code, 409)
        self.assertEqual(self.decide(self.other, rejected).status_code, 200)
        self.assertEqual(Debt.objects.count(), 4)
        self.assertFalse(LedgerEntry.objects.exists())
        self.assertFalse(MoneyTransaction.objects.exists())
        # Agreed obligations survive group deletion; the outbox is independent.
        self.group.delete()
        self.assertEqual(AcceptedDebt.objects.count(), 2)
        self.assertEqual(Debt.objects.count(), 4)

    def test_membership_validation_and_pending_share_cannot_be_decided_after_leave(self):
        bill = self.create()
        share = next(s for s in bill['shares'] if s['recipientId'] == self.member_id)
        GroupMember.objects.filter(group=self.group, user_id=self.member_id).delete()
        self.assertEqual(self.decide(self.member, share).status_code, 404)
        self.assertEqual(self.member.get(self.url).status_code, 404)
        self.assertEqual(self.payer.post(self.url, {**self.body, 'clientId':'other'}, format='json').status_code, 404)
        for members, amount in (([self.payer_id, self.payer_id], 100),
                                ([self.other_id, self.member_id], 100),
                                ([self.payer_id, self.other_id], 1)):
            self.assertEqual(self.payer.post(self.url, {**self.body, 'members':members, 'amount':amount}, format='json').status_code, 400)
        self.assertEqual(Debt.objects.count(), 4)

    def test_delivery_failure_preserves_split_and_finance_read_repairs_it(self):
        with patch('apps.finance.peer_debts.materialize', side_effect=DatabaseError('temporary')):
            self.assertEqual(self.payer.post(self.url, self.body, format='json').status_code, 503)
        self.assertEqual(AcceptedDebt.objects.count(), 2)
        self.assertFalse(Debt.objects.exists())
        self.assertEqual(self.member.get('/api/v1/finance/debts').status_code, 200)
        self.assertEqual(Debt.objects.count(), 2)
        self.assertEqual(self.payer.post(self.url, self.body, format='json').status_code, 200)
        self.assertEqual(Debt.objects.count(), 4)
