from django.core.management import BaseCommand

from apps.core.services.purge import purge_due_accounts


class Command(BaseCommand):
    help = "Retry incomplete account purges without a grace period (run regularly)."

    def handle(self, *args, **options):
        self.stdout.write(f"purged={purge_due_accounts()}")
