"""Owner-scoped savings reservations against existing account balances."""
from collections import defaultdict

from django.db import transaction
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import ApiError

from .models import Account, SavingsGoal, SavingsMovement, Wallet
from .services import DB, MAX_TOMAN, account_balance
from .views import _positive_id, _text


def _amount(raw):
    if type(raw) is not int or not 0 < raw <= MAX_TOMAN:
        raise ApiError("invalid_amount")
    return raw


def _goal_row(row):
    return {"id": row.id, "client_id": row.client_id, "name": row.name, "target_toman": row.target_toman}


def _movement_row(row):
    return {
        "request_id": row.request_id, "account_id": row.account_id, "amount_toman": row.amount_toman,
        "source_goal_id": row.source_goal_id, "destination_goal_id": row.destination_goal_id,
        "created_at": row.created_at.isoformat(),
    }


def _allocations(history):
    totals = defaultdict(int)
    for row in history:
        if row.source_goal_id is not None:
            totals[row.source_goal_id] -= row.amount_toman
        if row.destination_goal_id is not None:
            totals[row.destination_goal_id] += row.amount_toman
    return totals


def _lock_wallet(uid):
    Wallet.objects.using(DB).get_or_create(user_id=uid)
    Wallet.objects.using(DB).select_for_update().get(user_id=uid)


class SavingsView(APIView):
    def get(self, request):
        uid = request.user.id
        goals = list(SavingsGoal.objects.using(DB).filter(user_id=uid).order_by("id"))
        movements = SavingsMovement.objects.using(DB).filter(user_id=uid).order_by("-id")
        return Response({"goals": [_goal_row(row) for row in goals],
                         "movements": [_movement_row(row) for row in movements]})

    def post(self, request):
        uid = request.user.id
        body = request.data
        client_id = _text(body.get("client_id"), limit=80, required=True)
        name = _text(body.get("name"), limit=100, required=True)
        target = _amount(body.get("target_toman"))
        with transaction.atomic(using=DB):
            _lock_wallet(uid)
            goal, created = SavingsGoal.objects.using(DB).get_or_create(
                user_id=uid, client_id=client_id, defaults={"name": name, "target_toman": target},
            )
            if (goal.name, goal.target_toman) != (name, target):
                raise ApiError("request_conflict", 409)
        return Response(_goal_row(goal), status=201 if created else 200)


class SavingsMovementsView(APIView):
    def post(self, request):
        uid = request.user.id
        body = request.data
        request_id = _text(body.get("request_id"), limit=80, required=True)
        amount = _amount(body.get("amount_toman"))
        account_id = _positive_id(body.get("account_id"))
        source = body.get("source_goal_id")
        destination = body.get("destination_goal_id")
        goal_ids = [_positive_id(goal_id) for goal_id in (source, destination) if goal_id is not None]
        if source == destination:
            raise ApiError("validation_error")

        with transaction.atomic(using=DB):
            _lock_wallet(uid)
            history = SavingsMovement.objects.using(DB).filter(user_id=uid)
            old = history.filter(request_id=request_id).first()
            if old:
                if (old.account_id, old.source_goal_id, old.destination_goal_id, old.amount_toman) != (
                    account_id, source, destination, amount,
                ):
                    raise ApiError("request_conflict", 409)
                return Response(_movement_row(old))
            if not Account.objects.using(DB).filter(user_id=uid, id=account_id, archived_at__isnull=True).exists():
                raise ApiError("account_not_found", 404)
            if SavingsGoal.objects.using(DB).filter(user_id=uid, id__in=goal_ids).count() != len(goal_ids):
                raise ApiError("savings_goal_not_found", 404)
            totals = _allocations(history.filter(account_id=account_id))
            if source is not None and totals[source] < amount:
                raise ApiError("savings_insufficient_reserved", 409)
            if source is None and account_balance(uid, account_id) - sum(totals.values()) < amount:
                raise ApiError("savings_insufficient_free", 409)
            if destination is not None and _allocations(history)[destination] + amount > MAX_TOMAN:
                raise ApiError("balance_limit", 409)
            row = history.create(user_id=uid, request_id=request_id, account_id=account_id, source_goal_id=source,
                                 destination_goal_id=destination, amount_toman=amount)
        return Response(_movement_row(row), status=201)
