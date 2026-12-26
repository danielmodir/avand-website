"""Finite monthly plans; creating a plan never posts to the ledger."""
import calendar
from datetime import date

from django.db import transaction
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.common.exceptions import ApiError
from .budgets import parse_budget_date
from .models import InstallmentPlan, InstallmentPayment, LedgerEntry
from .recurrences import lock_owner
from .services import DB, MAX_TOMAN, LedgerError, post_transaction
from .views import _text, _positive_id


def schedule(total, count, first):
    result = []
    for index in range(count):
        year, month = divmod(first.year * 12 + first.month - 1 + index, 12)
        if year > 9998:
            raise ApiError("validation_error")
        due = date(year, month + 1, min(first.day, calendar.monthrange(year, month + 1)[1]))
        result.append({"index": index, "due_date": due.isoformat(),
                       "amount_toman": total // count + (1 if index < total % count else 0)})
    return result


def fields(body):
    total, count = body.get("total_toman"), body.get("count")
    if type(total) is not int or not 0 < total <= MAX_TOMAN:
        raise ApiError("invalid_amount")
    if type(count) is not int or not 1 <= count <= 360 or count > total:
        raise ApiError("validation_error")
    first = parse_budget_date(body.get("first_due_date"))
    if first.year < 1000 or first.year > 9968:
        raise ApiError("validation_error")
    schedule(total, count, first)
    return dict(name=_text(body.get("name"), limit=100, required=True), total_toman=total,
                count=count, first_due_date=first)


def plan_dict(row):
    return {"client_id": row.client_id, "name": row.name, "total_toman": row.total_toman,
            "count": row.count, "first_due_date": row.first_due_date.isoformat(),
            "archived": row.archived, "hidden": row.hidden, "revision": row.revision}


def payment_dict(row):
    entry = LedgerEntry.objects.using(DB).get(transaction_id=row.transaction_id, user_id=row.user_id)
    return {"client_id": row.plan.client_id, "index": row.index,
            "transaction_request_id": row.transaction.request_id, "account_id": entry.account_id,
            "paid_at": row.transaction.occurred_at.isoformat()}


def find(uid, body):
    row = InstallmentPlan.objects.using(DB).filter(
        user_id=uid, client_id=_text(body.get("client_id"), limit=80, required=True)).first()
    if row is None:
        raise ApiError("not_found", 404)
    return row


class InstallmentsView(APIView):
    def get(self, request):
        return Response({"plans": [plan_dict(row) for row in InstallmentPlan.objects.using(DB).filter(user_id=request.user.id)],
                         "payments": [payment_dict(row) for row in InstallmentPayment.objects.using(DB).filter(
                             user_id=request.user.id).select_related("plan", "transaction")]})

    def post(self, request):
        uid, body = request.user.id, request.data
        values = fields(body)
        client = _text(body.get("client_id"), limit=80, required=True)
        with transaction.atomic(using=DB):
            lock_owner(uid)
            row = InstallmentPlan.objects.using(DB).filter(user_id=uid, client_id=client).first()
            if row:
                if any(getattr(row, key) != value for key, value in values.items()):
                    raise ApiError("request_conflict", 409)
                return Response(plan_dict(row))
            row = InstallmentPlan.objects.using(DB).create(user_id=uid, client_id=client, **values)
        return Response(plan_dict(row), status=201)


class InstallmentUpdateView(APIView):
    def post(self, request):
        uid, body = request.user.id, request.data
        revision = body.get("revision")
        if type(revision) is not int or revision < 0:
            raise ApiError("validation_error")
        schedule_changed = bool({"total_toman", "count", "first_due_date"} & body.keys())
        option = next((name for name in ("hidden", "archived") if name in body), None)
        if option:
            if type(body[option]) is not bool:
                raise ApiError("validation_error")
            values = {option: body[option]}
            schedule_changed = False
        else:
            values = fields(body) if schedule_changed else {"name": _text(body.get("name"), limit=100, required=True)}
        with transaction.atomic(using=DB):
            lock_owner(uid)
            row = find(uid, body)
            if row.revision == revision + 1 and all(getattr(row, key) == value for key, value in values.items()):
                return Response(plan_dict(row))
            if row.revision != revision or (schedule_changed and row.payments.exists()):
                raise ApiError("request_conflict", 409)
            for key, value in values.items():
                setattr(row, key, value)
            row.revision += 1
            row.save(using=DB)
        return Response(plan_dict(row))


class InstallmentPayView(APIView):
    def post(self, request):
        uid, body = request.user.id, request.data
        index, account = body.get("index"), _positive_id(body.get("account_id"))
        with transaction.atomic(using=DB):
            lock_owner(uid)
            row = find(uid, body)
            if type(index) is not int or not 0 <= index < row.count:
                raise ApiError("validation_error")
            occurrence = schedule(row.total_toman, row.count, row.first_due_date)[index]
            for expected, field in (("expected_amount_toman", "amount_toman"), ("expected_due_date", "due_date")):
                if expected in body and (type(body[expected]) is not type(occurrence[field]) or body[expected] != occurrence[field]):
                    raise ApiError("request_conflict", 409)
            previous = InstallmentPayment.objects.using(DB).filter(plan=row, index=index).select_related("plan", "transaction").first()
            if previous:
                result = payment_dict(previous)
                if result["account_id"] != account:
                    raise ApiError("request_conflict", 409)
                return Response(result)
            if row.archived or row.hidden:
                raise ApiError("request_conflict", 409)
            # Stable per-plan/index key also protects retries after a connection loss.
            stable = f"installment-{row.id}-{index}"
            try:
                tx = post_transaction(uid, "expense", occurrence["amount_toman"], account, stable,
                                      note="[Installment payment] " + row.name, source_id=f"installment:{row.client_id}:{index}")
            except LedgerError as exc:
                raise ApiError(str(exc), 409 if str(exc) == "request_conflict" else 400) from exc
            payment = InstallmentPayment.objects.using(DB).create(user_id=uid, plan=row, index=index, transaction=tx)
            if row.payments.count() == row.count:
                row.archived = True
                row.revision += 1
                row.save(using=DB, update_fields=["archived", "revision"])
        return Response(payment_dict(payment), status=201)
