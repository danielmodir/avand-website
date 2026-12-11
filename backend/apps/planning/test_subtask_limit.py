from apps.planning.tests import new_id
from apps.common.testing import ApiTestCase


class SubtaskLimitTests(ApiTestCase):
    def setUp(self):
        self.client = self.register()

    def put(self, kind, item_id, body):
        return self.client.put(f"/api/v1/planning/{kind}/{item_id}", body, format="json")

    def test_ten_children_can_be_saved_edited_and_replaced(self):
        parent = new_id()
        self.put("tasks", parent, {"title": "Parent", "start_date": "2026-12-11"})
        ids = [new_id() for _ in range(10)]
        for child in ids:
            response = self.put("tasks", child, {"title": "Step", "start_date": "2026-12-11", "parent_id": parent})
            self.assertEqual(response.status_code, 201, response.content)
        changed = self.put("tasks", ids[-1], {"title": "Changed", "version": 1})
        self.assertEqual(changed.status_code, 200, changed.content)
        excess = self.put("tasks", new_id(), {"title": "Eleven", "start_date": "2026-12-11", "parent_id": parent})
        self.assertEqual(excess.json()["error"], "task.subtask_limit")
        self.assertEqual(self.client.delete(f"/api/v1/planning/tasks/{ids[0]}").status_code, 204)
        replacement = self.put("tasks", new_id(), {"title": "Replacement", "start_date": "2026-12-11", "parent_id": parent})
        self.assertEqual(replacement.status_code, 201, replacement.content)
