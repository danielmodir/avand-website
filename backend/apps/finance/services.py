"""Atomic posting boundary for actual money movements."""
import hashlib
import json

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from .models import Account, Budget, Card, Category, Debt, LedgerEntry, MoneyTransaction, Wallet

DB = "finance"
KINDS = {"opening", "income", "expense", "transfer"}
MAX_TOMAN = 9_000_000_000_000_000  # exact in every supported JavaScript Number


class LedgerError(ValueError):
    pass


def account_balance(user_id, account_id):
    if not Account.objects.using(DB).filter(id=account_id, user_id=user_id).exists():
        raise LedgerError("account_not_found")
    return LedgerEntry.objects.using(DB).filter(user_id=user_id, account_id=account_id).aggregate(
        balance=Sum("amount_toman")
    )["balance"] or 0


def post_transaction(user_id, kind, amount_toman, account_id, request_id, *, destination_id=None,
                     category_id=None, note="", source_id="", occurred_at=None, settlement=False):
    """Post exactly once. Retry with the same request returns the existing row.

    Adjustments use a positive amount and a caller-selected direction through
    kind=opening/income/expense; a signed adjustment API will be added with its
    UI. Debt obligations and saving allocations cannot post through this path.
    """
    if kind not in ({"debt_payment", "debt_receipt"} if settlement else KINDS):
        raise LedgerError("unsupported_kind")
    if type(amount_toman) is not int or not 0 < amount_toman <= MAX_TOMAN:
        raise LedgerError("invalid_amount")
    if not isinstance(request_id, str) or not 1 <= len(request_id) <= 80:
        raise LedgerError("invalid_request_id")
    if kind == "transfer" and (destination_id is None or destination_id == account_id):
        raise LedgerError("invalid_transfer")
    if kind != "transfer" and destination_id is not None:
        raise LedgerError("unexpected_destination")
    payload = [kind, amount_toman, account_id, destination_id, category_id, note, source_id,
               occurred_at.isoformat() if occurred_at else None]
    digest = hashlib.sha256(json.dumps(payload, ensure_ascii=False, default=str).encode()).hexdigest()
    occurred_at = occurred_at or timezone.now()
    with transaction.atomic(using=DB):
        Wallet.objects.using(DB).get_or_create(user_id=user_id)
        Wallet.objects.using(DB).select_for_update().get(user_id=user_id)
        existing = MoneyTransaction.objects.using(DB).filter(user_id=user_id, request_id=request_id).first()
        if existing:
            if existing.payload_hash != digest:
                raise LedgerError("request_conflict")
            return existing
        account_ids = [account_id] + ([destination_id] if destination_id is not None else [])
        accounts = list(Account.objects.using(DB).select_for_update().filter(
            id__in=account_ids, user_id=user_id, archived_at__isnull=True
        ).order_by("id"))
        if len(accounts) != len(account_ids):
            raise LedgerError("account_not_found")
        deltas = {account_id: -amount_toman if kind in {"expense", "transfer", "debt_payment"} else amount_toman}
        if destination_id is not None:
            deltas[destination_id] = amount_toman
        balances = dict(LedgerEntry.objects.using(DB).filter(user_id=user_id, account_id__in=account_ids)
                        .values("account_id").annotate(balance=Sum("amount_toman"))
                        .values_list("account_id", "balance"))
        if any(delta < 0 and (balances.get(aid) or 0) + delta < 0 for aid, delta in deltas.items()):
            raise LedgerError("financeInsufficientFunds")
        if any(abs((balances.get(aid) or 0) + delta) > MAX_TOMAN for aid, delta in deltas.items()):
            raise LedgerError("balance_limit")
        wallet_balance = LedgerEntry.objects.using(DB).filter(user_id=user_id).aggregate(total=Sum("amount_toman"))["total"] or 0
        if abs(wallet_balance + sum(deltas.values())) > MAX_TOMAN:
            raise LedgerError("balance_limit")
        if category_id is not None:
            if kind not in {"income", "expense"} or not Category.objects.using(DB).filter(
                id=category_id, user_id=user_id, kind=kind, archived_at__isnull=True
            ).exists():
                raise LedgerError("category_not_found")
        try:
            with transaction.atomic(using=DB):
                row = MoneyTransaction.objects.using(DB).create(
                    user_id=user_id, request_id=request_id, payload_hash=digest,
                    kind=kind, amount_toman=amount_toman, occurred_at=occurred_at,
                    category_id=category_id, note=note, source_id=source_id,
                )
                LedgerEntry.objects.using(DB).create(
                    user_id=user_id, transaction=row, account_id=account_id,
                    amount_toman=deltas[account_id],
                )
                if kind == "transfer":
                    LedgerEntry.objects.using(DB).create(
                        user_id=user_id, transaction=row, account_id=destination_id,
                        amount_toman=amount_toman,
                    )
                return row
        except IntegrityError:
            # Concurrent duplicate request: the winner is visible after the
            # inner savepoint rolls back. The outer transaction stays valid.
            existing = MoneyTransaction.objects.using(DB).get(user_id=user_id, request_id=request_id)
            if existing.payload_hash != digest:
                raise LedgerError("request_conflict")
            return existing


def update_transaction(user_id, request_id, amount_toman, note, occurred_at, expected):
    """Edit under the wallet lock; compare snapshots so retries cannot apply twice."""
    from .models import DebtSettlement, InstallmentPayment, RecurrenceOccurrence

    if type(amount_toman) is not int or not 0 < amount_toman <= MAX_TOMAN:
        raise LedgerError("invalid_amount")
    if not isinstance(expected, dict) or set(expected) != {"amount_toman", "note", "occurred_at"}:
        raise LedgerError("validation_error")
    from django.utils.dateparse import parse_datetime
    try:
        before_date = parse_datetime(expected["occurred_at"])
        if before_date is None or timezone.is_naive(before_date):
            raise ValueError()
    except (TypeError, ValueError):
        raise LedgerError("validation_error")
    if type(expected["amount_toman"]) is not int or not isinstance(expected["note"], str) or len(expected["note"]) > 2000:
        raise LedgerError("validation_error")
    with transaction.atomic(using=DB):
        Wallet.objects.using(DB).get_or_create(user_id=user_id)
        Wallet.objects.using(DB).select_for_update().get(user_id=user_id)
        row = MoneyTransaction.objects.using(DB).filter(user_id=user_id, request_id=request_id).first()
        if row is None:
            raise LedgerError("transaction_not_found")
        current = (row.amount_toman, row.note, int(row.occurred_at.timestamp()))
        desired = (amount_toman, note, int(occurred_at.timestamp()))
        if current == desired:
            return row
        if current != (expected["amount_toman"], expected["note"], int(before_date.timestamp())):
            raise LedgerError("request_conflict")
        if amount_toman != row.amount_toman:
            linked = any(model.objects.using(DB).filter(transaction=row).exists()
                         for model in (DebtSettlement, InstallmentPayment, RecurrenceOccurrence))
            if linked or row.kind not in {"income", "expense"} or row.source_id.startswith(("debt:", "installment:", "recurrence:")):
                raise LedgerError("validation_error")
            entries = list(LedgerEntry.objects.using(DB).filter(user_id=user_id, transaction=row))
            if len(entries) != 1:
                raise LedgerError("validation_error")
            entry = entries[0]
            if not Account.objects.using(DB).filter(id=entry.account_id, user_id=user_id, archived_at__isnull=True).exists():
                raise LedgerError("account_not_found")
            new_amount = -amount_toman if row.kind == "expense" else amount_toman
            delta = new_amount - entry.amount_toman
            balance = account_balance(user_id, entry.account_id) + delta
            if balance < 0:
                raise LedgerError("financeInsufficientFunds")
            total = LedgerEntry.objects.using(DB).filter(user_id=user_id).aggregate(value=Sum("amount_toman"))["value"] or 0
            if balance > MAX_TOMAN or abs(total + delta) > MAX_TOMAN:
                raise LedgerError("balance_limit")
            entry.amount_toman = new_amount
            entry.save(using=DB, update_fields=["amount_toman"])
        row.amount_toman, row.note, row.occurred_at = amount_toman, note, occurred_at
        # Preserve the creation payload hash for a delayed retry of the original post.
        row.save(using=DB, update_fields=["amount_toman", "note", "occurred_at"])
        return row


def delete_transaction(user_id, request_id):
    from .models import DebtSettlement, InstallmentPayment, RecurrenceOccurrence

    with transaction.atomic(using=DB):
        Wallet.objects.using(DB).get_or_create(user_id=user_id)
        Wallet.objects.using(DB).select_for_update().get(user_id=user_id)
        row = MoneyTransaction.objects.using(DB).filter(user_id=user_id, request_id=request_id).first()
        if row is None:
            return
        entries = list(LedgerEntry.objects.using(DB).filter(user_id=user_id, transaction=row))
        for entry in entries:
            balance = account_balance(user_id, entry.account_id) - entry.amount_toman
            if balance < 0:
                raise LedgerError("financeInsufficientFunds")
            if balance > MAX_TOMAN:
                raise LedgerError("balance_limit")
        total = LedgerEntry.objects.using(DB).filter(user_id=user_id).aggregate(value=Sum("amount_toman"))["value"] or 0
        if abs(total - sum(entry.amount_toman for entry in entries)) > MAX_TOMAN:
            raise LedgerError("balance_limit")
        DebtSettlement.objects.using(DB).filter(transaction=row).delete()
        InstallmentPayment.objects.using(DB).filter(user_id=user_id, transaction=row).delete()
        RecurrenceOccurrence.objects.using(DB).filter(user_id=user_id, transaction=row).delete()
        LedgerEntry.objects.using(DB).filter(user_id=user_id, transaction=row).delete()
        row.delete(using=DB)


def purge_user(user_id):
    from .models import SavingsGoal, SavingsMovement, Recurrence, RecurrenceOccurrence, InstallmentPlan, InstallmentPayment

    with transaction.atomic(using=DB):
        InstallmentPayment.objects.using(DB).filter(user_id=user_id).delete()
        InstallmentPlan.objects.using(DB).filter(user_id=user_id).delete()
        RecurrenceOccurrence.objects.using(DB).filter(user_id=user_id).delete()
        Recurrence.objects.using(DB).filter(user_id=user_id).delete()
        SavingsMovement.objects.using(DB).filter(user_id=user_id).delete()
        SavingsGoal.objects.using(DB).filter(user_id=user_id).delete()
        Debt.objects.using(DB).filter(user_id=user_id).delete()
        LedgerEntry.objects.using(DB).filter(user_id=user_id).delete()
        MoneyTransaction.objects.using(DB).filter(user_id=user_id).delete()
        Budget.objects.using(DB).filter(user_id=user_id).delete()
        Card.objects.using(DB).filter(user_id=user_id).delete()
        Category.objects.using(DB).filter(user_id=user_id).delete()
        Account.objects.using(DB).filter(user_id=user_id).delete()
        Wallet.objects.using(DB).filter(user_id=user_id).delete()
