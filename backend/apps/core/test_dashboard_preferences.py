from copy import deepcopy

from django.test import SimpleTestCase

from apps.common.testing import ApiTestCase
from .models import UserSettings
from .serializers import SettingsSerializer


def dashboard():
    return {"schemaVersion": 1, "onboardingCompleted": True,
            "widgets": [{"id": "tasks", "type": "W05", "settings": {"period": "weekly", "details": True}}],
            "layouts": {"shared": [{"id": "tasks", "x": 0, "y": 0, "w": 2, "h": 1}], "mobile": [], "tablet": [], "desktop": []},
            "updatedAt": "2026-12-10T10:00:00.000Z"}


class DashboardValidationTests(SimpleTestCase):
    def test_setup_answers_accept_only_supported_values(self):
        settings = {"setup_completed": True, "setup_referral": "friends",
                    "setup_age": "31", "setup_goals": "planning,habits", "guide2026_general": True}
        serializer = SettingsSerializer(UserSettings(), data={"preferences": settings}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(serializer.validated_data["preferences"], settings)
        for key, value in (("setup_age", "111"), ("setup_referral", "unknown"),
                           ("setup_goals", "planning,planning"), ("setup_goals", "external")):
            serializer = SettingsSerializer(UserSettings(), data={"preferences": {**settings, key: value}}, partial=True)
            self.assertFalse(serializer.is_valid())

    def test_classic_palettes_and_public_widgets_round_trip_display_preferences(self):
        value=dashboard()
        value["widgets"]=[{"id":"market","type":"W12","settings":{"collapsed":True}}, {"id":"weather","type":"W13","settings":{}}]
        value["layouts"]["shared"]=[{"id":"market","x":0,"y":0,"w":2,"h":1},{"id":"weather","x":2,"y":0,"w":1,"h":1}]
        for palette in ("classic-1","classic-2"):
            serializer=SettingsSerializer(UserSettings(),data={"palette":palette,"preferences":{"main_dashboard":value,"profile_as_desk":True,"widget_frames":False,"finance_in_rial":True}},partial=True)
            self.assertTrue(serializer.is_valid(),serializer.errors)
            self.assertTrue(serializer.validated_data["preferences"]["main_dashboard"]["widgets"][0]["settings"]["collapsed"])

    def test_geolocation_and_nonboolean_disclosure_cannot_enter_synced_widgets(self):
        for settings in ({"collapsed":"false"},{"latitude":35.7},{"longitude":51.4}):
            value=dashboard();value["widgets"][0]["settings"]=settings
            self.assertFalse(self.valid(value))

    def valid(self, value):
        serializer = SettingsSerializer(UserSettings(), data={"preferences": {"main_dashboard": value}}, partial=True)
        return serializer.is_valid()

    def test_complete_config_and_empty_dashboard(self):
        self.assertTrue(self.valid(dashboard()))
        empty = dashboard()
        empty.update(widgets=[], layouts={}, onboardingCompleted=False)
        self.assertTrue(self.valid(empty))

    def test_rejects_source_data_and_unbounded_or_malformed_payloads(self):
        values = [None, [], True, {}, {**dashboard(), "schemaVersion": True}, {**dashboard(), "schemaVersion": 2},
                  {**dashboard(), "updatedAt": "2026-02-31T12:00:00Z"}, {**dashboard(), "updatedAt": "yesterday"},
                  {**dashboard(), "period": {"lastStart": "2026-12-01"}}]
        for mutate in (
            lambda d: d["widgets"][0].update(settings={"balance": 500}),
            lambda d: d["widgets"][0].update(settings={"cycle": {"start": "2026-12-01"}}),
            lambda d: d["widgets"][0].update(settings={"hidden": "false"}),
            lambda d: d["widgets"][0].update(settings={"accountId": "x" * 65}),
            lambda d: d["widgets"][0].update(type=[]),
            lambda d: d["widgets"].append(deepcopy(d["widgets"][0])),
            lambda d: d["widgets"].append({"id": "other", "type": "W05", "settings": {}}),
            lambda d: d["widgets"].extend({"id": str(n), "type": "W01", "settings": {}} for n in range(12)),
            lambda d: d["layouts"].update(unknown=[]),
            lambda d: d["layouts"]["shared"][0].update(id="unknown"),
            lambda d: d["layouts"]["shared"][0].update(x=True),
            lambda d: d["layouts"]["shared"][0].update(y=1001),
            lambda d: (d["widgets"][0].update(type="W10"), d["layouts"]["shared"][0].update(w=1)),
            lambda d: d["layouts"].update(mobile=[{"id": "tasks", "x": 3, "y": 0, "w": 2, "h": 1}]),
        ):
            value = dashboard()
            mutate(value)
            values.append(value)
        for value in values:
            with self.subTest(value=value):
                self.assertFalse(self.valid(value))

    def test_every_registry_size_matches_server_rules(self):
        small = {"W01", "W02", "W03", "W04", "W05", "W06", "W07", "W08", "W09", "W11", "W12", "W13"}
        wide = {1: {"W01", "W02", "W03", "W04", "W05", "W07", "W09", "W10"},
                2: {"W05", "W07", "W08", "W12", "W13"}, 3: {"W05", "W07"}, 4: {"W04", "W05", "W07"}}
        for n in range(1, 14):
            for w, h in ((1, 1), (2, 1), *((w, h) for w in range(2, 5) for h in range(2, 5)), (4, 1)):
                value = dashboard()
                kind = f"W{n:02}"
                value["widgets"][0]["type"] = kind
                value["layouts"]["shared"][0].update(w=w, h=h)
                if w == 4:
                    self.assertEqual(self.valid(value), kind in wide[h])
                    value["layouts"]["shared"][0]["x"] = 1
                    self.assertFalse(self.valid(value))
                    continue
                if w == 3 or h > 2:
                    self.assertEqual(self.valid(value), kind in {"W05", "W07"} or (kind == "W08" and (w, h) == (3, 2)))
                else:
                    self.assertEqual(self.valid(value), (w != 1 or kind in small) and (h != 2 or kind != "W09") and (kind != "W13" or (w, h) != (2, 1)))

    def test_stars_preserve_legacy_titles_and_reject_private_records(self):
        key = "jalali:1:1:Nowruz"
        for value in ({}, {key: "Nowruz"}, {key: {"title": "Nowruz", "starredAt": "2026-12-10T10:00:00Z"}}):
            serializer = SettingsSerializer(UserSettings(), data={"preferences": {"occasion_stars": value}}, partial=True)
            self.assertTrue(serializer.is_valid(), serializer.errors)
        for value in ([], {"bad": "Title"}, {key: {"title": "x", "starredAt": "bad"}}, {key: {"title": "x", "starredAt": "2026-12-10T10:00:00Z", "amount": 2}}):
            serializer = SettingsSerializer(UserSettings(), data={"preferences": {"occasion_stars": value}}, partial=True)
            self.assertFalse(serializer.is_valid())


class DashboardApiTests(ApiTestCase):
    def test_owner_isolation_partial_patch_and_optimistic_version(self):
        first = self.register("dashboard-a@example.com")
        second = self.register("dashboard-b@example.com")
        url = "/api/v1/me/settings"
        version = first.get(url).json()["version"]
        saved = first.patch(url, {"version": version, "preferences": {"main_dashboard": dashboard(), "main_dashboard_desk_enabled": False, "main_desk": "dashboard"}}, format="json")
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(saved.json()["preferences"]["main_dashboard"], dashboard())
        self.assertEqual(second.get(url).json()["preferences"]["main_dashboard"]["widgets"], [])
        self.assertTrue(second.get(url).json()["preferences"]["main_dashboard_desk_enabled"])
        changed = first.patch(url, {"version": saved.json()["version"], "preferences": {"planning_show_completed": False}}, format="json")
        self.assertEqual(changed.status_code, 200, changed.content)
        self.assertEqual(changed.json()["preferences"]["main_dashboard"], dashboard())
        conflict = first.patch(url, {"version": version, "preferences": {"main_dashboard": dashboard()}}, format="json")
        self.assertEqual(conflict.status_code, 409)
        self.assertEqual(conflict.json()["current"]["preferences"]["main_dashboard"], dashboard())
