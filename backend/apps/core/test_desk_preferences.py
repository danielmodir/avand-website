from django.test import SimpleTestCase
from apps.common.testing import ApiTestCase
from .models import UserSettings
from .serializers import SettingsSerializer

DEFAULTS = {'planning_show_completed': True, 'planning_sort_by_title': False,
            'habits_show_completed': True, 'habits_show_report': True,
            'finance_show_combined_savings': True, 'finance_sort_accounts_by_name': False,
            'finance_show_debt_capsule': True, 'finance_show_receivable_capsule': True,
            'finance_show_installment_capsule': True,
            'groups_sort_by_name': False, 'groups_show_member_count': True}


class DeskPreferenceTests(SimpleTestCase):
    def test_defaults_and_strict_boolean_validation(self):
        for key, default in DEFAULTS.items():
            self.assertEqual(UserSettings().effective_preferences[key], default)
            for value in (True, False):
                serializer = SettingsSerializer(UserSettings(), data={'preferences': {key: value}}, partial=True)
                self.assertTrue(serializer.is_valid(), serializer.errors)
                self.assertIs(serializer.validated_data['preferences'][key], value)
            for value in (None, 1, 0, 'true', [], {}):
                serializer = SettingsSerializer(UserSettings(), data={'preferences': {key: value}}, partial=True)
                self.assertFalse(serializer.is_valid(), (key,value))


class DeskPreferenceApiTests(ApiTestCase):
    def test_partial_update_persists_without_erasing_other_preferences(self):
        client = self.register()
        url = '/api/v1/me/settings'
        first = client.get(url).json()
        value = {key: not default for key, default in DEFAULTS.items()}
        saved = client.patch(url, {'preferences': value, 'version': first['version']}, format='json')
        self.assertEqual(saved.status_code, 200, saved.content)
        result = client.get(url).json()['preferences']
        for key, setting in value.items(): self.assertEqual(result[key], setting)
        self.assertEqual(result['occasion_countdown_limit'],5)
