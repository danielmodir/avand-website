"""Owner-scoped financial records. All amounts are integer toman.

The wallet is the sum of account ledger balances; cards are references to an
account and never carry their own balance. There is no relation to core.User
because the core and finance databases are deliberately separate.
"""
from django.db import models
from django.db.models import Q


class Wallet(models.Model):
    """One lock row per owner serializes all account postings for exact totals."""
    user_id = models.UUIDField(unique=True)


class Account(models.Model):
    user_id = models.UUIDField(db_index=True)
    client_id = models.CharField(max_length=80, null=True, blank=True)
    name = models.CharField(max_length=100)
    kind = models.CharField(max_length=20, choices=[(x, x) for x in ("bank", "cash", "savings", "other")])
    color = models.CharField(max_length=32, blank=True)
    icon = models.CharField(max_length=40, blank=True)
    archived_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["user_id", "archived_at"])]
        constraints = [models.UniqueConstraint(fields=["user_id", "client_id"], name="finance_account_request_once")]


class Card(models.Model):
    user_id = models.UUIDField(db_index=True)
    client_id = models.CharField(max_length=80, null=True, blank=True)
    account = models.ForeignKey(Account, on_delete=models.PROTECT, related_name="cards")
    label = models.CharField(max_length=100)
    masked_number = models.CharField(max_length=32, blank=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user_id", "client_id"], name="finance_card_client_once")]


class Category(models.Model):
    user_id = models.UUIDField(db_index=True)
    client_id = models.CharField(max_length=80, null=True, blank=True)
    name = models.CharField(max_length=100)
    kind = models.CharField(max_length=10, choices=[("income", "income"), ("expense", "expense")])
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="children")
    color = models.CharField(max_length=32, blank=True)
    icon = models.CharField(max_length=40, blank=True)
    archived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user_id", "client_id"], name="finance_category_request_once")]


class Budget(models.Model):
    user_id = models.UUIDField()
    client_id = models.CharField(max_length=80)
    name = models.CharField(max_length=100)
    amount_toman = models.BigIntegerField()
    category = models.ForeignKey(Category, null=True, blank=True, on_delete=models.PROTECT)
    period = models.CharField(max_length=7, choices=[(p, p) for p in ("weekly", "monthly", "custom")])
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    rollover = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user_id", "client_id"], name="finance_budget_request_once"),
            models.CheckConstraint(condition=Q(amount_toman__gt=0), name="finance_budget_positive_amount"),
        ]


class MoneyTransaction(models.Model):
    user_id = models.UUIDField(db_index=True)
    request_id = models.CharField(max_length=80)
    payload_hash = models.CharField(max_length=64)
    kind = models.CharField(max_length=16, choices=[(x, x) for x in ("opening", "income", "expense", "transfer", "adjustment", "debt_payment", "debt_receipt")])
    amount_toman = models.BigIntegerField()
    occurred_at = models.DateTimeField()
    category = models.ForeignKey(Category, null=True, blank=True, on_delete=models.PROTECT)
    note = models.TextField(blank=True)
    source_id = models.CharField(max_length=120, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user_id", "request_id"], name="finance_request_once"),
            models.CheckConstraint(condition=Q(amount_toman__gt=0), name="finance_positive_amount"),
        ]
        indexes = [models.Index(fields=["user_id", "occurred_at"])]


class LedgerEntry(models.Model):
    user_id = models.UUIDField(db_index=True)
    transaction = models.ForeignKey(MoneyTransaction, on_delete=models.PROTECT, related_name="entries")
    account = models.ForeignKey(Account, on_delete=models.PROTECT, related_name="entries")
    amount_toman = models.BigIntegerField()  # signed: debit negative, credit positive

    class Meta:
        constraints = [models.CheckConstraint(condition=~Q(amount_toman=0), name="finance_nonzero_entry")]
        indexes = [models.Index(fields=["user_id", "account"])]


class Debt(models.Model):
    user_id = models.UUIDField()
    client_id = models.CharField(max_length=80)
    kind = models.CharField(max_length=10, choices=[(x, x) for x in ("debt", "receivable")])
    person = models.CharField(max_length=100)
    subject = models.CharField(max_length=160)
    principal_toman = models.BigIntegerField()
    due_date = models.DateField(null=True, blank=True)
    remind = models.BooleanField(default=False)
    friend_id = models.UUIDField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user_id", "client_id"], name="finance_debt_request_once"),
            models.CheckConstraint(condition=Q(principal_toman__gt=0), name="finance_debt_positive_principal"),
        ]


class DebtSettlement(models.Model):
    debt = models.ForeignKey(Debt, on_delete=models.CASCADE, related_name="settlements")
    transaction = models.OneToOneField(MoneyTransaction, on_delete=models.PROTECT)

class SavingsGoal(models.Model):
    user_id = models.UUIDField()
    client_id = models.CharField(max_length=80)
    name = models.CharField(max_length=100)
    target_toman = models.BigIntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user_id", "client_id"], name="finance_savings_goal_once"),
            models.CheckConstraint(condition=Q(target_toman__gt=0), name="finance_savings_target_positive"),
        ]


class SavingsMovement(models.Model):
    user_id = models.UUIDField()
    request_id = models.CharField(max_length=80)
    account = models.ForeignKey(Account, on_delete=models.PROTECT)
    source_goal = models.ForeignKey(SavingsGoal, null=True, on_delete=models.PROTECT, related_name="+")
    destination_goal = models.ForeignKey(SavingsGoal, null=True, on_delete=models.PROTECT, related_name="+")
    amount_toman = models.BigIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["user_id", "account"], name="finance_savings_owner_account")]
        constraints = [
            models.UniqueConstraint(fields=["user_id", "request_id"], name="finance_savings_movement_once"),
            models.CheckConstraint(condition=Q(amount_toman__gt=0), name="finance_savings_amount_positive"),
        ]

class Recurrence(models.Model):
    user_id = models.UUIDField()
    client_id = models.CharField(max_length=80)
    name = models.CharField(max_length=100)
    kind = models.CharField(max_length=7)
    amount_toman = models.BigIntegerField()
    account = models.ForeignKey(Account, on_delete=models.PROTECT)
    frequency = models.CharField(max_length=7)
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    reminder_time = models.CharField(max_length=5, blank=True)
    paused = models.BooleanField(default=False)
    revision = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user_id", "client_id"], name="finance_recurring_client_once"),
            models.CheckConstraint(condition=Q(amount_toman__gt=0), name="finance_recurring_positive"),
        ]


class RecurrenceOccurrence(models.Model):
    user_id = models.UUIDField(db_index=True)
    schedule = models.ForeignKey(Recurrence, on_delete=models.PROTECT)
    due_date = models.DateField()
    transaction = models.OneToOneField(MoneyTransaction, on_delete=models.PROTECT)
    linked = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["schedule", "due_date"], name="finance_recurring_due_once"),
        ]

class TransactionCorrection(models.Model):
    user_id = models.UUIDField()
    client_id = models.CharField(max_length=80)
    transaction = models.ForeignKey(MoneyTransaction, on_delete=models.CASCADE)
    previous = models.JSONField()
    replacement = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user_id", "client_id"], name="finance_correction_client_once"),
        ]


class InstallmentPlan(models.Model):
    user_id = models.UUIDField(db_index=True)
    client_id = models.CharField(max_length=80)
    name = models.CharField(max_length=100)
    total_toman = models.BigIntegerField()
    count = models.PositiveIntegerField()
    first_due_date = models.DateField()
    archived = models.BooleanField(default=False)
    hidden = models.BooleanField(default=False)
    revision = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user_id", "client_id"], name="finance_installment_plan_once")]


class InstallmentPayment(models.Model):
    user_id = models.UUIDField(db_index=True)
    plan = models.ForeignKey(InstallmentPlan, on_delete=models.PROTECT, related_name="payments")
    index = models.PositiveIntegerField()
    transaction = models.OneToOneField(MoneyTransaction, on_delete=models.PROTECT)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["plan", "index"], name="finance_installment_payment_once")]
