from apps.common.testing import ApiTestCase
from apps.planning.tests import new_id


class AlarmDeliveryTests(ApiTestCase):
    def setUp(self):
        self.client = self.register()

    def test_delivery_round_trips_for_each_personal_kind(self):
        for kind in ('tasks', 'habits', 'events'):
            url = f'/api/v1/planning/{kind}/{new_id()}'
            body = {'title': 'Alarm example', 'start_date': '2027-01-01',
                    'reminder_type': 'at_time', 'reminder_time': '09:00', 'reminder_delivery': 'alarm'}
            saved = self.client.put(url, body, format='json')
            self.assertEqual(saved.status_code, 201, saved.content)
            self.assertEqual(saved.json()['reminder_delivery'], 'alarm')
            changed = self.client.put(url, {'version': saved.json()['version'], 'reminder_delivery': 'notification'}, format='json')
            self.assertEqual(changed.status_code, 200, changed.content)
            self.assertEqual(changed.json()['reminder_delivery'], 'notification')

    def test_old_records_default_to_notification_and_invalid_modes_reject(self):
        url = f'/api/v1/planning/tasks/{new_id()}'
        saved = self.client.put(url, {'title': 'Old reminder', 'start_date': '2027-01-01'}, format='json')
        self.assertEqual(saved.status_code, 201, saved.content)
        self.assertEqual(saved.json()['reminder_delivery'], 'notification')
        invalid = self.client.put(url, {'version': saved.json()['version'], 'reminder_delivery': 'unknown'}, format='json')
        self.assertEqual(invalid.status_code, 400, invalid.content)
