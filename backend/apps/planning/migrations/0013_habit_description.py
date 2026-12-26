from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("planning", "0012_habit_goal")]

    operations = [
        migrations.AddField(
            model_name="habit",
            name="description",
            field=models.TextField(blank=True),
        ),
    ]
