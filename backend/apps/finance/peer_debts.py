"""Replayable social outbox consumer. Only the finance writes are atomic.

Social approval commits first; retries and reads repair an interrupted delivery.
The immutable approval survives unfriending. Existing debts and settlements
are never updated by replay.
"""
from django.db import transaction
from django.db.models import Q
from apps.social.models import AcceptedDebt
from .models import Debt, Wallet


def materialize(approval):
    with transaction.atomic(using="finance"):
        for owner in sorted([approval.sender, approval.recipient], key=str):
            Wallet.objects.using("finance").get_or_create(user_id=owner)
            Wallet.objects.using("finance").select_for_update().get(user_id=owner)
        for owner, peer, name, kind in (
            (approval.sender, approval.recipient, approval.recipient_name, "receivable"),
            (approval.recipient, approval.sender, approval.sender_name, "debt"),
        ):
            if approval.direction == "sender":
                kind = "debt" if kind == "receivable" else "receivable"
            Debt.objects.using("finance").get_or_create(
                user_id=owner, client_id="peer-" + str(approval.pk), defaults=dict(
                    kind=kind, person=name, friend_id=peer, subject=approval.subject,
                    principal_toman=approval.amount, due_date=approval.due_date, remind=False))


def reconcile(user):
    for approval in AcceptedDebt.objects.filter(Q(sender=user) | Q(recipient=user)).iterator():
        materialize(approval)
