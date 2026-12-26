"""Group planning: a group has a name, an owner and members (friends the
owner ticked, or anyone who opened its link). Members share the group's
tasks, habits and events; each item is ticked by each member on their own
("each") or once for everybody ("shared"). The owner and the admins add
items; everyone ticks. Every member picks the group's
color for themselves. Only the owner deletes the group or edits its name
and members; the others can leave. Same paths and shapes as the PHP API."""
import hashlib
import json
import re
import secrets
import uuid

from django.db import transaction
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import ApiError

from .models import Connection, Group, GroupItem, GroupMark, GroupMember, GroupMessage, GroupSplit, GroupSplitShare

DB = "social"
GROUPS_MAX = 20
MEMBERS_MAX = 30
ITEMS_MAX = 500
ITEM_BYTES = 400_000
CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"  # no I, L, O, U
COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
ITEM_ID_RE = re.compile(r"^[A-Za-z0-9-]{8,64}$")
MARK_KEY_RE = re.compile(r"^(\d{4}-\d{2}-\d{2}|once)(:[A-Za-z0-9-]{8,64})?$")


def _color(value):
    if not isinstance(value, str) or not COLOR_RE.match(value):
        raise ApiError("validation_error", extra={"fields": {"color": ["invalid"]}})
    return value.upper()


def _name(value):
    name = (value or "").strip()[:60] if isinstance(value, str) else ""
    if not name:
        raise ApiError("validation_error", extra={"fields": {"name": ["required"]}})
    return name


def _token():
    while True:
        tok = "".join(secrets.choice(CODE_ALPHABET) for _ in range(20))
        if not Group.objects.filter(invite_token=tok).exists():
            return tok


def _are_friends(x, y):
    a, b = Connection.pair(x, y)
    return Connection.objects.filter(user_a=a, user_b=b, status=Connection.Status.ACCEPTED).exists()


def _friend_ids(me, ids):
    if not isinstance(ids, list):
        raise ApiError("validation_error", extra={"fields": {"members": ["invalid"]}})
    out = []
    for pid in dict.fromkeys(ids):
        try:
            pid = str(uuid.UUID(str(pid)))
        except ValueError:
            raise ApiError("validation_error", extra={"fields": {"members": ["invalid"]}})
        if not _are_friends(me, pid):
            raise ApiError("not_a_friend")
        out.append(pid)
    return out


def _groups_count(user_id):
    return GroupMember.objects.filter(user_id=user_id).count()


def _add_member(group, user_id, color):
    GroupMember.objects.get_or_create(group=group, user_id=user_id, defaults={"color": color})


def _mine(me, group_id, lock=False):
    members = GroupMember.objects.select_related("group")
    if lock:
        members = members.select_for_update()
    member = members.filter(group_id=group_id, user_id=me).first()
    if member is None:
        raise ApiError("not_found", 404)
    return member.group, member


def _role_ids(values):
    if not isinstance(values, list) or len(values) > MEMBERS_MAX or any(not isinstance(value, str) for value in values):
        raise ApiError("validation_error")
    return set(values)


def _set_roles(group, admins, editors):
    submitted = {role: ids for role, ids in (("admin", admins), ("editor", editors)) if ids is not None}
    if (admins or set()) & (editors or set()):
        raise ApiError("validation_error")
    for m in group.members.exclude(user_id=group.owner_user_id):
        role = next((role for role, ids in submitted.items() if str(m.user_id) in ids),
                    "member" if m.role in submitted else m.role)
        if m.role != role:
            m.role = role
            m.save(update_fields=["role"])


def _drop_member(group, user_id):
    """Their own ticks go with them; items they made stay."""
    GroupMark.objects.filter(item__group=group, user_id=user_id).delete()
    GroupMember.objects.filter(group=group, user_id=user_id).delete()


def payload(me):
    from .views import _people

    mine = list(GroupMember.objects.select_related("group").filter(user_id=me).order_by("joined_at"))
    groups = {m.group_id: m for m in mine}
    if not groups:
        return {"groups": [], "items": []}
    members = list(GroupMember.objects.filter(group_id__in=groups).order_by("joined_at"))
    items = list(GroupItem.objects.select_related("assignee").filter(group_id__in=groups).order_by("id"))
    marks = list(GroupMark.objects.filter(item__in=items))
    people = _people({m.user_id for m in members} | {k.user_id for k in marks})
    out = []
    for gid, m in groups.items():
        g = m.group
        out.append({
            "id": str(g.id), "name": g.name, "photo": g.photo, "color": m.color, "owner": str(g.owner_user_id) == str(me), "admin": m.role == "admin",
            "token": g.invite_token, "group_type": "supergroup" if g.supergroup else "ordinary",
            "role": "owner" if str(g.owner_user_id) == str(me) else m.role,
            "members": [{**people[str(x.user_id)], "status": "member", "owner": str(x.user_id) == str(g.owner_user_id),
                         "admin": x.role == "admin", "role": "owner" if x.user_id == g.owner_user_id else x.role,
                         "me": str(x.user_id) == str(me)}
                        for x in members if x.group_id == gid and str(x.user_id) in people],
        })
    by_item = {}
    for k in marks:
        p = people.get(str(k.user_id), {})
        by_item.setdefault(k.item_id, []).append({"key": k.key, "status": k.status, "user": str(k.user_id),
                                                  "name": p.get("name", ""), "me": str(k.user_id) == str(me)})
    return {"groups": out, "items": [
        {"id": i.item_id, "group": str(i.group_id), "kind": i.kind, "data": i.data, "done_mode": i.done_mode,
         "assignee": str(i.assignee.user_id) if i.assignee_id else None,
         "progress": i.progress if groups[i.group_id].group.supergroup and i.kind == "task" else None,
         "by": str(i.created_by) if i.created_by else None, "mine": str(i.created_by) == str(me), "marks": by_item.get(i.id, [])}
        for i in items
    ]}


class GroupListView(APIView):
    throttle_scope = "groups"

    def get(self, request):
        return Response(payload(request.user.id))

    def post(self, request):
        me = request.user.id
        name, color = _name(request.data.get("name")), _color(request.data.get("color"))
        group_type = request.data.get("group_type", "ordinary")
        if group_type not in ("ordinary", "supergroup"):
            raise ApiError("validation_error", extra={"fields": {"group_type": ["invalid"]}})
        client_id = request.data.get("clientId")
        if client_id is not None and (not isinstance(client_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", client_id)):
            raise ApiError("validation_error")
        members = sorted(_role_ids(request.data.get("members", [])))
        admins = _role_ids(request.data.get("admins", []))
        editors = _role_ids(request.data.get("editors", []))
        if admins & editors:
            raise ApiError("validation_error")
        identity = [name, color, group_type, members, sorted(admins)]
        if editors:
            identity.append(sorted(editors))
        fingerprint = hashlib.sha256(json.dumps(identity, separators=(",", ":")).encode()).hexdigest()
        with transaction.atomic(using=DB):
            previous = Group.objects.filter(owner_user_id=me, creation_client_id=client_id).first() if client_id else None
            if previous:
                if previous.creation_hash != fingerprint:
                    raise ApiError("idempotency_conflict", 409)
                return Response({**payload(me), "created": str(previous.id)}, status=200)
            friends = _friend_ids(me, members)
            if len(friends) + 1 > MEMBERS_MAX:
                raise ApiError("too_many", extra={"max": MEMBERS_MAX})
            if _groups_count(me) >= GROUPS_MAX:
                raise ApiError("too_many_groups", 429, extra={"max": GROUPS_MAX})
            fields = dict(name=name, supergroup=group_type == "supergroup", owner_user_id=me, invite_token=_token(), creation_hash=fingerprint)
            if client_id:
                group, created = Group.objects.get_or_create(owner_user_id=me, creation_client_id=client_id, defaults={k:v for k,v in fields.items() if k != "owner_user_id"})
                if not created:
                    if group.creation_hash != fingerprint:
                        raise ApiError("idempotency_conflict", 409)
                    return Response({**payload(me), "created": str(group.id)}, status=200)
            else:
                group = Group.objects.create(**fields)
            _add_member(group, me, color)
            for f in friends:
                if _groups_count(f) < GROUPS_MAX:
                    _add_member(group, f, color)
            _set_roles(group, admins, editors)
        return Response({**payload(me), "created": str(group.id)}, status=201)


class GroupDetailView(APIView):
    @transaction.atomic(using=DB)
    def patch(self, request, group_id):
        me = request.user.id
        group, member = _mine(me, group_id, lock=True)
        data = request.data
        if any(key in data for key in ("name", "members", "admins", "editors", "photo")) and str(group.owner_user_id) != str(me):
            raise ApiError("not_owner", 403)
        admins = _role_ids(data["admins"]) if "admins" in data else None
        editors = _role_ids(data["editors"]) if "editors" in data else None
        if "photo" in data:
            photo = data["photo"]
            if not isinstance(photo, str) or len(photo) > 180000 or (
                photo and not re.fullmatch(r"data:image/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}", photo)
            ):
                raise ApiError("validation_error", extra={"fields": {"photo": ["invalid"]}})
            group.photo = photo
            group.save(update_fields=["photo", "updated_at"])
        if "color" in data:
            member.color = _color(data["color"])
            member.save(update_fields=["color"])
        if "name" in data or "members" in data or admins is not None or editors is not None:
            if str(group.owner_user_id) != str(me):
                raise ApiError("not_owner", 403)
            if "name" in data:
                group.name = _name(data["name"])
                group.save(update_fields=["name", "updated_at"])
            if "members" in data:
                ids = data["members"]
                if not isinstance(ids, list):
                    raise ApiError("validation_error", extra={"fields": {"members": ["invalid"]}})
                current = {str(m.user_id) for m in group.members.all()}
                keep = [i for i in dict.fromkeys(ids) if isinstance(i, str) and i in current]
                add = _friend_ids(me, [i for i in ids if i not in current])
                if len(keep) + len(add) + 1 > MEMBERS_MAX:
                    raise ApiError("too_many", extra={"max": MEMBERS_MAX})
                with transaction.atomic(using=DB):
                    for uid in current - set(keep) - {str(me)}:
                        _drop_member(group, uid)
                    for f in add:
                        if _groups_count(f) < GROUPS_MAX:
                            _add_member(group, f, member.color)
            _set_roles(group, admins, editors)
        return Response(payload(me))

    def delete(self, request, group_id):
        me = request.user.id
        group, _ = _mine(me, group_id)
        if str(group.owner_user_id) != str(me):
            raise ApiError("not_owner", 403)
        group.delete()
        return Response(payload(me))


class GroupLeaveView(APIView):
    def post(self, request, group_id):
        me = request.user.id
        group, _ = _mine(me, group_id)
        if str(group.owner_user_id) == str(me):
            raise ApiError("owner_cannot_leave")
        _drop_member(group, me)
        return Response(payload(me))


class GroupInviteResetView(APIView):
    def post(self, request, group_id):
        me = request.user.id
        group, _ = _mine(me, group_id)
        if str(group.owner_user_id) != str(me):
            raise ApiError("not_owner", 403)
        group.invite_token = _token()
        group.save(update_fields=["invite_token", "updated_at"])
        return Response(payload(me))


class GroupJoinView(APIView):
    throttle_scope = "groups"

    def post(self, request):
        me = request.user.id
        tok = str(request.data.get("token") or "").strip().upper()
        group = Group.objects.filter(invite_token=tok).first() if re.match(r"^[0-9A-HJKMNP-TV-Z]{20}$", tok) else None
        if group is None:
            raise ApiError("group_not_found", 404)
        if not group.members.filter(user_id=me).exists():
            a, b = Connection.pair(me, group.owner_user_id)
            if Connection.objects.filter(user_a=a, user_b=b, status=Connection.Status.BLOCKED).exists():
                raise ApiError("group_not_found", 404)
            if group.members.count() >= MEMBERS_MAX:
                raise ApiError("group_full", extra={"max": MEMBERS_MAX})
            if _groups_count(me) >= GROUPS_MAX:
                raise ApiError("too_many_groups", 429, extra={"max": GROUPS_MAX})
            owner = group.members.filter(user_id=group.owner_user_id).first()
            _add_member(group, me, owner.color if owner else "#EB7D00")
        return Response({**payload(me), "joined": str(group.id), "name": group.name})


def _item(group, item_id):
    if not ITEM_ID_RE.match(item_id):
        raise ApiError("not_found", 404)
    return GroupItem.objects.filter(group=group, item_id=item_id).first()


def _workflow(group, kind):
    return group.supergroup and kind == GroupItem.Kind.TASK


def may_add(group, me, member):
    return str(group.owner_user_id) == str(me) or member.role in ("admin", "editor")


def _may_edit(group, item, me, member):
    return (str(group.owner_user_id) == str(me) or member.role == "admin"
            or (member.role == "editor" and str(item.created_by) == str(me)))


class GroupItemView(APIView):
    @transaction.atomic(using=DB)
    def put(self, request, group_id, item_id):
        me = request.user.id
        group, member = _mine(me, group_id, lock=True)
        row = _item(group, item_id)
        kind, data = request.data.get("kind"), request.data.get("data")
        if kind not in GroupItem.Kind.values:
            raise ApiError("validation_error", extra={"fields": {"kind": ["invalid"]}})
        if not isinstance(data, dict):
            raise ApiError("validation_error", extra={"fields": {"data": ["invalid"]}})
        if len(json.dumps(data, ensure_ascii=False).encode()) > ITEM_BYTES:
            raise ApiError("too_large", 413)
        from apps.planning.serializers import validate_item_decoration
        validate_item_decoration(data)
        mode = "shared" if request.data.get("done_mode") == "shared" else "each"
        workflow = _workflow(group, kind)
        if "progress" in request.data or ("assignee" in request.data and not workflow):
            raise ApiError("validation_error")
        if row and not _may_edit(group, row, me, member):
            raise ApiError("not_yours", 403)
        if not row and not may_add(group, me, member):
            raise ApiError("not_admin", 403)
        assignee = None
        set_assignee = workflow and ("assignee" in request.data or not row)
        if set_assignee:
            pid = request.data.get("assignee")
            assignee = next((m for m in group.members.select_for_update() if str(m.user_id) == pid), None)
            if not assignee:
                raise ApiError("invalid_assignee")
        if row:
            if row.kind != kind:
                raise ApiError("validation_error", extra={"fields": {"kind": ["invalid"]}})
            row.data, row.done_mode = data, mode
            fields = ["data", "done_mode", "updated_at"]
            if set_assignee:
                row.assignee = assignee
                fields.append("assignee")
            row.save(update_fields=fields)
        else:
            if GroupItem.objects.filter(item_id=item_id).exists():
                raise ApiError("id_taken", 409)
            if group.items.count() >= ITEMS_MAX:
                raise ApiError("too_many", extra={"max": ITEMS_MAX})
            GroupItem.objects.create(group=group, item_id=item_id, kind=kind, data=data, done_mode=mode, created_by=me, assignee=assignee)
        return Response({"ok": True})

    @transaction.atomic(using=DB)
    def delete(self, request, group_id, item_id):
        me = request.user.id
        group, member = _mine(me, group_id, lock=True)
        row = _item(group, item_id)
        if row:
            if not _may_edit(group, row, me, member):
                raise ApiError("not_yours", 403)
            row.delete()
        return Response({"ok": True})


class GroupProgressView(APIView):
    @transaction.atomic(using=DB)
    def put(self, request, group_id, item_id):
        group, member = _mine(request.user.id, group_id, lock=True)
        row = _item(group, item_id)
        if not row or not _workflow(group, row.kind):
            raise ApiError("not_found", 404)
        if row.assignee_id != member.pk:
            raise ApiError("not_assignee", 403)
        progress = request.data.get("progress")
        if progress not in GroupItem.Progress.values:
            raise ApiError("validation_error", extra={"fields": {"progress": ["invalid"]}})
        row.progress = progress
        row.save(update_fields=["progress", "updated_at"])
        return Response({"ok": True})


class GroupMarkView(APIView):
    def put(self, request, group_id, item_id):
        me = request.user.id
        group, _ = _mine(me, group_id)
        row = _item(group, item_id)
        if row is None:
            raise ApiError("not_found", 404)
        if _workflow(group, row.kind):
            raise ApiError("use_task_progress", 400)
        key, status = str(request.data.get("key") or ""), request.data.get("status")
        if not MARK_KEY_RE.match(key):
            raise ApiError("validation_error", extra={"fields": {"key": ["invalid"]}})
        if status not in (None, "done", "not_done"):
            raise ApiError("validation_error", extra={"fields": {"status": ["invalid"]}})
        with transaction.atomic(using=DB):
            marks = GroupMark.objects.filter(item=row, key=key)
            # One tick for everybody: whoever changes it changes it for all.
            (marks if row.done_mode == "shared" else marks.filter(user_id=me)).delete()
            if status:
                GroupMark.objects.create(item=row, user_id=me, key=key, status=status)
        return Response({"ok": True})


def purge_user(user_id):
    """Remove owned groups and contributions to other groups."""
    Group.objects.filter(owner_user_id=user_id).delete()
    GroupItem.objects.filter(created_by=user_id).delete()
    GroupMessage.objects.filter(sender_id=user_id).delete()
    GroupSplit.objects.filter(sender=user_id).delete()
    GroupSplitShare.objects.filter(recipient=user_id).delete()
    GroupMark.objects.filter(user_id=user_id).delete()
    GroupMember.objects.filter(user_id=user_id).delete()
