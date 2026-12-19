"""Owner-scoped ledger history and corrections."""
from datetime import timedelta

from django.db import transaction
from django.db.models import Exists, OuterRef, Prefetch, Q, Sum
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import ApiError

from .budgets import BUDGET_ZONE, parse_budget_date
from .models import Account, Card, Category, LedgerEntry, MoneyTransaction, TransactionCorrection, Wallet
from .services import DB, MAX_TOMAN, VOID_SOURCE
from .views import _positive_id, _text


def _lock(uid):
    Wallet.objects.using(DB).get_or_create(user_id=uid)
    Wallet.objects.using(DB).select_for_update().get(user_id=uid)


class LedgerHistoryView(APIView):
    def get(self, request):
        uid = request.user.id
        params = request.query_params
        rows = MoneyTransaction.objects.using(DB).filter(user_id=uid).exclude(source_id=VOID_SOURCE)
        for name, lookup in (("start", "occurred_at__gte"), ("end", "occurred_at__lt")):
            if params.get(name):
                try:
                    day = parse_budget_date(params[name])
                    if name == "end":
                        day += timedelta(days=1)
                    from datetime import datetime, time
                    rows = rows.filter(**{lookup: datetime.combine(day, time.min, BUDGET_ZONE)})
                except (ValueError, OverflowError):
                    raise ApiError("validation_error")
        for name, model in (("account", Account), ("category", Category)):
            if params.get(name):
                try:
                    ident = _positive_id(int(params[name]))
                except ValueError:
                    raise ApiError("validation_error")
                if not model.objects.using(DB).filter(id=ident, user_id=uid).exists():
                    raise ApiError(name + "_not_found", 404)
                if name == "account":
                    rows = rows.filter(Exists(LedgerEntry.objects.using(DB).filter(
                        user_id=uid, account_id=ident, transaction_id=OuterRef("pk"))))
                else:
                    children = Category.objects.using(DB).filter(user_id=uid, parent_id=ident).values("id")
                    rows = rows.filter(Q(category_id=ident) | Q(category_id__in=children))
        if params.get("before"):
            try:
                before = _positive_id(int(params["before"]))
            except ValueError:
                raise ApiError("validation_error")
            rows = rows.filter(id__lt=before)
        entries = LedgerEntry.objects.using(DB).filter(user_id=uid).order_by("id")
        page = list(rows.order_by("-id").prefetch_related(Prefetch("entries", queryset=entries))[:201])
        return Response({
            "transactions": [{
                "id": row.id, "request_id": row.request_id, "kind": row.kind,
                "category_id": row.category_id, "amount_toman": row.amount_toman,
                "occurred_at": row.occurred_at.isoformat(), "note": row.note, "source_id": row.source_id,
                "entries": [{"account_id": entry.account_id, "amount_toman": entry.amount_toman}
                            for entry in row.entries.all()],
            } for row in page[:200]],
            "next_before": page[199].id if len(page) > 200 else None,
        })


class TransactionCorrectionView(APIView):
    def post(self, request):
        uid = request.user.id
        body = request.data
        request_id = _text(body.get("request_id"), limit=80, required=True)
        remove = body.get("remove")
        previous_amount = body.get("expected_amount_toman")
        previous_note = _text(body.get("expected_note"), limit=2000)
        if type(remove) is not bool or type(previous_amount) is not int or previous_amount < 1:
            raise ApiError("validation_error")
        amount = None if remove else body.get("amount_toman")
        if not remove and (type(amount) is not int or not 0 < amount <= MAX_TOMAN):
            raise ApiError("invalid_amount")
        note = None if remove else _text(body.get("note"), limit=2000)
        correction_id = _text(body.get("correction_id"), limit=80, required=True)
        replacement = {"request_id": request_id, "remove": remove, "amount_toman": amount, "note": note,
                       "expected_amount_toman": previous_amount, "expected_note": previous_note}
        with transaction.atomic(using=DB):
            _lock(uid)
            corrections = TransactionCorrection.objects.using(DB).filter(user_id=uid)
            existing = corrections.filter(client_id=correction_id).first()
            if existing:
                if existing.replacement != replacement:
                    raise ApiError("request_conflict", 409)
                return Response({"id": existing.transaction_id})
            row = MoneyTransaction.objects.using(DB).filter(user_id=uid, request_id=request_id).first()
            if row is None or row.source_id == VOID_SOURCE:
                raise ApiError("transaction_not_found", 404)
            if row.kind not in {"income", "expense"} or row.source_id or row.note.startswith("[Installment payment]"):
                raise ApiError("unsupported_kind")
            if row.amount_toman != previous_amount or row.note.strip() != previous_note:
                raise ApiError("request_conflict", 409)
            entries = LedgerEntry.objects.using(DB).filter(user_id=uid)
            posting = list(entries.filter(transaction_id=row.id)[:2])
            if len(posting) != 1:
                raise ApiError("unsupported_kind")
            entry = posting[0]
            new_amount = 0 if remove else (-amount if row.kind == "expense" else amount)
            delta = new_amount - entry.amount_toman
            balance = (entries.filter(account_id=entry.account_id).aggregate(total=Sum("amount_toman"))["total"] or 0) + delta
            total = (entries.aggregate(total=Sum("amount_toman"))["total"] or 0) + delta
            if delta < 0 and balance < 0:
                raise ApiError("financeInsufficientFunds")
            if abs(balance) > MAX_TOMAN or abs(total) > MAX_TOMAN:
                raise ApiError("balance_limit")
            corrections.create(client_id=correction_id, user_id=uid, transaction_id=row.id,
                               previous={"amount_toman": row.amount_toman, "note": row.note},
                               replacement=replacement)
            if remove:
                entry.delete(using=DB)
                row.source_id = VOID_SOURCE
                row.save(using=DB, update_fields=["source_id"])
            else:
                row.amount_toman, row.note = amount, note
                row.save(using=DB, update_fields=["amount_toman", "note"])
                entry.amount_toman = new_amount
                entry.save(using=DB, update_fields=["amount_toman"])
        return Response({"id": row.id})


class CategoryRenameView(APIView):
    def post(self, request):
        uid = request.user.id
        client_id = _text(request.data.get("client_id"), limit=80, required=True)
        name = _text(request.data.get("name"), limit=100, required=True)
        with transaction.atomic(using=DB):
            _lock(uid)
            if not Category.objects.using(DB).filter(user_id=uid, client_id=client_id).update(name=name):
                raise ApiError("category_not_found", 404)
        return Response({"client_id": client_id, "name": name})


def _card_row(row):
    return {"id": row.id, "client_id": row.client_id or f"card-{row.id}",
            "account_id": row.account_id, "label": row.label,
            "last4": row.masked_number if len(row.masked_number) == 4 and row.masked_number.isascii()
            and row.masked_number.isdigit() else ""}


class CardsView(APIView):
    def get(self, request):
        cards = Card.objects.using(DB).filter(user_id=request.user.id, archived_at__isnull=True)
        return Response({"cards": [_card_row(card) for card in cards.order_by("id")]})

    def post(self, request):
        uid = request.user.id
        body = request.data
        key = _text(body.get("client_id"), limit=80, required=True)
        with transaction.atomic(using=DB):
            _lock(uid)
            cards = Card.objects.using(DB).filter(user_id=uid)
            card = cards.filter(client_id=key).first()
            if card is None and key.startswith("card-") and key[5:].isascii() and key[5:].isdigit():
                card = cards.filter(id=int(key[5:]), client_id__isnull=True).first()
            if body.get("archived") is True:
                if card and card.archived_at is None:
                    card.archived_at = timezone.now()
                    card.save(using=DB, update_fields=["archived_at"])
                return Response({"client_id": key, "archived": True})
            account_id = _positive_id(body.get("account_id"))
            label = _text(body.get("label"), limit=100, required=True)
            last4 = body.get("last4")
            if not isinstance(last4, str) or len(last4) != 4 or not last4.isascii() or not last4.isdigit():
                raise ApiError("validation_error")
            if not Account.objects.using(DB).filter(
                id=account_id, user_id=uid, kind="bank", archived_at__isnull=True
            ).exists():
                raise ApiError("account_not_found", 404)
            if card is None:
                card = cards.create(user_id=uid, client_id=key, account_id=account_id, label=label,
                                    masked_number=last4)
            elif card.archived_at is not None:
                raise ApiError("card_not_found", 404)
            else:
                card.account_id, card.label, card.masked_number = account_id, label, last4
                card.save(using=DB, update_fields=["account", "label", "masked_number"])
        return Response(_card_row(card))
