import uuid

from apps.common.testing import ApiTestCase
from apps.planning.models import Task


def new_id():
    return str(uuid.uuid4())


class PlanningTests(ApiTestCase):
    def setUp(self):
        self.client = self.register()

    def put(self, kind, item_id, body, client=None):
        return (client or self.client).put(f"/api/v1/planning/{kind}/{item_id}", body, format="json")

    def test_create_then_update_with_version(self):
        tid = new_id()
        created = self.put("tasks", tid, {"title": "Write report", "start_date": "2026-10-15", "end_date": "2026-10-18"})
        self.assertEqual(created.status_code, 201, created.content)
        self.assertEqual(created.json()["version"], 1)
        updated = self.put("tasks", tid, {"title": "Write the report", "version": 1})
        self.assertEqual(updated.json()["version"], 2)
        stale = self.put("tasks", tid, {"title": "lost update", "version": 1})
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json()["current"]["title"], "Write the report")

    def test_validation(self):
        bad_range = self.put("tasks", new_id(), {"title": "x", "start_date": "2026-10-15", "end_date": "2026-10-01"})
        self.assertEqual(bad_range.json()["error"], "end_before_start")
        no_days = self.put("tasks", new_id(), {"title": "x", "start_date": "2026-10-15", "rec_mode": "weekdays"})
        self.assertEqual(no_days.json()["error"], "weekdays_required")
        no_time = self.put("habits", new_id(), {"title": "Read", "start_date": "2026-10-15", "reminder_type": "at_time"})
        self.assertEqual(no_time.json()["error"], "reminder_time_required")

    def test_habit_counter_and_timer(self):
        hid = new_id()
        r = self.put("habits", hid, {"title": "Water", "start_date": "2026-10-15", "tracker": {"kind": "counter", "target": 8}})
        self.assertEqual(r.json()["tracker"], {"kind": "counter", "target": 8})
        bad = self.put("habits", new_id(), {"title": "x", "start_date": "2026-10-15", "tracker": {"kind": "timer", "mode": "down", "minutes": 0}})
        self.assertEqual(bad.json()["error"], "invalid_tracker")
        up = self.put("habits", new_id(), {"title": "Read", "start_date": "2026-10-15", "tracker": {"kind": "timer", "mode": "up", "minutes": 9}})
        self.assertEqual(up.json()["tracker"], {"kind": "timer", "mode": "up", "minutes": None})
        log = self.client.put(f"/api/v1/planning/habits/{hid}/logs/2026-10-16", {"status": "pending", "value": 3}, format="json")
        self.assertEqual((log.json()["status"], log.json()["value"]), ("pending", 3))
        log = self.client.put(f"/api/v1/planning/habits/{hid}/logs/2026-10-16", {"status": "done"}, format="json")
        self.assertEqual(log.json()["value"], 3)  # no value sent: kept
        self.assertEqual(self.client.put(f"/api/v1/planning/habits/{hid}/logs/2026-10-16", {"status": "done", "value": -1}, format="json").json()["error"], "invalid_value")
        logs = self.client.get("/api/v1/planning/sync").json()["habit_logs"]
        self.assertEqual([(l["log_date"], l["value"]) for l in logs], [("2026-10-16", 3)])

    def test_subtasks_are_one_level_and_do_not_repeat(self):
        parent, child = new_id(), new_id()
        self.put("tasks", parent, {"title": "Parent", "start_date": "2026-10-15"})
        self.assertEqual(self.put("tasks", child, {"title": "Child", "start_date": "2026-10-16", "end_date": "2026-10-18", "parent_id": parent}).status_code, 201)
        grandchild = self.put("tasks", new_id(), {"title": "Too deep", "start_date": "2026-10-15", "parent_id": child})
        self.assertEqual(grandchild.json()["error"], "task.subtask_depth")
        recurring = self.put("tasks", new_id(), {"title": "R", "start_date": "2026-10-15", "parent_id": parent, "rec_mode": "interval"})
        self.assertEqual(recurring.json()["error"], "task.subtask_recurring")

        self.assertEqual(self.client.delete(f"/api/v1/planning/tasks/{parent}").status_code, 204)
        self.assertIsNotNone(Task.objects.get(pk=child).deleted_at)  # deleted with its parent

    def test_users_cannot_touch_each_others_rows(self):
        cat, tid = new_id(), new_id()
        self.put("categories", cat, {"name": "Work"})
        self.put("tasks", tid, {"title": "Mine", "start_date": "2026-10-15"})
        other = self.register("other@example.com", "Ali")
        self.assertEqual(self.put("tasks", tid, {"title": "Stolen", "version": 1}, client=other).status_code, 404)
        foreign_cat = self.put("tasks", new_id(), {"title": "x", "start_date": "2026-10-15", "category_id": cat}, client=other)
        self.assertEqual(foreign_cat.json()["error"], "category_not_found")
        self.assertEqual(other.put(f"/api/v1/planning/tasks/{tid}/occurrences/2026-10-15", {"status": "done"}, format="json").status_code, 404)

    def test_each_day_of_a_recurring_task_is_ticked_separately(self):
        tid = new_id()
        self.put("tasks", tid, {"title": "Daily", "start_date": "2026-10-15", "rec_mode": "interval", "rec_interval": 1})
        done = self.client.put(f"/api/v1/planning/tasks/{tid}/occurrences/2026-10-15", {"status": "done"}, format="json")
        self.assertEqual(done.json()["status"], "done")
        self.assertIsNotNone(done.json()["completed_at"])
        sync = self.client.get("/api/v1/planning/sync").json()
        self.assertEqual([o["occurrence_date"] for o in sync["task_occurrences"]], ["2026-10-15"])

    def test_carried_task_syncs_its_most_recent_resolution_date(self):
        tid = new_id()
        created = self.put("tasks", tid, {"title": "Unscheduled", "start_date": "2026-10-15", "carry_over": True})
        self.assertEqual(created.status_code, 201, created.content)
        for day, status in [("2026-10-16", "done"), ("2026-10-18", "not_done")]:
            marked = self.client.put(f"/api/v1/planning/tasks/{tid}/occurrences/{day}", {"status": status}, format="json")
            self.assertEqual(marked.json()["status"], status)
        payload = self.client.get("/api/v1/planning/sync").json()
        self.assertTrue(payload["tasks"][0]["carry_over"])
        resolutions = [(row["occurrence_date"], row["status"]) for row in payload["task_occurrences"] if row["status"] != "pending"]
        self.assertEqual(resolutions, [("2026-10-18", "not_done")])

    def test_incremental_sync_carries_changes_and_deletions(self):
        keep, gone = new_id(), new_id()
        self.put("tasks", keep, {"title": "Keep", "start_date": "2026-10-15"})
        self.put("tasks", gone, {"title": "Gone", "start_date": "2026-10-15"})
        first = self.client.get("/api/v1/planning/sync").json()
        self.assertEqual(len(first["tasks"]), 2)

        self.client.delete(f"/api/v1/planning/tasks/{gone}")
        later = self.client.get("/api/v1/planning/sync", {"since": first["server_time"]}).json()
        changes = {t["id"]: t["deleted_at"] is not None for t in later["tasks"]}
        self.assertTrue(changes[gone])  # the deletion always arrives
        self.assertFalse(changes.get(keep, False))  # keep may repeat (overlap) but never as deleted
        full = self.client.get("/api/v1/planning/sync").json()
        self.assertEqual([t["id"] for t in full["tasks"]], [keep])

    def test_events_with_time(self):
        # Over and over before it starts: from 2 days before, every 6 hours.
        cd = self.put("events", new_id(), {"title": "Exam", "start_date": "2026-10-20", "all_day": False, "start_time": "09:00",
                                           "reminder_type": "countdown", "reminder_lead_minutes": 2880, "reminder_every_minutes": 360})
        self.assertIn(cd.status_code, (200, 201), cd.content)
        self.assertEqual((cd.json()["reminder_lead_minutes"], cd.json()["reminder_every_minutes"]), (2880, 360))
        too_often = self.put("events", new_id(), {"title": "Exam", "start_date": "2026-10-20", "all_day": False, "start_time": "09:00",
                                                  "reminder_type": "countdown", "reminder_lead_minutes": 2880, "reminder_every_minutes": 5})
        self.assertEqual(too_often.json()["error"], "reminder_countdown_invalid")
        no_time = self.put("tasks", new_id(), {"title": "Pay rent", "start_date": "2026-10-20", "reminder_type": "countdown",
                                               "reminder_lead_minutes": 120, "reminder_every_minutes": 30})
        self.assertEqual(no_time.json()["error"], "start_time_required")
        ok = self.put("events", new_id(), {"title": "Class", "start_date": "2026-10-15", "all_day": False, "start_time": "19:30", "end_time": "21:00", "reminder_type": "before_start", "reminder_minutes_before": 15})
        self.assertEqual(ok.status_code, 201, ok.content)
        bad = self.put("events", new_id(), {"title": "Class", "start_date": "2026-10-15", "all_day": False, "start_time": "21:00", "end_time": "19:30"})
        self.assertEqual(bad.json()["error"], "end_before_start")

    def test_task_reminder_on_a_later_day(self):
        # Past midnight in the picker: the reminder is on the range's last day.
        ok = self.put("tasks", new_id(), {"title": "Pack", "start_date": "2026-10-20", "end_date": "2026-10-21",
                                          "reminder_type": "at_time", "reminder_time": "00:30", "reminder_date": "2026-10-21"})
        self.assertEqual(ok.status_code, 201, ok.content)
        self.assertEqual(ok.json()["reminder_date"], "2026-10-21")
        outside = self.put("tasks", new_id(), {"title": "Pack", "start_date": "2026-10-20",
                                               "reminder_type": "at_time", "reminder_time": "00:30", "reminder_date": "2026-10-21"})
        self.assertEqual(outside.json()["error"], "invalid_reminder_date")
