"""Private obligations and atomic ledger-backed settlements."""
from datetime import datetime
from uuid import UUID

from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import ApiError
from apps.social.models import Connection

from .budgets import parse_budget_date
from .models import Debt, DebtSettlement, Wallet
from .services import DB, MAX_TOMAN, LedgerError, post_transaction
from .views import _positive_id, _text


def _amount(value):
    if type(value) is not int or not 0 < value <= MAX_TOMAN:
        raise ApiError("invalid_amount")
    return value


def _lock_wallet(uid):
    Wallet.objects.using(DB).get_or_create(user_id=uid)
    Wallet.objects.using(DB).select_for_update().get(user_id=uid)


def _settlement_row(row):
    tx = row.transaction
    return {
        "id": row.id, "transaction_id": tx.id, "request_id": tx.request_id,
        "amount_toman": tx.amount_toman, "occurred_at": tx.occurred_at.isoformat(),
    }


def _debt_row(row):
    settlements = [_settlement_row(s) for s in row.settlements.all()]
    settlements.sort(key=lambda s: s["id"], reverse=True)
    remaining = row.principal_toman - sum(s["amount_toman"] for s in settlements)
    return {
        "id": row.id, "client_id": row.client_id, "kind": row.kind, "person": row.person,
        "subject": row.subject, "principal_toman": row.principal_toman,
        "due_date": row.due_date.isoformat() if row.due_date else None,
        "friend_id": str(row.friend_id) if row.friend_id else None,
        "remind": row.remind and remaining > 0, "remaining_toman": remaining, "settlements": settlements,
    }


class DebtsView(APIView):
    def get(self, request):
        from .peer_debts import reconcile
        reconcile(request.user.id)
        rows = Debt.objects.using(DB).filter(user_id=request.user.id).prefetch_related(
            "settlements__transaction"
        ).order_by("-id")
        return Response({"debts": [_debt_row(row) for row in rows]})

    def post(self, request):
        uid = request.user.id
        body = request.data
        client_id = _text(body.get("client_id"), limit=80, required=True)
        if client_id.startswith("peer-"):
            raise ApiError("reserved_client_id", 400)
        kind = body.get("kind")
        if kind not in ("debt", "receivable"):
            raise ApiError("validation_error")
        raw_due = body.get("due_date")
        due = parse_budget_date(raw_due) if raw_due is not None else None
        remind = body.get("remind", False)
        if type(remind) is not bool or (remind and due is None):
            raise ApiError("validation_error")
        friend_id = body.get("friend_id")
        if friend_id is not None:
            try:
                friend_id = UUID(_text(friend_id, limit=36, required=True))
            except ValueError:
                raise ApiError("validation_error")
        fields = dict(kind=kind, person=_text(body.get("person"), limit=100, required=True),
                      subject=_text(body.get("subject"), limit=160, required=True),
                      principal_toman=_amount(body.get("principal_toman")), due_date=due,
                      friend_id=friend_id, remind=remind)
        with transaction.atomic(using=DB):
            _lock_wallet(uid)
            existing = Debt.objects.using(DB).filter(user_id=uid, client_id=client_id).first()
            if existing:
                if any(getattr(existing, key) != value for key, value in fields.items()):
                    raise ApiError("request_conflict", 409)
                return Response(_debt_row(existing))
            if friend_id is not None:
                left, right = Connection.pair(uid, friend_id)
                if not Connection.objects.using("social").filter(
                    user_a=left, user_b=right, status=Connection.Status.ACCEPTED
                ).exists():
                    raise ApiError("friend_not_found", 404)
            row = Debt.objects.using(DB).create(user_id=uid, client_id=client_id, **fields)
            return Response(_debt_row(row), status=201)


class DebtSettlementsView(APIView):
    def post(self, request):
        uid = request.user.id
        body = request.data
        debt_id = _positive_id(body.get("debt_id"))
        account_id = _positive_id(body.get("account_id"))
        request_id = _text(body.get("request_id"), limit=80, required=True)
        amount = _amount(body.get("amount_toman"))
        occurred_at = body.get("occurred_at")
        if occurred_at is not None:
            try:
                occurred_at = parse_datetime(_text(occurred_at, limit=40, required=True))
            except ValueError:
                raise ApiError("validation_error")
            if not isinstance(occurred_at, datetime) or timezone.is_naive(occurred_at):
                raise ApiError("validation_error")
        with transaction.atomic(using=DB):
            _lock_wallet(uid)
            debt = Debt.objects.using(DB).filter(user_id=uid, id=debt_id).first()
            if debt is None:
                raise ApiError("debt_not_found", 404)
            previous = _debt_row(debt)
            retry = any(s["request_id"] == request_id for s in previous["settlements"])
            if not retry and amount > previous["remaining_toman"]:
                raise ApiError("settlement_exceeds_remaining")
            try:
                tx = post_transaction(uid, "debt_payment" if debt.kind == "debt" else "debt_receipt",
                                      amount, account_id, request_id, source_id="debt:" + str(debt.id),
                                      occurred_at=occurred_at, settlement=True)
            except LedgerError as exc:
                code = str(exc)
                raise ApiError(code, 409 if code == "request_conflict" else 404 if code.endswith("not_found") else 400)
            if not retry:
                DebtSettlement.objects.using(DB).create(debt=debt, transaction=tx)
            return Response(_debt_row(debt), status=200 if retry else 201)
