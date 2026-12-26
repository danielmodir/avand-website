from apps.common.testing import ApiTestCase


class GroupTests(ApiTestCase):
    def setUp(self):
        self.sara = self.register("sara@example.com", "Sara")
        self.ali = self.register("ali@example.com", "Ali")
        self.neda = self.register("neda@example.com", "Neda")
        self.ids = {c: c.tokens["user_id"] for c in (self.sara, self.ali, self.neda)}
        self.sara.post(f"/api/v1/social/connections/{self.ids[self.ali]}/request")
        self.ali.post(f"/api/v1/social/connections/{self.ids[self.sara]}/respond", {"accept": True}, format="json")

    def create(self, members=None):
        r = self.sara.post("/api/v1/groups", {"name": "Family", "color": "#3e63dd", "members": members or [self.ids[self.ali]]}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        return r.json()["created"], r.json()

    def test_create_with_friends_and_own_colors(self):
        gid, body = self.create()
        group = body["groups"][0]
        self.assertTrue(group["owner"])
        self.assertEqual(group["color"], "#3E63DD")
        self.assertEqual(len(group["members"]), 2)
        self.ali.patch(f"/api/v1/groups/{gid}", {"color": "#E5484D"}, format="json")
        self.assertEqual(self.ali.get("/api/v1/groups").json()["groups"][0]["color"], "#E5484D")
        self.assertEqual(self.sara.get("/api/v1/groups").json()["groups"][0]["color"], "#3E63DD")  # only theirs changed

    def test_messages_are_member_only_and_retries_do_not_duplicate(self):
        gid, _ = self.create()
        url = f"/api/v1/groups/{gid}/messages"
        first = {"clientId": "message-1", "text": "سلام"}
        sent = self.sara.post(url, first, format="json")
        self.assertEqual(sent.status_code, 201, sent.content)
        retry = self.sara.post(url, first, format="json")
        self.assertEqual(retry.status_code, 200)
        self.assertEqual(retry.json()["id"], sent.json()["id"])
        self.assertEqual(self.sara.post(url, {**first, "text": "Different"}, format="json").status_code, 409)
        self.assertEqual(self.ali.post(url, {**first, "text": "Reply"}, format="json").status_code, 201)
        rows = self.ali.get(url).json()
        self.assertEqual([(row["text"], row["mine"]) for row in rows], [("سلام", False), ("Reply", True)])
        self.assertEqual(self.neda.get(url).status_code, 404)
        self.assertEqual(self.neda.post(url, first, format="json").status_code, 404)
        self.ali.post(f"/api/v1/groups/{gid}/leave")
        self.assertEqual(self.ali.get(url).status_code, 404)

    def test_photo_is_shared_and_editable_by_the_owner(self):
        gid, _ = self.create()
        url = f"/api/v1/groups/{gid}"
        photo = "data:image/webp;base64,AAAA"
        self.assertEqual(self.ali.patch(url, {"photo": photo}, format="json").status_code, 403)
        self.assertEqual(self.sara.patch(url, {"photo": "https://example.com/image.jpg"}, format="json").status_code, 400)
        self.assertEqual(self.sara.patch(url, {"photo": photo}, format="json").status_code, 200)
        self.assertEqual(self.ali.get("/api/v1/groups").json()["groups"][0]["photo"], photo)
        self.assertEqual(self.sara.patch(url, {"photo": ""}, format="json").json()["groups"][0]["photo"], "")

    def test_only_friends_can_be_added(self):
        r = self.sara.post("/api/v1/groups", {"name": "X", "color": "#3E63DD", "members": [self.ids[self.neda]]}, format="json")
        self.assertEqual(r.json()["error"], "not_a_friend")

    def test_link_joins_and_only_owner_deletes(self):
        gid, body = self.create()
        token = body["groups"][0]["token"]
        joined = self.neda.post("/api/v1/groups/join", {"token": token}, format="json").json()
        self.assertEqual(joined["joined"], gid)
        self.assertEqual(self.ali.delete(f"/api/v1/groups/{gid}").status_code, 403)
        self.assertEqual(self.ali.patch(f"/api/v1/groups/{gid}", {"name": "Mine"}, format="json").status_code, 403)
        self.assertEqual(self.sara.post(f"/api/v1/groups/{gid}/leave").status_code, 400)  # the owner deletes instead
        self.assertEqual(self.ali.post(f"/api/v1/groups/{gid}/leave").json()["groups"], [])
        self.sara.post(f"/api/v1/groups/{gid}/invite/reset")
        self.assertEqual(self.ali.post("/api/v1/groups/join", {"token": token}, format="json").status_code, 404)  # old link
        self.assertEqual(self.sara.delete(f"/api/v1/groups/{gid}").json()["groups"], [])
        self.assertEqual(self.neda.get("/api/v1/groups").json()["groups"], [])

    def test_items_are_shared_and_marks_follow_the_mode(self):
        gid, _ = self.create()
        url = f"/api/v1/groups/{gid}/items/0193e7a0-aaaa-7bbb-8ccc-000000000001"
        self.assertEqual(self.sara.put(url, {"kind": "task", "data": {"title": "Shop"}, "done_mode": "each"}, format="json").status_code, 200)
        self.assertEqual(self.ali.get("/api/v1/groups").json()["items"][0]["data"]["title"], "Shop")
        self.assertEqual(self.ali.put(url, {"kind": "task", "data": {"title": "Mine now"}}, format="json").status_code, 403)
        self.ali.put(url + "/marks", {"key": "once", "status": "done"}, format="json")
        marks = self.sara.get("/api/v1/groups").json()["items"][0]["marks"]
        self.assertEqual([(m["status"], m["me"]) for m in marks], [("done", False)])
        # Shared: clearing it clears it for everybody.
        self.sara.put(url, {"kind": "task", "data": {"title": "Shop"}, "done_mode": "shared"}, format="json")
        self.sara.put(url + "/marks", {"key": "once", "status": None}, format="json")
        self.assertEqual(self.ali.get("/api/v1/groups").json()["items"][0]["marks"], [])
        self.assertEqual(self.ali.delete(url).status_code, 403)
        self.sara.delete(url)
        self.assertEqual(self.ali.get("/api/v1/groups").json()["items"], [])

    def test_student_homework_each_and_project_shared_scenarios(self):
        gid, _ = self.create()
        homework_id = "0193e7a0-aaaa-7bbb-8ccc-000000009001"
        project_id = "0193e7a0-aaaa-7bbb-8ccc-000000009002"
        root = f"/api/v1/groups/{gid}/items/"
        reminder = {"type": "time", "time": "09:00", "delivery": "notification"}
        for item_id, mode, title in ((homework_id, "each", "Individual class homework"),
                                     (project_id, "shared", "One submission for the group")):
            saved = self.sara.put(root + item_id, {"kind": "task", "done_mode": mode,
                "data": {"title": title, "date": "2026-12-15", "notification": reminder}}, format="json")
            self.assertEqual(saved.status_code, 200, saved.content)
            changed = self.ali.put(root + item_id + "/marks", {"key": "once", "status": "done"}, format="json")
            self.assertEqual(changed.status_code, 200, changed.content)
            for client in (self.sara, self.ali):
                item = next(row for row in client.get("/api/v1/groups").json()["items"] if row["id"] == item_id)
                self.assertEqual(item["done_mode"], mode)
                self.assertEqual(item["data"]["notification"], reminder)
                completed = any(mark["status"] == "done" and (mode == "shared" or mark["me"])
                                for mark in item["marks"] if mark["key"] == "once")
                self.assertEqual(completed, mode == "shared" or client is self.ali)
        # A classmate's completion never completes the owner's individual homework.
        owner_items = self.sara.get("/api/v1/groups").json()["items"]
        homework = next(row for row in owner_items if row["id"] == homework_id)
        self.assertFalse(any(mark["me"] and mark["status"] == "done" for mark in homework["marks"]))

    def test_admins_add_items_members_only_tick(self):
        gid, body = self.create()
        url = f"/api/v1/groups/{gid}/items/0193e7a0-aaaa-7bbb-8ccc-000000000003"
        self.assertEqual(self.ali.put(url, {"kind": "task", "data": {"title": "X"}}, format="json").json()["error"], "not_admin")
        r = self.sara.patch(f"/api/v1/groups/{gid}", {"admins": [self.ids[self.ali]]}, format="json").json()
        self.assertEqual([m["admin"] for m in r["groups"][0]["members"] if not m["me"]], [True])
        self.assertEqual(self.ali.get("/api/v1/groups").json()["groups"][0]["admin"], True)
        self.assertEqual(self.ali.put(url, {"kind": "task", "data": {"title": "X"}}, format="json").status_code, 200)
        self.assertEqual(self.ali.patch(f"/api/v1/groups/{gid}", {"admins": []}, format="json").status_code, 403)  # owner's job
        self.assertEqual(self.ali.delete(f"/api/v1/groups/{gid}").status_code, 403)
        self.neda.post("/api/v1/groups/join", {"token": body["groups"][0]["token"]}, format="json")
        url2 = url[:-1] + "4"
        self.assertEqual(self.neda.put(url2, {"kind": "task", "data": {}}, format="json").status_code, 403)

    def test_editor_manages_own_items_and_reader_only_marks(self):
        gid, _ = self.create()
        group = f"/api/v1/groups/{gid}"
        root = group + "/items/"
        owner_item, editor_item = root + "from-owner", root + "from-editor"
        item = {"kind": "task", "data": {"title": "Shared item"}}
        self.assertEqual(self.sara.put(owner_item, item, format="json").status_code, 200)
        self.assertEqual(self.sara.patch(group, {"editors": [self.ids[self.ali]]}, format="json").status_code, 200)
        self.assertEqual(self.ali.get("/api/v1/groups").json()["groups"][0]["role"], "editor")
        self.assertEqual(self.ali.put(owner_item, item, format="json").status_code, 403)
        self.assertEqual(self.ali.delete(owner_item).status_code, 403)
        self.assertEqual(self.ali.put(editor_item, item, format="json").status_code, 200)
        self.assertEqual(self.ali.put(editor_item, {**item, "data": {"title": "Edited"}}, format="json").status_code, 200)
        self.assertEqual(self.ali.delete(editor_item).status_code, 200)
        self.assertEqual(self.sara.patch(group, {"editors": []}, format="json").status_code, 200)
        self.assertEqual(self.ali.put(editor_item, item, format="json").status_code, 403)
        self.assertEqual(self.ali.put(owner_item + "/marks", {"key": "once", "status": "done"}, format="json").status_code, 200)
        self.assertEqual(self.sara.patch(group, {"admins": [self.ids[self.ali]]}, format="json").status_code, 200)
        self.assertEqual(self.ali.put(owner_item, item, format="json").status_code, 200)
        self.assertEqual(self.ali.delete(owner_item).status_code, 200)

    def test_outsiders_see_nothing(self):
        gid, _ = self.create()
        self.assertEqual(self.neda.patch(f"/api/v1/groups/{gid}", {"color": "#E5484D"}, format="json").status_code, 404)
        url = f"/api/v1/groups/{gid}/items/0193e7a0-aaaa-7bbb-8ccc-000000000002"
        self.assertEqual(self.neda.put(url, {"kind": "task", "data": {}}, format="json").status_code, 404)

    def test_supergroup_task_assignment_and_progress_permissions(self):
        ids = self.ids
        group = self.sara.post("/api/v1/groups", {
            "name": "Project", "color": "#123456", "group_type": "supergroup",
            "members": [ids[self.ali]], "admins": [ids[self.ali]],
        }, format="json").json()["groups"][0]
        self.assertEqual(group["group_type"], "supergroup")
        gid = group["id"]
        url = f"/api/v1/groups/{gid}/items/design-1234"
        task = {"kind": "task", "data": {"title": "Draft"}}
        self.assertEqual(self.sara.put(url, task, format="json").status_code, 400)
        self.assertEqual(self.ali.put(url, {**task, "assignee": ids[self.neda]}, format="json").status_code, 400)
        self.assertEqual(self.neda.put(url + "/progress", {"progress": "done"}, format="json").status_code, 404)
        self.neda.post("/api/v1/groups/join", {"token": group["token"]}, format="json")
        self.assertEqual(self.ali.put(url, {**task, "assignee": ids[self.neda]}, format="json").status_code, 200)
        item = self.sara.get("/api/v1/groups").json()["items"][0]
        self.assertEqual((item["assignee"], item["progress"]), (ids[self.neda], "not_started"))
        self.assertEqual(self.neda.put(url, {**task, "assignee": ids[self.neda]}, format="json").status_code, 403)
        self.assertEqual(self.sara.put(url, {**task, "progress": "done"}, format="json").status_code, 400)
        for actor in (self.ali, self.sara):
            self.assertEqual(actor.put(url + "/progress", {"progress": "done"}, format="json").status_code, 403)
        self.assertEqual(self.neda.put(url + "/progress", {"progress": "other"}, format="json").status_code, 400)
        self.assertEqual(self.ali.put(url + "/marks", {"status": "done", "key": "once"}, format="json").status_code, 400)
        for progress in ("in_progress", "done", "not_started", "in_progress"):
            self.assertEqual(self.neda.put(url + "/progress", {"progress": progress}, format="json").status_code, 200)
            self.assertEqual(self.ali.get("/api/v1/groups").json()["items"][0]["progress"], progress)
        self.assertEqual(self.sara.put(url, {**task, "assignee": ids[self.ali]}, format="json").status_code, 200)
        self.assertEqual(self.neda.put(url + "/progress", {"progress": "done"}, format="json").status_code, 403)
        self.assertEqual(self.ali.put(url + "/progress", {"progress": "done"}, format="json").status_code, 200)
        self.sara.patch(f"/api/v1/groups/{gid}", {"admins": []}, format="json")
        self.assertEqual(self.ali.put(url, task, format="json").status_code, 403)
        self.assertEqual(self.ali.delete(url).status_code, 403)
        self.sara.patch(f"/api/v1/groups/{gid}", {"members": [ids[self.neda]]}, format="json")
        item = self.neda.get("/api/v1/groups").json()["items"][0]
        self.assertEqual((item["assignee"], item["progress"]), (None, "done"))
        self.assertEqual(self.ali.put(url + "/progress", {"progress": "done"}, format="json").status_code, 404)
        self.ali.post("/api/v1/groups/join", {"token": group["token"]}, format="json")
        self.assertEqual(self.ali.put(url + "/progress", {"progress": "done"}, format="json").status_code, 403)
        self.assertEqual(self.sara.put(url, {**task, "assignee": ids[self.neda]}, format="json").status_code, 200)

    def test_ordinary_group_has_no_assignment_workflow(self):
        gid, body = self.create()
        self.assertEqual(body["groups"][0]["group_type"], "ordinary")
        url = f"/api/v1/groups/{gid}/items/ordinary-1234"
        task = {"kind": "task", "data": {}}
        self.assertEqual(self.sara.put(url, {**task, "assignee": self.ids[self.ali]}, format="json").status_code, 400)
        self.assertEqual(self.sara.put(url, task, format="json").status_code, 200)
        self.assertEqual(self.ali.put(url + "/progress", {"progress": "done"}, format="json").status_code, 404)
        self.assertEqual(self.ali.put(url + "/marks", {"status": "done", "key": "once"}, format="json").status_code, 200)

    def test_creation_retry_is_owner_scoped_and_payload_bound(self):
        data = {"name": "Study", "color": "#3E63DD", "members": [self.ids[self.ali]], "clientId": "retry-group-1"}
        first = self.sara.post("/api/v1/groups", data, format="json")
        self.assertEqual(first.status_code, 201, first.content)
        retry = self.sara.post("/api/v1/groups", data, format="json")
        self.assertEqual(retry.status_code, 200, retry.content)
        self.assertEqual(first.json()["created"], retry.json()["created"])
        self.assertEqual(len(retry.json()["groups"]), 1)
        conflict = self.sara.post("/api/v1/groups", {**data, "name": "Different"}, format="json")
        self.assertEqual(conflict.status_code, 409)
        self.assertEqual(conflict.json()["error"], "idempotency_conflict")
        peer = self.ali.post("/api/v1/groups", {**data, "members": [self.ids[self.sara]]}, format="json")
        self.assertEqual(peer.status_code, 201, peer.content)
        self.assertNotEqual(first.json()["created"], peer.json()["created"])
        self.sara.patch("/api/v1/groups/"+first.json()["created"], {"name": "Renamed"}, format="json")
        replay = self.sara.post("/api/v1/groups", data, format="json")
        self.assertEqual(replay.status_code, 200)
        self.assertEqual(replay.json()["groups"][0]["name"], "Renamed")
