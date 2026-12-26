from django.core.management.base import BaseCommand
from apps.core.google_calendar import sync
from apps.core.models import GoogleCalendarConnection


class Command(BaseCommand):
    help = 'Read connected primary calendars; schedule every 15 minutes.'

    def handle(self, *args, **options):
        for uid in GoogleCalendarConnection.objects.filter(user__status='active').values_list('user_id', flat=True).iterator():
            sync(uid)
