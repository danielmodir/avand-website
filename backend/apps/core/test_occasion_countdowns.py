from django.test import SimpleTestCase

from .models import UserSettings
from .serializers import SettingsSerializer
from apps.common.testing import ApiTestCase


KEY = "jalali:1:1:%D9%86%D9%88%D8%B1%D9%88%D8%B2"


class OccasionCountdownSettingsTests(SimpleTestCase):
    def test_limit_is_an_integer_between_one_and_seven(self):
        for value in (1, 5, 7):
            serializer = SettingsSerializer(UserSettings(), data={
                "preferences": {"occasion_countdown_limit": value}}, partial=True)
            self.assertTrue(serializer.is_valid(), serializer.errors)
            self.assertEqual(serializer.validated_data["preferences"]["occasion_countdown_limit"], value)
        for value in (None, True, False, "5", 1.5, 0, -1, 8, [], {}):
            serializer = SettingsSerializer(UserSettings(), data={
                "preferences": {"occasion_countdown_limit": value}}, partial=True)
            self.assertFalse(serializer.is_valid(), value)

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
    def test_countdown_limit_defaults_and_roundtrips_without_losing_titles(self):
        client = self.register()
        url = "/api/v1/me/settings"
        first = client.get(url).json()
        self.assertEqual(first["preferences"]["occasion_countdown_limit"], 5)
        saved = client.patch(url, {"preferences": {"occasion_countdown_limit": 7,
                                    "occasion_countdowns": {KEY: "نوروز"}},
                                   "version": first["version"]}, format="json")
        self.assertEqual(saved.status_code, 200, saved.content)
        result = client.get(url).json()
        self.assertEqual(result["preferences"]["occasion_countdown_limit"], 7)
        invalid = client.patch(url, {"preferences": {"occasion_countdown_limit": True},
                                     "version": result["version"]}, format="json")
        self.assertEqual(invalid.status_code, 400, invalid.content)
        changed = client.patch(url, {"preferences": {"occasion_countdown_limit": 1},
                                     "version": result["version"]}, format="json")
        self.assertEqual(changed.status_code, 200, changed.content)
        self.assertEqual(changed.json()["preferences"]["occasion_countdowns"], {KEY: "نوروز"})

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

class OccasionCategorySettingsTests(SimpleTestCase):
    def test_categories_round_trip_as_independent_booleans(self):
        keys = ['occasions_iranian', 'occasions_international', 'occasions_ancient', 'occasions_religious']
        serializer = SettingsSerializer(UserSettings(), data={'preferences': {key: False for key in keys}}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertTrue(all(serializer.validated_data['preferences'][key] is False for key in keys))
        for key in keys:
            bad = SettingsSerializer(UserSettings(), data={'preferences': {key: 'false'}}, partial=True)
            self.assertFalse(bad.is_valid())
