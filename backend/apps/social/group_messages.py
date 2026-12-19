"""Private message history shared by current group members."""
import re

from django.db import transaction
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import ApiError

from .groups import DB, _mine
from .models import GroupMessage
from .views import _people


def _payload(message, viewer, people):
    person = people.get(str(message.sender_id), {})
    return {
        "id": str(message.id),
        "name": person.get("name", ""),
        "mine": message.sender_id == viewer,
        "text": message.text,
        "createdAt": message.created_at.isoformat(),
    }


class Feed(APIView):
    throttle_scope = "groups"

    def get(self, request, group_id):
        me = request.user.id
        group, _ = _mine(me, group_id)
        rows = list(GroupMessage.objects.filter(group=group).order_by("-id")[:100])
        people = _people({row.sender_id for row in rows})
        return Response([_payload(row, me, people) for row in reversed(rows)])

    def post(self, request, group_id):
        me = request.user.id
        client_id = request.data.get("clientId")
        text = request.data.get("text")
        if not isinstance(client_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", client_id):
            raise ApiError("validation_error")
        if not isinstance(text, str) or not text.strip() or len(text.strip()) > 1000:
            raise ApiError("validation_error")
        text = text.strip()
        with transaction.atomic(using=DB):
            group, _ = _mine(me, group_id, lock=True)
            row, created = GroupMessage.objects.get_or_create(
                group=group, sender_id=me, client_id=client_id, defaults={"text": text},
            )
            if row.text != text:
                raise ApiError("idempotency_conflict", 409)
        return Response(_payload(row, me, _people({me})), status=201 if created else 200)
