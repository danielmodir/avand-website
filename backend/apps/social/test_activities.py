from apps.common.testing import ApiTestCase
from apps.notifications.models import NoticeRecipient


class FriendActivityTests(ApiTestCase):
    def test_bilateral_thread(self):
        a, b, outsider = [self.register(f"{name}@example.com") for name in ("a", "b", "c")]
        aid, bid = a.tokens["user_id"], b.tokens["user_id"]
        url = "/api/v1/social/friend-activities/"
        data = dict(friendId=bid, kind="message", title="Hello", date="", clientId="first")
        self.assertEqual(a.post(url, data, format="json").status_code, 404)
        a.post(f"/api/v1/social/connections/{bid}/request")
        b.post(f"/api/v1/social/connections/{aid}/respond", {"accept": True}, format="json")
        first = a.post(url, data, format="json")
        self.assertEqual(first.status_code, 201, first.content)
        self.assertEqual(a.post(url, data, format="json").json()["id"], first.json()["id"])
        self.assertEqual(a.post(url, dict(data, title="Changed"), format="json").status_code, 409)
        self.assertEqual(NoticeRecipient.objects.filter(user_id=bid).count(), 1)
        incoming = b.get(url).json()[0]
        self.assertFalse(incoming["outgoing"])
        self.assertEqual(incoming["friendId"], aid)
        debt = dict(data, clientId="debt", kind="debt")
        self.assertEqual(a.post(url, debt, format="json").status_code, 400)
        item = a.post(url, dict(data, kind="task", clientId="task"), format="json").json()
        detail = url + item["id"] + "/"
        self.assertEqual(outsider.get(url).json(), [])
        self.assertEqual(outsider.patch(detail, {"done": True}, format="json").status_code, 404)
        self.assertTrue(b.patch(detail, {"done": True}, format="json").json()["done"])
        self.assertTrue(a.get(url).json()[0]["done"])
        a.delete(f"/api/v1/social/connections/{bid}")
        self.assertEqual(b.get(url).json(), [])
        self.assertEqual(b.patch(detail, {"done": False}, format="json").status_code, 404)
