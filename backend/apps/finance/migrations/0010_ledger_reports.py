from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [("finance", "0009_recurring")]

    operations = [
        migrations.AddField(
            model_name="card", name="client_id", field=models.CharField(blank=True, max_length=80, null=True),
        ),
        migrations.AddConstraint(
            model_name="card",
            constraint=models.UniqueConstraint(fields=("user_id", "client_id"), name="finance_card_client_once"),
        ),
        migrations.CreateModel(
            name="TransactionCorrection",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("user_id", models.UUIDField()),
                ("client_id", models.CharField(max_length=80)),
                ("previous", models.JSONField()),
                ("replacement", models.JSONField()),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("transaction", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE,
                                                  to="finance.moneytransaction")),
            ],
            options={"constraints": [
                models.UniqueConstraint(fields=("user_id", "client_id"), name="finance_correction_client_once"),
            ]},
        ),
    ]
