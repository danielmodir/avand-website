"""Equal group bills with immediate bilateral obligations and legacy decisions."""
from django.db import DatabaseError, transaction
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.common.exceptions import ApiError
from .groups import _mine, may_add
from .models import AcceptedDebt, GroupMember, GroupSplit, GroupSplitShare
from .views import _people


class Creation(serializers.Serializer):
    clientId = serializers.RegexField(r"^[A-Za-z0-9_-]+$", max_length=80)
    title = serializers.CharField(max_length=160)
    amount = serializers.IntegerField(min_value=2, max_value=9000000000000000)
    members = serializers.ListField(child=serializers.UUIDField(), min_length=2, max_length=30)


def present(split, user):
    return dict(id=str(split.pk), groupId=str(split.group_id), clientId=split.client_id,
                senderId=str(split.sender), title=split.title, amount=split.amount,
                createdAt=split.created_at, shares=[dict(id=str(s.pk), recipientId=str(s.recipient),
                name=s.name, amount=s.amount, status=s.status, me=s.recipient == user)
                for s in sorted(split.shares.all(), key=lambda share: str(share.recipient))])


class Feed(APIView):
    def get(self, request, group_id):
        _mine(request.user.pk, group_id)
        return Response([present(s, request.user.pk) for s in GroupSplit.objects.filter(
            group_id=group_id).prefetch_related("shares").order_by("-created_at", "-pk")])

    def post(self, request, group_id):
        form = Creation(data=request.data)
        form.is_valid(raise_exception=True)
        data, user = form.validated_data, request.user.pk
        members = sorted(set(data["members"]), key=str)
        if len(members) != len(data["members"]) or user not in members or data["amount"] < len(members):
            raise ApiError("validation_error", 400)
        with transaction.atomic(using="social"):
            group, role = _mine(user, group_id, lock=True)
            # Serialize all creators, not only a creator's own membership row.
            from .models import Group
            Group.objects.select_for_update().get(pk=group.pk)
            existing = GroupSplit.objects.filter(group=group, sender=user, client_id=data["clientId"]).first()
            if existing:
                if existing.title != data["title"] or existing.amount != data["amount"] or set(
                        existing.shares.values_list("recipient", flat=True)) != set(members):
                    raise ApiError("idempotency_conflict", 409)
                split = existing
            else:
                if not may_add(group, user, role):
                    raise ApiError("not_admin", 403)
                if group.splits.count() >= 500:
                    raise ApiError("too_many_items", 400)
                active = set(GroupMember.objects.filter(group=group, user_id__in=members).values_list("user_id", flat=True))
                people = _people(members)
                if active != set(members) or any(str(m) not in people for m in members):
                    raise ApiError("not_found", 404)
                split = GroupSplit.objects.create(group=group, sender=user, client_id=data["clientId"],
                                                 title=data["title"], amount=data["amount"])
                base, remainder = divmod(data["amount"], len(members))
                for index, member in enumerate(members):
                    share = GroupSplitShare.objects.create(split=split, recipient=member, name=people[str(member)]["name"][:100],
                        amount=base + (index < remainder), status="payer" if member == user else "accepted")
                    if member != user:
                        AcceptedDebt.objects.create(pk=share.pk, sender=user, recipient=member,
                            sender_name=people[str(user)]["name"][:100], recipient_name=share.name,
                            subject=split.title, amount=share.amount, due_date=None, direction="recipient")
        # A retry replays the durable obligations without duplicating a balance.
        from apps.finance.peer_debts import materialize
        try:
            ids = list(split.shares.filter(status="accepted").values_list("pk", flat=True))
            for record in AcceptedDebt.objects.filter(pk__in=ids):
                materialize(record)
        except DatabaseError:
            raise ApiError("debt_delivery_pending", 503)
        return Response(present(split, user), status=200 if existing else 201)


class Decision(APIView):
    def patch(self, request, group_id, share_id):
        user = request.user.pk
        if set(request.data) != {"decision"} or request.data["decision"] not in ("accept", "reject"):
            raise ApiError("validation_error", 400)
        with transaction.atomic(using="social"):
            _mine(user, group_id, lock=True)
            share = GroupSplitShare.objects.select_for_update().select_related("split").filter(
                pk=share_id, split__group_id=group_id, recipient=user).first()
            if not share or share.split.sender == user:
                raise ApiError("not_found", 404)
            desired = "accepted" if request.data["decision"] == "accept" else "rejected"
            if share.status not in ("pending", desired):
                raise ApiError("decision_conflict", 409)
            if desired == "accepted":
                people = _people([share.split.sender, user])
                if len(people) != 2:
                    raise ApiError("not_found", 404)
                AcceptedDebt.objects.get_or_create(pk=share.pk, defaults=dict(sender=share.split.sender,
                    recipient=user, sender_name=people[str(share.split.sender)]["name"][:100],
                    recipient_name=people[str(user)]["name"][:100], subject=share.split.title,
                    amount=share.amount, due_date=None, direction="recipient"))
            share.status = desired
            share.save(update_fields=["status"])
        if desired == "accepted":
            from apps.finance.peer_debts import materialize
            try:
                materialize(AcceptedDebt.objects.get(pk=share.pk))
            except DatabaseError:
                raise ApiError("debt_delivery_pending", 503)
        return Response(present(share.split, user))
