"""Private recurring finance schedules and explicit occurrence resolution."""
from django.db import transaction
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import ApiError

from .budgets import BUDGET_ZONE, _period_number, _period_start, parse_budget_date
from .models import Account, LedgerEntry, MoneyTransaction, Recurrence, RecurrenceOccurrence, Wallet
from .services import DB, MAX_TOMAN, LedgerError, post_transaction
from .views import _positive_id, _text


def row_dict(row):
    return {
        "client_id": row.client_id, "name": row.name, "kind": row.kind,
        "amount_toman": row.amount_toman, "account_id": row.account_id,
        "frequency": row.frequency, "start_date": row.start_date.isoformat(),
        "end_date": row.end_date.isoformat() if row.end_date else None,
        "reminder_time": row.reminder_time, "paused": row.paused, "revision": row.revision,
    }


def occurrence_dict(row):
    return {
        "client_id": row.schedule.client_id, "due_date": row.due_date.isoformat(),
        "transaction_id": row.transaction_id, "transaction_request_id": row.transaction.request_id,
        "linked": row.linked,
    }


def is_occurrence(row, day):
    if day < row.start_date or row.end_date and day > row.end_date:
        return False
    if row.frequency == "daily":
        return True
    return _period_start(row.start_date, row.frequency, _period_number(
        row.start_date, row.frequency, day
    )) == day


def lock_owner(uid):
    Wallet.objects.using(DB).get_or_create(user_id=uid)
    Wallet.objects.using(DB).select_for_update().get(user_id=uid)


def find_schedule(uid, body):
    client_id = _text(body.get("client_id"), limit=80, required=True)
    row = Recurrence.objects.using(DB).filter(user_id=uid, client_id=client_id).first()
    if row is None:
        raise ApiError("financeRecurrenceMissing", 404)
    return row


class RecurrencesView(APIView):
    def get(self, request):
        uid = request.user.id
        rows = Recurrence.objects.using(DB).filter(user_id=uid).order_by("id")
        history = RecurrenceOccurrence.objects.using(DB).filter(user_id=uid).select_related(
            "schedule", "transaction"
        ).order_by("-due_date", "-id")
        return Response({"schedules": [row_dict(row) for row in rows],
                         "history": [occurrence_dict(row) for row in history]})

    def post(self, request):
        uid, body = request.user.id, request.data
        client_id = _text(body.get("client_id"), limit=80, required=True)
        name = _text(body.get("name"), limit=100, required=True)
        kind, frequency = body.get("kind"), body.get("frequency")
        amount = body.get("amount_toman")
        if type(amount) is not int or not 0 < amount <= MAX_TOMAN:
            raise ApiError("invalid_amount")
        account_id = _positive_id(body.get("account_id"))
        start = parse_budget_date(body.get("start_date"))
        end = parse_budget_date(body["end_date"]) if body.get("end_date") is not None else None
        reminder = _text(body.get("reminder_time", ""), limit=5)
        if (kind not in ("income", "expense") or frequency not in ("daily", "weekly", "monthly")
                or (end and end < start) or (reminder and (
                    len(reminder) != 5 or reminder[2] != ":" or not reminder.isascii()
                    or not reminder[:2].isdigit() or not reminder[3:].isdigit()
                    or int(reminder[:2]) >= 24 or int(reminder[3:]) >= 60))):
            raise ApiError("validation_error")
        fields = dict(name=name, kind=kind, amount_toman=amount, account_id=account_id,
                      frequency=frequency, start_date=start, end_date=end, reminder_time=reminder)
        with transaction.atomic(using=DB):
            lock_owner(uid)
            row = Recurrence.objects.using(DB).filter(user_id=uid, client_id=client_id).first()
            if row:
                if any(getattr(row, key) != value for key, value in fields.items()):
                    raise ApiError("request_conflict", 409)
                return Response(row_dict(row))
            if not Account.objects.using(DB).filter(id=account_id, user_id=uid, archived_at__isnull=True).exists():
                raise ApiError("account_not_found", 404)
            row = Recurrence.objects.using(DB).create(user_id=uid, client_id=client_id, **fields)
        return Response(row_dict(row), status=201)


class RecurrencePauseView(APIView):
    def post(self, request):
        body, uid = request.data, request.user.id
        paused, revision = body.get("paused"), body.get("revision")
        if type(paused) is not bool or type(revision) is not int or revision < 0:
            raise ApiError("validation_error")
        with transaction.atomic(using=DB):
            lock_owner(uid)
            row = find_schedule(uid, body)
            if row.revision == revision:
                row.paused = paused
                row.revision += 1
                row.save(using=DB, update_fields=["paused", "revision"])
            elif row.revision != revision + 1 or row.paused != paused:
                raise ApiError("request_conflict", 409)
        return Response(row_dict(row))


class RecurrenceConfirmView(APIView):
    def post(self, request):
        uid, body = request.user.id, request.data
        day = parse_budget_date(body.get("due_date"))
        link = body.get("transaction_request_id")
        if link is not None:
            link = _text(link, limit=80, required=True)
        with transaction.atomic(using=DB):
            lock_owner(uid)
            row = find_schedule(uid, body)
            history = RecurrenceOccurrence.objects.using(DB).filter(user_id=uid)
            old = history.filter(schedule=row, due_date=day).select_related("transaction").first()
            if old:
                if old.linked != (link is not None) or (link is not None and old.transaction.request_id != link):
                    raise ApiError("request_conflict", 409)
                return Response(occurrence_dict(old))
            if row.paused or day > timezone.localdate(timezone=BUDGET_ZONE) or not is_occurrence(row, day):
                raise ApiError("financeRecurrenceNotDue", 409)
            if link is not None:
                if row.account.kind != "bank":
                    raise ApiError("financeRecurrenceInvalidLink")
                tx = MoneyTransaction.objects.using(DB).filter(
                    user_id=uid, request_id=link, kind=row.kind, amount_toman=row.amount_toman
                ).first()
                if (tx is None or not LedgerEntry.objects.using(DB).filter(
                    user_id=uid, account_id=row.account_id, transaction=tx
                ).exists()):
                    raise ApiError("financeRecurrenceInvalidLink")
                if history.filter(transaction=tx).exists():
                    raise ApiError("request_conflict", 409)
            else:
                request_id = f"recurrence-{row.id}-{day.isoformat()}"
                try:
                    tx = post_transaction(uid, row.kind, row.amount_toman, row.account_id, request_id,
                                          note=row.name, source_id=request_id)
                except LedgerError as exc:
                    code = str(exc)
                    raise ApiError(code, 409 if code == "request_conflict" else 400) from exc
            occurrence = history.create(user_id=uid, schedule=row, due_date=day, transaction=tx, linked=link is not None)
        return Response(occurrence_dict(occurrence), status=201)
