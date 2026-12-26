from django.db import migrations, models


def reload_rules(apps, schema_editor):
    from apps.calendar_data.loaders import load_occasions
    load_occasions(apps.get_model('calendar_data', 'Occasion'))


class Migration(migrations.Migration):
    dependencies = [('calendar_data', '0002_load_data')]
    operations = [
        migrations.AddField(model_name='occasion', name='recurrence', field=models.JSONField(default=dict, blank=True)),
        migrations.AddField(model_name='occasion', name='year_dates', field=models.JSONField(default=dict, blank=True)),
        migrations.RunPython(reload_rules, migrations.RunPython.noop),
    ]
