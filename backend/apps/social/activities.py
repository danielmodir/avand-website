"""Private, bilateral activity threads."""
from django.db import DatabaseError, transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import ApiError
from apps.notifications.models import Notice
from apps.notifications.notices import send_notice
from .models import AcceptedDebt, Connection, FriendActivity
from .views import _people


class Creation(serializers.Serializer):
    friendId = serializers.UUIDField()
    clientId = serializers.RegexField(r"^[A-Za-z0-9_-]+$", max_length=80)
    kind = serializers.ChoiceField(choices=("message", "task", "habit", "event", "debt"))
    title = serializers.CharField(max_length=2000)
    date = serializers.DateField(required=False, allow_null=True)
    amount = serializers.IntegerField(min_value=0, max_value=9007199254740991, default=0)
    debtDirection = serializers.ChoiceField(choices=("sender", "recipient"), default="recipient")

    def validate(self, data):
        if (data["kind"] == "debt") != (data["amount"] > 0):
            raise serializers.ValidationError({"amount": "Only debts have a positive amount."})
        if data["kind"] == "debt" and len(data["title"]) > 160:
            raise serializers.ValidationError({"title": "Debt subjects are limited to 160 characters."})
        return data


def visible(user):
    return FriendActivity.objects.select_related("connection").filter(
        Q(connection__user_a=user) | Q(connection__user_b=user), connection__status="accepted")


def present(item, user, people=None):
    peer = str(item.connection.other(user))
    if people is None:
        people = _people([peer])
    return dict(friendName=people.get(peer, {}).get("name", ""), id=str(item.pk), friendId=str(item.connection.other(user)), outgoing=item.sender == user,
                clientId=item.client_id, kind=item.kind, title=item.title, date=item.date or "",
                amount=item.amount, debtDirection=item.debt_direction, debtStatus=item.debt_status if item.kind == "debt" else None, done=(timezone.localdate().isoformat() in item.completed_dates if item.kind == "habit" else item.done),
                completedDates=item.completed_dates, createdAt=item.created_at)


def notify(item):
    with transaction.atomic(using="notifications"):
        notice, created = Notice.objects.get_or_create(
            pk=item.pk, defaults=dict(title="پیام جدید از دوست", body="در بخش دوستان یک پیام جدید دارید.",
                                      audience=Notice.Audience.USER))
        if created:
            send_notice(notice, [item.connection.other(item.sender)])


class Feed(APIView):
    def get(self, request):
        user = request.user.pk
        items = list(visible(user).order_by("-created_at", "-pk"))
        people = _people({item.connection.other(user) for item in items})
        return Response([present(item, user, people) for item in items if str(item.connection.other(user)) in people])

    def post(self, request):
        payload = request.data.copy()
        if payload.get("date") == "":
            payload["date"] = None
        form = Creation(data=payload)
        form.is_valid(raise_exception=True)
        data, user = form.validated_data, request.user.pk
        a, b = Connection.pair(user, data["friendId"])
        with transaction.atomic(using="social"):
            connection = Connection.objects.select_for_update().filter(user_a=a, user_b=b, status="accepted").first()
            if not connection:
                raise ApiError("not_found", 404)
            fields = dict(kind=data["kind"], title=data["title"], date=data.get("date"), amount=data["amount"], debt_direction=data["debtDirection"])
            item, created = FriendActivity.objects.get_or_create(
                connection=connection, sender=user, client_id=data["clientId"], defaults=fields)
            if any(getattr(item, key) != value for key, value in fields.items()):
                raise ApiError("idempotency_conflict", 409)
        if item.kind == "message":
            notify(item)
        return Response(present(item, user), status=201 if created else 200)


class Changes(serializers.Serializer):
    done = serializers.BooleanField(required=False)
    decision = serializers.ChoiceField(choices=("accept", "reject"), required=False)
    date = serializers.DateField(required=False)


class Detail(APIView):
    def patch(self, request, pk):
        form = Changes(data=request.data)
        form.is_valid(raise_exception=True)
        user = request.user.pk
        with transaction.atomic(using="social"):
            item = visible(user).select_for_update().filter(pk=pk).first()
            if not item:
                raise ApiError("not_found", 404)
            if item.kind == "message":
                raise ApiError("invalid_activity", 400)
            if item.kind == "debt":
                if item.sender == user:
                    raise ApiError("forbidden", 403)
                if set(request.data) != {"decision"}:
                    raise ApiError("invalid_activity", 400)
                desired = {"accept": "accepted", "reject": "rejected"}[form.validated_data["decision"]]
                if item.debt_status not in ("pending", desired):
                    raise ApiError("decision_conflict", 409)
                if desired == "accepted":
                    people = _people([item.sender, user])
                    if str(item.sender) not in people or str(user) not in people:
                        raise ApiError("user_not_found", 404)
                    AcceptedDebt.objects.get_or_create(pk=item.pk, defaults=dict(
                        sender=item.sender, recipient=user,
                        direction=item.debt_direction,
                        sender_name=people[str(item.sender)]["name"][:100],
                        recipient_name=people[str(user)]["name"][:100],
                        subject=item.title[:160], amount=item.amount, due_date=item.date))
                item.debt_status = desired
                item.save(update_fields=["debt_status"])
            elif "done" not in form.validated_data or "decision" in form.validated_data:
                raise ApiError("invalid_activity", 400)
            elif item.kind == "habit":
                done = form.validated_data["done"]
                day = form.validated_data.get("date", timezone.localdate()).isoformat()
                days = set(item.completed_dates)
                if done:
                    days.add(day)
                else:
                    days.discard(day)
                item.completed_dates = sorted(days)
                item.save(update_fields=["completed_dates"])
            else:
                item.done = form.validated_data["done"]
                item.save(update_fields=["done"])
        if item.kind == "debt" and item.debt_status == "accepted":
            from apps.finance.peer_debts import materialize
            try:
                materialize(AcceptedDebt.objects.get(pk=item.pk))
            except DatabaseError:
                raise ApiError("debt_delivery_pending", 503)
        return Response(present(item, user))
