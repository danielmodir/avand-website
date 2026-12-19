import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("finance", "0008_savings")]

    operations = [
        migrations.CreateModel(
            name="Recurrence",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("user_id", models.UUIDField()),
                ("client_id", models.CharField(max_length=80)),
                ("name", models.CharField(max_length=100)),
                ("kind", models.CharField(max_length=7)),
                ("amount_toman", models.BigIntegerField()),
                ("frequency", models.CharField(max_length=7)),
                ("start_date", models.DateField()),
                ("end_date", models.DateField(blank=True, null=True)),
                ("reminder_time", models.CharField(blank=True, max_length=5)),
                ("paused", models.BooleanField(default=False)),
                ("revision", models.PositiveIntegerField(default=0)),
                ("account", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="finance.account")),
            ],
            options={"constraints": [
                models.UniqueConstraint(fields=("user_id", "client_id"), name="finance_recurring_client_once"),
                models.CheckConstraint(condition=models.Q(amount_toman__gt=0), name="finance_recurring_positive"),
            ]},
        ),
        migrations.CreateModel(
            name="RecurrenceOccurrence",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("user_id", models.UUIDField(db_index=True)),
                ("due_date", models.DateField()),
                ("linked", models.BooleanField(default=False)),
                ("schedule", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="finance.recurrence")),
                ("transaction", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, to="finance.moneytransaction")),
            ],
            options={"constraints": [
                models.UniqueConstraint(fields=("schedule", "due_date"), name="finance_recurring_due_once"),
            ]},
        ),
    ]
