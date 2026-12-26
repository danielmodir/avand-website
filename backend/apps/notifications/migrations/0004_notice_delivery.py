from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("notifications", "0003_notices")]

    operations = [
        migrations.AddField(model_name="notice", name="popup", field=models.BooleanField(default=True)),
        migrations.AddField(model_name="notice", name="inbox", field=models.BooleanField(default=True)),
        migrations.AddField(model_name="notice", name="push", field=models.BooleanField(null=True, editable=False)),
    ]
