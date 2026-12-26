import hashlib
import re
from datetime import timedelta
from unittest import mock
from urllib.parse import parse_qs, urlparse

from django.test import override_settings

from django.db import connections
from django.utils import timezone
from rest_framework.test import APIClient

from apps.common.testing import PASSWORD, ApiTestCase
from apps.core.models import AuthEvent, AuthSession, EmailOutbox, User, UserPurgeTask
from apps.core.services.purge import purge_due_accounts
from apps.planning.models import Task
from apps.social.models import Group, GroupItem, GroupMessage


class ErrorPageTests(ApiTestCase):
    def test_api_errors_are_json_and_pages_are_themed_html(self):
        api = APIClient().get("/api/v1/no-such-endpoint")
        self.assertEqual(api.status_code, 404)
        self.assertEqual(api.json(), {"error": "not_found"})
        page = APIClient().get("/no-such-page")
        self.assertEqual(page.status_code, 404)
        self.assertIn("text/html", page["Content-Type"])
        self.assertIn("این صفحه پیدا نشد", page.content.decode())

    def test_server_error_handler(self):
        from django.test import RequestFactory

        from config import urls

        api = urls.handler500(RequestFactory().get("/api/v1/x"))
        self.assertEqual((api.status_code, api.content), (500, b'{"error": "server_error"}'))
        page = urls.handler500(RequestFactory().get("/admin/x"))
        self.assertEqual(page.status_code, 500)
        self.assertIn("یه مشکل از سمت ما پیش اومد", page.content.decode())


class DatabaseRoutingTests(ApiTestCase):
    def test_each_app_lives_only_in_its_own_database(self):
        tables = {alias: set(connections[alias].introspection.table_names()) for alias in connections}
        self.assertIn("core_user", tables["default"])
        self.assertIn("planning_task", tables["planning"])
        self.assertIn("period_periodcycle", tables["period"])
        self.assertIn("social_connection", tables["social"])
        self.assertIn("calendar_data_occasion", tables["calendar"])
        self.assertNotIn("core_user", tables["planning"])
        self.assertNotIn("planning_task", tables["default"])
        self.assertNotIn("period_periodcycle", tables["planning"])


class AuthFlowTests(ApiTestCase):
    def test_register_provisions_profile_settings_and_default_desktops(self):
        client = self.register()
        me = client.get("/api/v1/me").json()
        self.assertRegex(me["profile"]["public_id"], r"^[0-9A-HJKMNP-TV-Z]{8}$")
        self.assertEqual(User.objects.get(email="user@example.com").id.version, 4)  # random, not time-ordered
        self.assertEqual(me["settings"]["calendar_primary"], "jalali")
        self.assertEqual([m["key"] for m in me["modules"]], ["occasions", "planning", "social", "notifications"])
        self.assertEqual(EmailOutbox.objects.filter(template="verify_email").count(), 1)  # the sign-up code

    def test_duplicate_email_and_weak_password_are_rejected(self):
        self.register()
        rest = {"username": "another", "gender": "male", "birth_date": "1990-01-01"}
        again = APIClient().post("/api/v1/auth/register", {"email": "USER@example.com", "password": PASSWORD, **rest}, format="json")
        self.assertEqual(again.status_code, 409)
        weak = APIClient().post("/api/v1/auth/register", {"email": "b@example.com", "password": "12345678", **rest}, format="json")
        self.assertEqual(weak.status_code, 400)
        self.assertEqual(weak.json()["error"], "weak_password")

    def test_signup_requires_username_and_leaves_profile_details_optional(self):
        registration = {"email": "c@example.com", "password": PASSWORD, "username": "sara_95"}
        def attempt(**over):
            return APIClient().post("/api/v1/auth/register", {**registration, **over}, format="json")

        missing_username = {"email": registration["email"], "password": PASSWORD}
        self.assertEqual(APIClient().post("/api/v1/auth/register", missing_username, format="json").status_code, 400)
        self.assertEqual(attempt(username="sara 95").status_code, 400)
        self.assertEqual(attempt(username="سارا").status_code, 400)
        self.assertEqual(attempt(gender="other").status_code, 400)
        self.assertEqual(attempt(birth_date="2100-01-01").status_code, 400)
        letters_only = attempt(password="abcdefghij")
        self.assertEqual(letters_only.json()["error"], "weak_password")
        ok = attempt(username="Sara_95")
        self.assertEqual(ok.status_code, 201, ok.content)
        code = EmailOutbox.objects.get(template="verify_email").payload["code"]
        tokens = APIClient().post("/api/v1/auth/email/code", {"email": "c@example.com", "code": code}, format="json").json()
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access_token']}")
        profile = client.get("/api/v1/me").json()["profile"]
        self.assertEqual((profile["username"], profile["gender"], profile["birth_date"]), ("sara_95", None, None))
        taken = attempt(email="d@example.com", username="SARA_95")
        self.assertEqual((taken.status_code, taken.json()["error"]), (409, "username_taken"))

    def test_birth_date_and_name_are_editable_but_gender_remains_fixed(self):
        client = self.register()
        version = client.get("/api/v1/me/profile").json()["version"]
        changed = client.patch("/api/v1/me/profile", {"gender": "female", "version": version}, format="json")
        self.assertEqual(changed.status_code, 400)
        changed = client.patch("/api/v1/me/profile", {"birth_date": "2001-01-01", "version": version}, format="json")
        self.assertEqual(changed.status_code, 200, changed.content)
        self.assertEqual(changed.json()["birth_date"], "2001-01-01")
        same = client.patch("/api/v1/me/profile", {"gender": "male", "birth_date": "1995-05-20", "first_name": "Sam", "version": changed.json()["version"]}, format="json")
        self.assertEqual(same.status_code, 200, same.content)
        bad_username = client.patch("/api/v1/me/profile", {"username": "with space", "version": same.json()["version"]}, format="json")
        self.assertEqual(bad_username.status_code, 400)

    def test_profile_birth_date_validation_email_identity_and_owner_isolation(self):
        client = self.register()
        other = self.register(email="other@example.com")
        url = "/api/v1/me/profile"
        current = client.get(url).json()
        for value in ("invalid", "2000-02-30", "2999-01-01", "1800-01-01"):
            invalid = client.patch(url, {"birth_date": value, "version": current["version"]}, format="json")
            self.assertEqual(invalid.status_code, 400, invalid.content)
        response = client.patch(url, {"birth_date": "1992-02-29", "first_name": "Updated", "last_name": "Name",
                                      "email": "hijacked@example.com", "version": current["version"]}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["first_name"], "Updated")
        self.assertEqual(response.json()["birth_date"], "1992-02-29")
        self.assertEqual(response.json()["email"], "user@example.com")
        self.assertTrue(response.json()["email_verified"])
        self.assertEqual(other.get(url).json()["birth_date"], "1995-05-20")

    def test_login_failure_does_not_reveal_whether_the_email_exists(self):
        self.register()
        wrong_pw = APIClient().post("/api/v1/auth/login", {"email": "user@example.com", "password": "nope-nope-1"}, format="json")
        no_user = APIClient().post("/api/v1/auth/login", {"email": "ghost@example.com", "password": "nope-nope-1"}, format="json")
        self.assertEqual(wrong_pw.status_code, 401)
        self.assertEqual(wrong_pw.json(), no_user.json())

    def test_refresh_rotates_and_replay_signs_out_everywhere(self):
        client = self.register()
        old_refresh = client.tokens["refresh_token"]
        rotated = APIClient().post("/api/v1/auth/refresh", {"refresh_token": old_refresh}, format="json")
        self.assertEqual(rotated.status_code, 200)
        new = rotated.json()
        self.assertNotEqual(new["refresh_token"], old_refresh)

        replay = APIClient().post("/api/v1/auth/refresh", {"refresh_token": old_refresh}, format="json")
        self.assertEqual(replay.status_code, 401)
        fresh = APIClient()
        fresh.credentials(HTTP_AUTHORIZATION=f"Bearer {new['access_token']}")
        self.assertEqual(fresh.get("/api/v1/me").status_code, 401)  # whole chain revoked
        self.assertTrue(AuthSession.objects.filter(revoked_reason="reuse_detected").exists())

    def test_logout_invalidates_the_access_token_immediately(self):
        client = self.register()
        self.assertEqual(client.post("/api/v1/auth/logout").status_code, 204)
        self.assertEqual(client.get("/api/v1/me").status_code, 401)

    def test_password_reset_flow(self):
        client = self.register()
        APIClient().post("/api/v1/auth/password/forgot", {"email": "user@example.com"}, format="json")
        mail = EmailOutbox.objects.filter(template="reset_password").latest("created_at")
        code = mail.payload["code"]
        wrong = APIClient().post("/api/v1/auth/password/code", {"email": "user@example.com", "code": "000000" if code != "000000" else "111111"}, format="json")
        self.assertEqual(wrong.json()["error"], "invalid_code")
        # Persian digits are fine.
        fa_code = code.translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))
        token = APIClient().post("/api/v1/auth/password/code", {"email": "user@example.com", "code": fa_code}, format="json").json()["token"]
        again = APIClient().post("/api/v1/auth/password/code", {"email": "user@example.com", "code": code}, format="json")
        self.assertEqual(again.json()["error"], "code_expired")  # a code works once
        done = APIClient().post("/api/v1/auth/password/reset", {"token": token, "password": "New-pass-9876"}, format="json")
        self.assertEqual(done.status_code, 204)
        self.assertEqual(client.get("/api/v1/me").status_code, 401)  # old sessions revoked
        reuse = APIClient().post("/api/v1/auth/password/reset", {"token": token, "password": "Other-pass-9876"}, format="json")
        self.assertEqual(reuse.status_code, 400)  # single use
        login = APIClient().post("/api/v1/auth/login", {"email": "user@example.com", "password": "New-pass-9876"}, format="json")
        self.assertEqual(login.status_code, 200)

    def test_reset_code_dies_after_five_wrong_tries(self):
        self.register()
        APIClient().post("/api/v1/auth/password/forgot", {"email": "user@example.com"}, format="json")
        code = EmailOutbox.objects.filter(template="reset_password").latest("created_at").payload["code"]
        bad = "123456" if code != "123456" else "654321"
        errors = [APIClient().post("/api/v1/auth/password/code", {"email": "user@example.com", "code": bad}, format="json").json()["error"] for _ in range(5)]
        self.assertEqual(errors, ["invalid_code"] * 4 + ["code_expired"])
        right = APIClient().post("/api/v1/auth/password/code", {"email": "user@example.com", "code": code}, format="json")
        self.assertEqual(right.json()["error"], "code_expired")

    def test_signup_needs_the_email_code(self):
        body = {"email": "new@example.com", "password": PASSWORD, "username": "new_one", "gender": "female", "birth_date": "1995-05-20"}
        signup = APIClient().post("/api/v1/auth/register", body, format="json")
        self.assertEqual(signup.status_code, 201)
        self.assertNotIn("access_token", signup.json())
        # Not confirmed: signing in sends no session (the code was just sent, not again within a minute).
        login = APIClient().post("/api/v1/auth/login", {"email": "new@example.com", "password": PASSWORD}, format="json")
        self.assertEqual((login.status_code, login.json()["error"]), (403, "email_not_verified"))
        by_username = APIClient().post("/api/v1/auth/login", {"username": "NEW_ONE", "password": PASSWORD}, format="json")
        self.assertEqual(by_username.status_code, 403)
        self.assertEqual(by_username.json()["email"], "new@example.com")
        self.assertEqual(EmailOutbox.objects.filter(template="verify_email").count(), 1)
        code = EmailOutbox.objects.get(template="verify_email").payload["code"]
        wrong = APIClient().post("/api/v1/auth/email/code", {"email": "new@example.com", "code": "000000" if code != "000000" else "111111"}, format="json")
        self.assertEqual(wrong.json()["error"], "invalid_code")
        ok = APIClient().post("/api/v1/auth/email/code", {"email": "new@example.com", "code": code}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.assertIn("access_token", ok.json())
        login = APIClient().post("/api/v1/auth/login", {"email": "new@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(login.status_code, 200)
        by_username = APIClient().post("/api/v1/auth/login", {"username": "NEW_ONE", "password": PASSWORD}, format="json")
        self.assertEqual(by_username.status_code, 200)
        self.assertIn("access_token", by_username.json())
        # Resending never reveals whether an address exists.
        self.assertEqual(APIClient().post("/api/v1/auth/email/code/resend", {"email": "ghost@example.com"}, format="json").status_code, 204)

    def test_unknown_email_reset_request_looks_identical(self):
        response = APIClient().post("/api/v1/auth/password/forgot", {"email": "ghost@example.com"}, format="json")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(EmailOutbox.objects.exists())


class ProfileAndSettingsTests(ApiTestCase):
    def test_stale_version_is_rejected_with_the_current_row(self):
        client = self.register()
        settings = client.get("/api/v1/me/settings").json()
        ok = client.patch("/api/v1/me/settings", {"theme": "dark", "version": settings["version"]}, format="json")
        self.assertEqual(ok.status_code, 200)
        stale = client.patch("/api/v1/me/settings", {"theme": "light", "version": settings["version"]}, format="json")
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json()["current"]["theme"], "dark")

    def test_primary_calendar_must_be_enabled_and_timezone_valid(self):
        client = self.register()
        v = client.get("/api/v1/me/settings").json()["version"]
        bad = client.patch("/api/v1/me/settings", {"calendars_enabled": ["gregorian"], "version": v}, format="json")
        self.assertEqual(bad.status_code, 400)
        bad_tz = client.patch("/api/v1/me/settings", {"timezone": "Mars/Base", "version": v}, format="json")
        self.assertEqual(bad_tz.status_code, 400)

    def test_palette_and_preferences_merge_and_validate(self):
        client = self.register()
        first = client.get("/api/v1/me/settings").json()
        self.assertEqual(first["palette"], "sustainable-tangerine")
        self.assertTrue(first["preferences"]["planning_day_summary"])  # defaults are filled in
        ok = client.patch("/api/v1/me/settings", {"palette": "midnight-luxe", "theme": "dark", "preferences": {"occasions_hijri": False}, "version": first["version"]}, format="json")
        self.assertEqual(ok.status_code, 200)
        ok2 = client.patch("/api/v1/me/settings", {"theme": "system", "preferences": {"planning_day_summary": False}, "version": ok.json()["version"]}, format="json")
        prefs = ok2.json()["preferences"]
        self.assertFalse(prefs["occasions_hijri"])  # the earlier switch is kept
        self.assertFalse(prefs["planning_day_summary"])
        self.assertEqual(ok2.json()["palette"], "midnight-luxe")
        self.assertEqual(client.get("/api/v1/me/settings").json()["theme"], "system")
        v = ok2.json()["version"]
        self.assertEqual(client.patch("/api/v1/me/settings", {"preferences": {"nope": True}, "version": v}, format="json").status_code, 400)
        self.assertEqual(client.patch("/api/v1/me/settings", {"preferences": {"occasions_hijri": "no"}, "version": v}, format="json").status_code, 400)
        self.assertEqual(client.patch("/api/v1/me/settings", {"palette": "neon", "version": v}, format="json").status_code, 400)
        # The prayer city is the one text value; switches stay true/false.
        city = client.patch("/api/v1/me/settings", {"preferences": {"prayer_city": "mashhad"}, "version": v}, format="json")
        self.assertEqual(city.status_code, 200)
        self.assertEqual(city.json()["preferences"]["prayer_city"], "mashhad")
        v = city.json()["version"]
        self.assertEqual(client.patch("/api/v1/me/settings", {"preferences": {"prayer_city": True}, "version": v}, format="json").status_code, 400)
        self.assertEqual(client.patch("/api/v1/me/settings", {"preferences": {"prayer_city": "<b>x</b>"}, "version": v}, format="json").status_code, 400)
        self.assertEqual(client.patch("/api/v1/me/settings", {"preferences": {"prayer_notify": "yes"}, "version": v}, format="json").status_code, 400)

    def test_period_desktop_only_appears_for_eligible_profiles(self):
        client = self.register(gender="female")
        enabled = client.patch("/api/v1/me/modules/period", {"enabled": True}, format="json")
        self.assertEqual(enabled.status_code, 200)
        self.assertIn("period", [m["key"] for m in client.get("/api/v1/me/modules").json()])
        other = self.register("m@example.com", "Ali", gender="male")
        self.assertEqual(other.patch("/api/v1/me/modules/period", {"enabled": True}, format="json").status_code, 404)


class AccountDeletionTests(ApiTestCase):
    def test_deletion_signs_out_and_purges_immediately(self):
        client = self.register()
        owner = client.tokens['user_id']
        task_id = "0192f3a0-0c00-7000-8000-000000000101"
        client.put(f"/api/v1/planning/tasks/{task_id}", {"title": "t", "start_date": "2026-10-15"}, format="json")
        # Contributions in another user's group have no FK to the deleting account.
        group = Group.objects.create(name="Shared", owner_user_id="0192f3a0-0c00-7000-8000-000000000102", invite_token="purge-shared")
        GroupItem.objects.create(group=group, item_id="owned-item", kind="task", created_by=owner)
        GroupItem.objects.create(group=group, item_id="other-item", kind="task", created_by=group.owner_user_id)
        GroupMessage.objects.create(group=group, sender_id=owner, client_id="message", text="private")
        EmailOutbox.objects.create(user_id=owner, to_email=User.objects.get(pk=owner).email, template="verify_email", lang="en")
        result = client.post("/api/v1/auth/account/deletion")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), {"deleted": True, "deletion_pending": False})
        self.assertEqual(client.get("/api/v1/me").status_code, 401)
        self.assertFalse(User.objects.filter(pk=owner).exists())
        self.assertFalse(Task.objects.filter(user_id=owner).exists())
        self.assertFalse(AuthEvent.objects.exists())
        self.assertFalse(EmailOutbox.objects.exists())
        self.assertFalse(UserPurgeTask.objects.filter(user_id=owner).exists())
        self.assertFalse(GroupMessage.objects.filter(sender_id=owner).exists())
        self.assertEqual(list(GroupItem.objects.values_list("item_id",flat=True)),["other-item"])
        self.assertEqual(purge_due_accounts(), 0)
        self.assertFalse(EmailOutbox.objects.filter(template='account_deletion_scheduled').exists())

    def test_failed_module_stays_blocked_and_retries_without_grace(self):
        from apps.core.services.purge import purge_module_data
        def partial_failure(owner, module):
            if module == 'planning':
                raise RuntimeError('test module unavailable')
            return purge_module_data(owner, module)
        client = self.register()
        owner = client.tokens['user_id']
        with mock.patch('apps.core.services.purge.purge_module_data', side_effect=partial_failure):
            result = client.post("/api/v1/auth/account/deletion")
        self.assertEqual(result.status_code, 202)
        self.assertEqual(result.json(), {"deleted": False, "deletion_pending": True})
        self.assertFalse(User.objects.get(pk=owner).is_active)
        self.assertEqual(client.get('/api/v1/me').status_code, 401)
        login = APIClient().post("/api/v1/auth/login", {"email": "user@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(login.status_code, 403)
        self.assertEqual(User.objects.get(pk=owner).status, 'pending_deletion')
        self.assertEqual(purge_due_accounts(), 1)
        self.assertFalse(User.objects.filter(pk=owner).exists())

    def test_core_cleanup_failure_does_not_restore_account(self):
        client = self.register()
        with mock.patch('apps.core.services.purge.purge_user', side_effect=RuntimeError('test file unavailable')):
            result = client.post('/api/v1/auth/account/deletion')
        self.assertEqual(result.status_code, 202)
        self.assertTrue(result.json()['deletion_pending'])
        self.assertEqual(User.objects.get().status, 'pending_deletion')
        self.assertEqual(purge_due_accounts(), 1)

    def test_google_cannot_reactivate_pending_account(self):
        from django.test import RequestFactory
        from apps.core.models import OAuthAccount
        from apps.core.services.accounts import google_sign_in
        from apps.common.exceptions import ApiError
        client = self.register()
        user = User.objects.get()
        OAuthAccount.objects.create(user=user, provider='google', provider_user_id='delete-test', provider_email=user.email)
        with mock.patch('apps.core.services.purge.purge_user', return_value=False):
            client.post('/api/v1/auth/account/deletion')
        with self.assertRaises(ApiError):
            google_sign_in(RequestFactory().get('/'), {'sub':'delete-test'})
        self.assertEqual(User.objects.get().status, 'pending_deletion')


class AdminDeviceTests(ApiTestCase):
    def test_users_by_device(self):
        from apps.core.admin import DeviceFilter, UserAdmin, device_of
        from django.contrib.admin.sites import site

        app_ua = "Mozilla/5.0 (Linux; Android 14; wv) Chrome/120 Mobile ToojibeeAndroid/1.2.0"
        for email, ua in [("app@example.com", app_ua), ("phone@example.com", "Mozilla/5.0 (iPhone) Mobile Safari"),
                          ("pc@example.com", "Mozilla/5.0 (Windows NT 10.0) Chrome/120")]:
            self.register(email)
            AuthSession.objects.filter(user__email=email).update(user_agent=ua)
        self.assertEqual(device_of(AuthSession.objects.filter(user__email="app@example.com").first()), "Android app 1.2.0")
        admin_obj = UserAdmin(User, site)
        for value, email in [("app", "app@example.com"), ("phone", "phone@example.com"), ("desktop", "pc@example.com")]:
            f = DeviceFilter(None, {"device": [value]}, User, admin_obj)  # Django 5: lists, like request.GET.lists()
            self.assertEqual(list(f.queryset(None, User.objects.all()).values_list("email", flat=True)), [email], value)


@override_settings(GOOGLE_WEB_CLIENT_ID="web-client", GOOGLE_WEB_CLIENT_SECRET="secret",
                   GOOGLE_REDIRECT_URI="https://api.example/api/v1/auth/google/callback",
                   CORS_ALLOWED_ORIGINS=["http://localhost:8080"])
class GoogleRedirectFlowTests(ApiTestCase):
    def test_existing_email_link(self):
        from django.test import RequestFactory
        from apps.common.exceptions import ApiError
        from apps.core.services.accounts import google_sign_in
        request = RequestFactory().get("/")
        for email, extra in [("owner@gmail.com", {}), ("work@example.org", {"hd": "example.org"})]:
            user = User.objects.create_user(email, PASSWORD, email_verified_at=timezone.now())
            claims = {"sub": email, "email": email.upper(), "email_verified": True, **extra}
            with self.assertRaises(ApiError):
                google_sign_in(request, {**claims, "email_verified": False})
            if extra:
                with self.assertRaises(ApiError):
                    google_sign_in(request, {**claims, "hd": ""})
            self.assertEqual(google_sign_in(request, claims).pk, user.pk)
            self.assertEqual(google_sign_in(request, claims).pk, user.pk)
            with self.assertRaises(ApiError):
                google_sign_in(request, {**claims, "sub": "different"})
            user.refresh_from_db()
            self.assertTrue(user.check_password(PASSWORD))
        self.assertEqual(User.objects.count(), 2)

    def test_start_callback_exchange(self):
        client = APIClient()
        verifier = "a" * 64
        challenge = hashlib.sha256(verifier.encode()).hexdigest()
        start = client.get("/api/v1/auth/google/start", {"next": "http://localhost:8080/demo/", "challenge": challenge})
        self.assertEqual(start.status_code, 302)
        query = parse_qs(urlparse(start["Location"]).query)
        self.assertEqual(query["client_id"], ["web-client"])

        claims = {"sub": "g-123", "email": "g@example.com", "email_verified": True, "given_name": "Gol", "nonce": "x"}
        with mock.patch("apps.core.google_oauth.claims_from_code", return_value=claims):
            back = client.get("/api/v1/auth/google/callback", {"code": "c", "state": query["state"][0]})
        self.assertEqual(back.status_code, 302)
        location = back["Location"]
        self.assertTrue(location.startswith("http://localhost:8080/demo/#login_code="))
        self.assertNotIn("access_token", location)  # tokens never travel in the URL

        code = location.split("login_code=")[1]
        tokens = APIClient().post("/api/v1/auth/google/exchange", {"code": code, "verifier": verifier}, format="json")
        self.assertEqual(tokens.status_code, 200)
        self.assertIn("refresh_token", tokens.json())
        again = APIClient().post("/api/v1/auth/google/exchange", {"code": code, "verifier": verifier}, format="json")
        self.assertEqual(again.status_code, 401)  # one-time code
        self.assertTrue(User.objects.filter(email="g@example.com", email_verified_at__isnull=False).exists())

    def test_rejects_foreign_redirect_and_tampered_state(self):
        evil = APIClient().get("/api/v1/auth/google/start", {"next": "https://evil.example/"})
        self.assertEqual(evil.status_code, 400)
        tampered = APIClient().get("/api/v1/auth/google/callback", {"code": "c", "state": "forged"})
        self.assertEqual(tampered.status_code, 400)


class FileTests(ApiTestCase):
    def test_upload_reencodes_and_only_the_owner_can_read(self):
        import io

        from PIL import Image

        buf = io.BytesIO()
        Image.new("RGB", (64, 48), "orange").save(buf, format="PNG")
        buf.seek(0)
        buf.name = "photo.png"
        owner = self.register()
        uploaded = owner.post("/api/v1/files", {"file": buf, "module": "planning"}, format="multipart")
        self.assertEqual(uploaded.status_code, 201, uploaded.content)
        file_id = uploaded.json()["id"]

        got = owner.get(f"/api/v1/files/{file_id}")
        self.assertEqual(got.status_code, 200)
        self.assertEqual(got["Content-Type"], "image/webp")
        self.assertIn("no-store", got["Cache-Control"])
        self.assertEqual(APIClient().get(f"/api/v1/files/{file_id}").status_code, 401)
        other = self.register("other@example.com", "Ali")
        self.assertEqual(other.get(f"/api/v1/files/{file_id}").status_code, 404)

    def test_non_images_are_rejected(self):
        import io

        fake = io.BytesIO(b"<script>alert(1)</script>")
        fake.name = "x.png"
        client = self.register()
        self.assertEqual(client.post("/api/v1/files", {"file": fake}, format="multipart").status_code, 400)


class SupportMessageTests(ApiTestCase):
    def test_send_list_and_answer(self):
        from django.utils import timezone as tz
        from .models import SupportMessage
        client = self.register()
        bad = client.post("/api/v1/support/messages", {"kind": "nope", "body": "hi"}, format="json")
        self.assertEqual(bad.status_code, 400)
        sent = client.post("/api/v1/support/messages", {"kind": "bug", "body": "The calendar jumps a day.", "lang": "fa"}, format="json")
        self.assertEqual(sent.status_code, 201)
        self.assertEqual(client.get("/api/v1/support/unread").json()["count"], 0)
        SupportMessage.objects.filter(id=sent.json()["id"]).update(reply="Fixed, thanks!", replied_at=tz.now(), status="answered")
        self.assertEqual(client.get("/api/v1/support/unread").json()["count"], 1)
        mine = client.get("/api/v1/support/messages").json()
        self.assertEqual((mine[0]["kind"], mine[0]["reply"]), ("bug", "Fixed, thanks!"))
        self.assertEqual(client.get("/api/v1/support/unread").json()["count"], 0)  # seen now
