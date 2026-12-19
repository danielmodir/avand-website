from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [("finance", "0006_budget")]
    operations = [
        migrations.CreateModel(
            name="Debt",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("user_id", models.UUIDField()),
                ("client_id", models.CharField(max_length=80)),
                ("kind", models.CharField(choices=[("debt", "debt"), ("receivable", "receivable")], max_length=10)),
                ("person", models.CharField(max_length=100)),
                ("subject", models.CharField(max_length=160)),
                ("principal_toman", models.BigIntegerField()),
                ("due_date", models.DateField(blank=True, null=True)),
                ("remind", models.BooleanField(default=False)),
                ("friend_id", models.UUIDField(blank=True, null=True)),
            ],
            options={"constraints": [
                models.UniqueConstraint(fields=("user_id", "client_id"), name="finance_debt_request_once"),
                models.CheckConstraint(condition=models.Q(principal_toman__gt=0), name="finance_debt_positive_principal"),
            ]},
        ),
        migrations.CreateModel(
            name="DebtSettlement",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("debt", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="settlements", to="finance.debt")),
                ("transaction", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, to="finance.moneytransaction")),
            ],
        ),
    ]
