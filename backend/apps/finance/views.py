"""Small, authenticated finance API. No financial rows join the sync document."""
from datetime import datetime

from django.db import transaction
from django.db.models import Prefetch, Q, Sum
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import ApiError

from .budgets import BUDGET_ZONE, budget_periods, parse_budget_date
from .models import Account, Budget, Category, LedgerEntry, MoneyTransaction, Wallet
from .services import MAX_TOMAN, LedgerError, account_balance, post_transaction, delete_transaction, update_transaction

DB = "finance"


def _text(value, *, limit, required=False):
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise ApiError("validation_error")
    return value.strip()


def _positive_id(value):
    if type(value) is not int or value < 1:
        raise ApiError("validation_error")
    return value


def _account_row(row, balances):
    return {"id": row.id, "client_id": row.client_id, "name": row.name, "kind": row.kind,
            "color": row.color, "icon": row.icon, "archived": row.archived_at is not None,
            "balance_toman": balances.get(row.id, 0)}


def _category_row(row):
    return {"id": row.id, "client_id": row.client_id, "name": row.name, "kind": row.kind,
            "parent_id": row.parent_id, "color": row.color, "icon": row.icon,
            "archived": row.archived_at is not None}


class FinanceStateView(APIView):
    def get(self, request):
        uid = request.user.id
        accounts = list(Account.objects.using(DB).filter(user_id=uid).order_by("id"))
        categories = list(Category.objects.using(DB).filter(user_id=uid).order_by("id"))
        balances = dict(LedgerEntry.objects.using(DB).filter(user_id=uid).values("account_id")
                        .annotate(balance=Sum("amount_toman")).values_list("account_id", "balance"))
        try:
            limit=int(request.query_params.get("limit", "100"))
            before=int(request.query_params["before_id"]) if "before_id" in request.query_params else None
        except (ValueError,TypeError):
            raise ApiError("validation_error")
        if not 1<=limit<=100 or (before is not None and before<1):
            raise ApiError("validation_error")
        txs=MoneyTransaction.objects.using(DB).filter(user_id=uid)
        if before is not None:
            anchor=txs.only("occurred_at").filter(pk=before).first()
            if anchor is None:raise ApiError("not_found",404)
            txs=txs.filter(Q(occurred_at__lt=anchor.occurred_at)|Q(occurred_at=anchor.occurred_at,id__lt=before))
        txs=list(txs.only("id","request_id","kind","amount_toman","occurred_at","category_id","note","source_id")
            .order_by("-occurred_at","-id").prefetch_related(Prefetch("entries",
                queryset=LedgerEntry.objects.using(DB).filter(user_id=uid).only("transaction_id","account_id","amount_toman"),to_attr="page_entries"))[:limit+1])
        has_more=len(txs)>limit;txs=txs[:limit]
        transactions=[{"id":row.id,"request_id":row.request_id,"kind":row.kind,"amount_toman":row.amount_toman,
            "occurred_at":row.occurred_at.isoformat(),"category_id":row.category_id,"note":row.note,"source_id":row.source_id,
            "entries":[{"account_id":entry.account_id,"amount_toman":entry.amount_toman} for entry in row.page_entries]} for row in txs]
        return Response({"currency":"TOMAN","wallet_balance_toman":sum(balances.values()),
            "accounts":[_account_row(a,balances) for a in accounts],"categories":[_category_row(c) for c in categories],
            "transactions":transactions,"transaction_page":{"limit":limit,"has_more":has_more,"next_before_id":txs[-1].id if has_more else None}})


class AccountsView(APIView):
    def post(self, request):
        uid = request.user.id
        body = request.data
        client_id = _text(body.get("client_id"), limit=80, required=True)
        name = _text(body.get("name"), limit=100, required=True)
        kind = body.get("kind")
        if kind not in {"bank", "cash", "savings", "other"}:
            raise ApiError("validation_error")
        color = _text(body.get("color", ""), limit=32)
        icon = _text(body.get("icon", ""), limit=40)
        with transaction.atomic(using=DB):
            existing = Account.objects.using(DB).filter(user_id=uid, client_id=client_id).first()
            if existing:
                if (existing.name, existing.kind, existing.color, existing.icon) != (name, kind, color, icon):
                    raise ApiError("request_conflict", 409)
                return Response(_account_row(existing, {existing.id: account_balance(uid, existing.id)}))
            row = Account.objects.using(DB).create(user_id=uid, client_id=client_id, name=name,
                                                   kind=kind, color=color, icon=icon)
        return Response(_account_row(row, {}), status=201)


class AccountDetailView(APIView):
    def patch(self, request, account_id):
        uid = request.user.id
        body = request.data
        if not isinstance(body, dict) or not body or set(body) - {"name", "kind", "archived"}:
            raise ApiError("validation_error")
        fields = {}
        if "name" in body:
            fields["name"] = _text(body["name"], limit=100, required=True)
        if "kind" in body:
            if not isinstance(body["kind"], str) or body["kind"] not in {"bank", "cash", "savings", "other"}:
                raise ApiError("validation_error")
            fields["kind"] = body["kind"]
        if "archived" in body and type(body["archived"]) is not bool:
            raise ApiError("validation_error")
        with transaction.atomic(using=DB):
            Wallet.objects.using(DB).get_or_create(user_id=uid)
            Wallet.objects.using(DB).select_for_update().get(user_id=uid)
            row = Account.objects.using(DB).select_for_update().filter(id=account_id, user_id=uid).first()
            if row is None:
                raise ApiError("account_not_found", 404)
            if "archived" in body:
                fields["archived_at"] = (row.archived_at or timezone.now()) if body["archived"] else None
            for key, value in fields.items():
                setattr(row, key, value)
            row.save(using=DB, update_fields=list(fields))
            result = _account_row(row, {row.id: account_balance(uid, row.id)})
        return Response(result)


class CategoriesView(APIView):
    def post(self, request):
        uid = request.user.id
        body = request.data
        client_id = _text(body.get("client_id"), limit=80, required=True)
        name = _text(body.get("name"), limit=100, required=True)
        kind = body.get("kind")
        if kind not in {"income", "expense"}:
            raise ApiError("validation_error")
        parent_id = body.get("parent_id")
        if parent_id is not None:
            parent_id = _positive_id(parent_id)
        color = _text(body.get("color", ""), limit=32)
        icon = _text(body.get("icon", ""), limit=40)
        with transaction.atomic(using=DB):
            existing = Category.objects.using(DB).filter(user_id=uid, client_id=client_id).first()
            if existing:
                if (existing.name, existing.kind, existing.parent_id, existing.color, existing.icon) != (name, kind, parent_id, color, icon):
                    raise ApiError("request_conflict", 409)
                return Response(_category_row(existing))
            if parent_id is not None:
                parent = Category.objects.using(DB).filter(id=parent_id, user_id=uid, kind=kind, archived_at__isnull=True).first()
                if parent is None:
                    raise ApiError("category_not_found", 404)
                if parent.parent_id is not None:
                    raise ApiError("category_depth")
            row = Category.objects.using(DB).create(user_id=uid, client_id=client_id, name=name,
                                                    kind=kind, parent_id=parent_id, color=color, icon=icon)
        return Response(_category_row(row), status=201)


class TransactionUpdateView(APIView):
    def post(self, request):
        body = request.data
        request_id = _text(body.get("request_id"), limit=80, required=True)
        note = _text(body.get("note", ""), limit=2000)
        try:
            when = parse_datetime(body.get("occurred_at"))
            if when is None or timezone.is_naive(when):
                raise ValueError()
        except (TypeError, ValueError):
            raise ApiError("validation_error")
        try:
            row = update_transaction(request.user.id, request_id, body.get("amount_toman"), note, when, body.get("expected"))
        except LedgerError as exc:
            code = str(exc)
            raise ApiError(code, 409 if code == "request_conflict" else 404 if code.endswith("not_found") else 400)
        return Response({"id": row.id, "request_id": row.request_id})


class TransactionDeleteView(APIView):
    def post(self, request):
        request_id = _text(request.data.get("request_id"), limit=80, required=True)
        try:
            delete_transaction(request.user.id, request_id)
        except LedgerError as exc:
            raise ApiError(str(exc))
        return Response({"ok": True})


class TransactionsView(APIView):
    def post(self, request):
        body = request.data
        request_id = _text(body.get("request_id"), limit=80, required=True)
        kind = body.get("kind")
        amount = body.get("amount_toman")
        account_id = _positive_id(body.get("account_id"))
        destination_id = body.get("destination_id")
        if destination_id is not None:
            destination_id = _positive_id(destination_id)
        category_id = body.get("category_id")
        if category_id is not None:
            category_id = _positive_id(category_id)
        note = _text(body.get("note", ""), limit=2000)
        source_id = _text(body.get("source_id", ""), limit=120)
        occurred_at = body.get("occurred_at")
        if occurred_at is not None:
            if not isinstance(occurred_at, str):
                raise ApiError("validation_error")
            occurred_at = parse_datetime(occurred_at)
            if not isinstance(occurred_at, datetime) or timezone.is_naive(occurred_at):
                raise ApiError("validation_error")
        exists = MoneyTransaction.objects.using(DB).filter(user_id=request.user.id, request_id=request_id).exists()
        try:
            row = post_transaction(request.user.id, kind, amount, account_id, request_id,
                                   destination_id=destination_id, category_id=category_id,
                                   note=note, source_id=source_id, occurred_at=occurred_at)
        except LedgerError as exc:
            code = str(exc)
            raise ApiError(code, 409 if code == "request_conflict" else 404 if code.endswith("not_found") else 400)
        return Response({"id": row.id, "request_id": row.request_id}, status=200 if exists else 201)


def _budget_row(row):
    return {
        "id": row.id, "client_id": row.client_id, "name": row.name,
        "amount_toman": row.amount_toman, "category_id": row.category_id,
        "period": row.period, "start_date": row.start_date.isoformat(),
        "end_date": row.end_date.isoformat() if row.end_date else None, "rollover": row.rollover,
    }


class BudgetsView(APIView):
    def get(self, request):
        as_of = parse_budget_date(request.query_params.get("as_of", timezone.localdate(timezone=BUDGET_ZONE).isoformat()))
        raw_periods = request.query_params.get("periods", "6")
        if raw_periods not in {str(number) for number in range(1, 25)}:
            raise ApiError("validation_error")
        periods = int(raw_periods)
        budgets = Budget.objects.using(DB).filter(user_id=request.user.id).order_by("id")
        return Response({
            "as_of": as_of.isoformat(), "timezone": BUDGET_ZONE.key,
            "budgets": [{**_budget_row(row), "periods": budget_periods(row, as_of, periods)} for row in budgets],
        })

    def post(self, request):
        uid = request.user.id
        body = request.data
        client_id = _text(body.get("client_id"), limit=80, required=True)
        name = _text(body.get("name"), limit=100, required=True)
        amount = body.get("amount_toman")
        if type(amount) is not int or not 0 < amount <= MAX_TOMAN:
            raise ApiError("invalid_amount")
        category_id = body.get("category_id")
        if category_id is not None:
            category_id = _positive_id(category_id)
        period = body.get("period")
        rollover = body.get("rollover", False)
        if period not in ("weekly", "monthly", "custom") or type(rollover) is not bool:
            raise ApiError("validation_error")
        start = parse_budget_date(body.get("start_date"))
        end = body.get("end_date")
        if period == "custom":
            end = parse_budget_date(end)
            if end < start or rollover:
                raise ApiError("validation_error")
        elif end is not None:
            raise ApiError("validation_error")
        fields = dict(name=name, amount_toman=amount, category_id=category_id,
                      period=period, start_date=start, end_date=end, rollover=rollover)
        with transaction.atomic(using=DB):
            Wallet.objects.using(DB).get_or_create(user_id=uid)
            Wallet.objects.using(DB).select_for_update().get(user_id=uid)
            existing = Budget.objects.using(DB).filter(user_id=uid, client_id=client_id).first()
            if existing:
                if any(getattr(existing, key) != value for key, value in fields.items()):
                    raise ApiError("request_conflict", 409)
                return Response(_budget_row(existing))
            if category_id is not None and not Category.objects.using(DB).filter(
                id=category_id, user_id=uid, kind="expense", archived_at__isnull=True
            ).exists():
                raise ApiError("category_not_found", 404)
            row = Budget.objects.using(DB).create(user_id=uid, client_id=client_id, **fields)
        return Response(_budget_row(row), status=201)
