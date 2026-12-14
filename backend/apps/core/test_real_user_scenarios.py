"""Ten owner-provided failure scenarios. No external email or payment is sent."""
from datetime import timedelta
from unittest.mock import patch
from django.core import mail
from django.utils import timezone
from rest_framework.test import APIClient
from apps.common.testing import ApiTestCase, PASSWORD
from apps.core.models import EmailOutbox, User
from apps.core.services.email import send_pending
from apps.core.services.purge import purge_due_accounts
from apps.finance.models import Account, MoneyTransaction
from apps.finance.services import account_balance, post_transaction


class RealUserScenarios(ApiTestCase):
    def test_case_insensitive_email_unicode_name_and_apple_alias(self):
        email = 'Alias.Test+Notes@PrivateRelay.AppleID.com'
        name = "O’Connor O'Brien ژیلا 李 <script>"
        client = self.register(email, name, username='relay_case')
        self.assertEqual(User.objects.get().email, email.lower())
        self.assertEqual(client.get('/api/v1/me').json()['profile']['first_name'], name)
        for variant in (email.upper(), email.lower()):
            login = APIClient().post('/api/v1/auth/login', {'email': variant, 'password': PASSWORD}, format='json')
            self.assertEqual(login.status_code, 200, login.content)
        body = {'email': email.lower(), 'password': PASSWORD, 'username': 'duplicate_relay', 'gender': 'male', 'birth_date': '1995-05-20'}
        self.assertEqual(APIClient().post('/api/v1/auth/register', body, format='json').status_code, 409)
        self.assertEqual(User.objects.count(), 1)

    def test_reset_email_is_delivered_to_local_inbox_code_is_single_use_and_old_sessions_die(self):
        client = self.register('Student+Alias@icloud.com', username='student_alias')
        # Isolate the reset message from the signup message already verified above.
        EmailOutbox.objects.all().delete()
        response = APIClient().post('/api/v1/auth/password/forgot', {'email': 'STUDENT+ALIAS@ICLOUD.COM'}, format='json')
        self.assertEqual(response.status_code, 204)
        code = EmailOutbox.objects.get(template='reset_password').payload['code']
        self.assertEqual(send_pending(), (1, 0))
        self.assertEqual(mail.outbox[-1].to, ['student+alias@icloud.com'])
        self.assertIn(code, mail.outbox[-1].body)
        self.assertIsNone(EmailOutbox.objects.get().payload)
        token_response = APIClient().post('/api/v1/auth/password/code', {'email': 'student+alias@icloud.com', 'code': code}, format='json')
        self.assertEqual(token_response.status_code, 200)
        token = token_response.json()['token']
        done = APIClient().post('/api/v1/auth/password/reset', {'token': token, 'password': 'New-password-9876'}, format='json')
        self.assertEqual(done.status_code, 204)
        self.assertEqual(client.get('/api/v1/me').status_code, 401)
        self.assertEqual(APIClient().post('/api/v1/auth/password/reset', {'token': token, 'password': 'Other-password-9876'}, format='json').status_code, 400)
        self.assertEqual(APIClient().post('/api/v1/auth/login', {'email': 'student+alias@icloud.com', 'password': 'New-password-9876'}, format='json').status_code, 200)

    def test_zero_delivery_and_mail_connection_failure_keep_message_retryable(self):
        client = self.register(username='mail_retry')
        EmailOutbox.objects.all().delete()
        APIClient().post('/api/v1/auth/password/forgot', {'email': 'user@example.com'}, format='json')
        for side_effect in (None, OSError('simulated mail outage')):
            with patch('apps.core.services.email.send_mail', return_value=0, side_effect=side_effect):
                self.assertEqual(send_pending(), (0, 1))
            item = EmailOutbox.objects.get()
            self.assertEqual(item.status, 'pending')
            self.assertIsNotNone(item.payload)
            item.next_attempt_at = timezone.now() - timedelta(seconds=1)
            item.save(update_fields=['next_attempt_at'])
        self.assertEqual(send_pending(), (1, 0))

    def test_lost_response_and_many_payment_retries_move_money_once(self):
        client = self.register(username='payment_retry')
        owner = client.tokens['user_id']
        account = Account.objects.create(user_id=owner, name="O'Brien حساب", kind='cash')
        post_transaction(owner, 'opening', 1000, account.id, 'opening-case')
        # The server commits; the caller loses/discards the response and retries.
        first = post_transaction(owner, 'expense', 250, account.id, 'stable-payment')
        for _ in range(10):
            replay = post_transaction(owner, 'expense', 250, account.id, 'stable-payment')
            self.assertEqual(replay.id, first.id)
        self.assertEqual(account_balance(owner, account.id), 750)
        self.assertEqual(MoneyTransaction.objects.filter(request_id='stable-payment').count(), 1)

    def test_account_delete_is_accessible_and_purge_removes_financial_and_planning_data(self):
        client = self.register(username='delete_case')
        owner = client.tokens['user_id']
        account = Account.objects.create(user_id=owner, name='Delete test', kind='cash')
        post_transaction(owner, 'opening', 1000, account.id, 'delete-open')
        response = client.post('/api/v1/auth/account/deletion')
        self.assertEqual(response.status_code, 202)
        self.assertIn('purge_on', response.json())
        self.assertEqual(client.get('/api/v1/me').status_code, 401)
        User.objects.filter(pk=owner).update(deletion_requested_at=timezone.now()-timedelta(days=31))
        self.assertEqual(purge_due_accounts(), 1)
        self.assertFalse(User.objects.filter(pk=owner).exists())
        self.assertFalse(Account.objects.filter(user_id=owner).exists())
        self.assertFalse(MoneyTransaction.objects.filter(user_id=owner).exists())
