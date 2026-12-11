from django.test import SimpleTestCase
from .models import UserSettings
from .serializers import SettingsSerializer


class UiPreferenceTests(SimpleTestCase):
    def test_hints_haptics_and_period_calendar_modes_validate(self):
        for mode in ('off', 'desk', 'always'):
            serializer = SettingsSerializer(UserSettings(), data={'preferences': {'form_option_hints': False, 'haptics_enabled': False, 'period_calendar_mode': mode}}, partial=True)
            self.assertTrue(serializer.is_valid(), serializer.errors)
        for body in ({'form_option_hints': 'false'}, {'haptics_enabled': 0}, {'period_calendar_mode': 'unknown'}):
            serializer = SettingsSerializer(UserSettings(), data={'preferences': body}, partial=True)
            self.assertFalse(serializer.is_valid())
