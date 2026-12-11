from apps.common.testing import ApiTestCase
from apps.planning.tests import new_id


class SubhabitTests(ApiTestCase):
    def setUp(self):
        self.client = self.register()
        self.url = '/api/v1/planning/habits/' + new_id()

    def test_ten_steps_with_daily_ticks_round_trip(self):
        steps = [{'id': str(i), 'title': 'Step', 'completedDates': ['2026-12-11']} for i in range(10)]
        response = self.client.put(self.url, {'title': 'Habit', 'start_date': '2026-12-01', 'subhabits': steps}, format='json')
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()['subhabits'], steps)

    def test_limit_duplicate_and_invalid_date_are_rejected(self):
        row = {'id': 'a', 'title': 'Step', 'completedDates': []}
        for steps in ([row]*11, [row,row], [{**row, 'completedDates': ['2026-02-31']}], [{**row, 'title': ''}]):
            response = self.client.put(self.url, {'title': 'Habit', 'start_date': '2026-12-01', 'subhabits': steps}, format='json')
            self.assertEqual(response.status_code, 400, response.content)
