from uuid import uuid4

from apps.common.testing import ApiTestCase


class PersonalizationTests(ApiTestCase):
    def test_three_types_round_trip_and_keep_decoration_on_partial_edit(self):
        client = self.register("personalization@example.com")
        for kind in ("tasks", "habits", "events"):
            url = f"/api/v1/planning/{kind}/{uuid4()}"
            data = {"title":"Test", "start_date":"2026-12-15", "sticker":"cake"}
            if kind != "events":
                data["priority"] = 1
            else:
                data["color"] = "#EB7D00"
            saved = client.put(url, data, format="json")
            self.assertEqual(saved.status_code, 201, saved.content)
            self.assertEqual(saved.json()["sticker"], "cake")
            changed = client.put(url, {"version":saved.json()["version"], "title":"Edited"}, format="json")
            self.assertEqual(changed.status_code, 200, changed.content)
            self.assertEqual(changed.json()["sticker"], "cake")
            if kind != "events":
                self.assertEqual(changed.json()["priority"], 1)

    def test_invalid_priorities_and_external_stickers_are_rejected(self):
        client = self.register("personalization-validation@example.com")
        for kind in ("tasks", "habits"):
            for priority in (0, 5, -1):
                response = client.put(f"/api/v1/planning/{kind}/{uuid4()}", {"title":"Test","start_date":"2026-12-15","priority":priority}, format="json")
                self.assertEqual(response.status_code, 400)
        response = client.put(f"/api/v1/planning/events/{uuid4()}", {"title":"Test","start_date":"2026-12-15","sticker":"https://external.test/image.svg"}, format="json")
        self.assertEqual(response.status_code, 400)
