from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("planning", "0017_event_priority")]
    operations = [
        migrations.AddField(model_name="task", name="carry_over", field=models.BooleanField(default=False)),
    ]
