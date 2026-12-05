from django.test import SimpleTestCase

from .models import UserSettings
from .serializers import SettingsSerializer
from apps.common.testing import ApiTestCase


KEY = "jalali:1:1:%D9%86%D9%88%D8%B1%D9%88%D8%B2"


class OccasionCountdownSettingsTests(SimpleTestCase):
    def test_valid_countdowns_and_empty_map(self):
        for value in ({}, {KEY: "نوروز"}, {KEY: "x" * 300}):
            serializer = SettingsSerializer(UserSettings(), data={
                "preferences": {"occasion_countdowns": value}}, partial=True)
            self.assertTrue(serializer.is_valid(), serializer.errors)
            self.assertEqual(serializer.validated_data["preferences"]["occasion_countdowns"], value)

    def test_rejects_bad_maps_keys_and_titles(self):
        for value in (None, [], True, {"bad|key": "Title"}, {"jalali:13:1:x": "Title"},
                      {KEY: ""}, {KEY: "  "}, {KEY: None}, {KEY: True}, {KEY: "x" * 301},
                      {f"jalali:1:1:title{n}": "Title" for n in range(1001)}):
            serializer = SettingsSerializer(UserSettings(), data={
                "preferences": {"occasion_countdowns": value}}, partial=True)
            self.assertFalse(serializer.is_valid(), value)


class OccasionCountdownApiTests(ApiTestCase):
    def test_persist_clear_and_keep_other_preferences(self):
        client = self.register()
        url = "/api/v1/me/settings"
        first = client.get(url).json()
        self.assertEqual(first["preferences"]["occasion_countdowns"], {})
        saved = client.patch(url, {"preferences": {"occasion_countdowns": {KEY: "نوروز"}},
                                   "version": first["version"]}, format="json")
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(client.get(url).json()["preferences"]["occasion_countdowns"], {KEY: "نوروز"})
        invalid = client.patch(url, {"preferences": {"occasion_countdowns": {KEY: False}},
                                     "version": saved.json()["version"]}, format="json")
        self.assertEqual(invalid.status_code, 400, invalid.content)
        cleared = client.patch(url, {"preferences": {"occasion_countdowns": {}},
                                     "version": saved.json()["version"]}, format="json")
        self.assertEqual(cleared.status_code, 200, cleared.content)
        self.assertEqual(cleared.json()["preferences"]["occasion_countdowns"], {})
        self.assertTrue(cleared.json()["preferences"]["occasions_jalali"])
