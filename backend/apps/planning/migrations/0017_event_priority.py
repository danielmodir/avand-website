from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("planning", "0016_event_sticker_habit_priority_habit_sticker_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="event",
            name="priority",
            field=models.PositiveSmallIntegerField(default=4, validators=[MinValueValidator(1), MaxValueValidator(4)]),
        ),
    ]
