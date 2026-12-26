from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("finance", "0011_installmentpayment_installmentplan_and_more")]

    operations = [
        migrations.AddField(
            model_name="installmentplan",
            name="hidden",
            field=models.BooleanField(default=False),
        ),
    ]
