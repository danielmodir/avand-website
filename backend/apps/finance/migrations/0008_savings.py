import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("finance", "0007_debts")]

    operations = [
        migrations.CreateModel(
            name="SavingsGoal",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("user_id", models.UUIDField()),
                ("client_id", models.CharField(max_length=80)),
                ("name", models.CharField(max_length=100)),
                ("target_toman", models.BigIntegerField()),
            ],
            options={"constraints": [
                models.UniqueConstraint(fields=("user_id", "client_id"), name="finance_savings_goal_once"),
                models.CheckConstraint(condition=models.Q(target_toman__gt=0), name="finance_savings_target_positive"),
            ]},
        ),
        migrations.CreateModel(
            name="SavingsMovement",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("user_id", models.UUIDField()),
                ("request_id", models.CharField(max_length=80)),
                ("amount_toman", models.BigIntegerField()),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("account", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, to="finance.account")),
                ("source_goal", models.ForeignKey(null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="finance.savingsgoal")),
                ("destination_goal", models.ForeignKey(null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="finance.savingsgoal")),
            ],
            options={
                "indexes": [models.Index(fields=["user_id", "account"], name="finance_savings_owner_account")],
                "constraints": [
                    models.UniqueConstraint(fields=("user_id", "request_id"), name="finance_savings_movement_once"),
                    models.CheckConstraint(condition=models.Q(amount_toman__gt=0), name="finance_savings_amount_positive"),
                ],
            },
        ),
    ]
