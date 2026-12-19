from datetime import timedelta
from django.utils import timezone
from apps.common.testing import ApiTestCase, PASSWORD
from rest_framework.test import APIClient
from .models import AuthSession, AuthToken, EmailOutbox, OAuthAccount, User


class EmailChangeTests(ApiTestCase):
    request_url = '/api/v1/me/email/request'
    confirm_url = '/api/v1/me/email/confirm'

    def setUp(self):
        self.client = self.register()

    def request_code(self, email='new@example.com'):
        result = self.client.post(self.request_url, {'email':email}, format='json')
        self.assertEqual(result.status_code,200,result.content)
        return EmailOutbox.objects.filter(template='change_email').latest('created_at').payload['code']

    def confirm(self, code, email='new@example.com', client=None):
        return (client or self.client).post(self.confirm_url, {'email':email,'code':code}, format='json')

    def test_new_email_is_verified_before_swap_and_google_subject_stays_bound(self):
        owner = User.objects.get(email='user@example.com')
        link = OAuthAccount.objects.create(user=owner,provider='google',provider_user_id='stable-subject',provider_email=owner.email)
        other_session=APIClient().post('/api/v1/auth/login',{'email':owner.email,'password':PASSWORD},format='json')
        self.assertEqual(other_session.status_code,200,other_session.content)
        AuthToken.objects.create(user=owner,purpose=AuthToken.Purpose.RESET_PASSWORD,token_hash='a'*64,
                                 expires_at=timezone.now()+timedelta(minutes=10))
        code = self.request_code()
        self.assertEqual(User.objects.get(pk=owner.pk).email,'user@example.com')
        mail = EmailOutbox.objects.filter(template='change_email').latest('created_at')
        self.assertEqual(mail.to_email,'new@example.com')
        self.assertNotEqual(AuthToken.objects.get(user=owner,purpose='change_email').token_hash,code)
        response = self.confirm(code)
        self.assertEqual(response.status_code,200,response.content)
        owner.refresh_from_db(); link.refresh_from_db()
        self.assertEqual(owner.email,'new@example.com'); self.assertIsNotNone(owner.email_verified_at)
        self.assertEqual(response.json()['email'],'new@example.com')
        self.assertEqual(link.provider_user_id,'stable-subject'); self.assertEqual(link.provider_email,'user@example.com')
        self.assertFalse(AuthToken.objects.filter(user=owner,purpose=AuthToken.Purpose.RESET_PASSWORD).exists())
        self.assertEqual(AuthSession.objects.filter(user=owner,revoked_at__isnull=True).count(),1)
        self.assertEqual(self.confirm(code).status_code,400)

    def test_wrong_code_budget_persists_and_expiry_is_enforced(self):
        code = self.request_code()
        wrong = '000000' if code != '000000' else '111111'
        for attempt in range(5):
            response = self.confirm(wrong)
            self.assertEqual(response.status_code,400,response.content)
            self.assertEqual(response.json()['error'],'invalid_code' if attempt < 4 else 'code_expired')
        self.assertEqual(self.confirm(code).status_code,400)
        token = AuthToken.objects.get(purpose='change_email')
        token.attempts=0; token.expires_at=timezone.now()-timedelta(seconds=1); token.save()
        self.assertEqual(self.confirm(code).json()['error'],'code_expired')
        self.assertTrue(User.objects.filter(email='user@example.com').exists())

    def test_owner_target_binding_duplicates_and_request_cooldown(self):
        stranger = self.register(email='stranger@example.com')
        code = self.request_code()
        self.assertEqual(self.confirm(code,client=stranger).status_code,400)
        self.assertEqual(self.confirm(code,email='different@example.com').status_code,400)
        self.assertEqual(self.client.post(self.request_url,{'email':'new@example.com'},format='json').status_code,429)
        self.assertEqual(self.client.post(self.request_url,{'email':'stranger@example.com'},format='json').status_code,409)
        # Another account claims the destination after issuance: swap must still fail.
        self.register(email='new@example.com')
        response=self.confirm(code)
        self.assertEqual(response.status_code,409,response.content)
        self.assertTrue(User.objects.filter(email='user@example.com').exists())

    def test_direct_profile_patch_cannot_bypass_email_confirmation(self):
        first=self.client.get('/api/v1/me/profile').json()
        result=self.client.patch('/api/v1/me/profile',{'email':'unverified@example.com','version':first['version']},format='json')
        self.assertEqual(result.status_code,200,result.content)
        self.assertEqual(result.json()['email'],'user@example.com')
