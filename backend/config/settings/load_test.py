"""Isolated loopback benchmark settings. Never deploy this profile."""
from .local import *  # noqa: F401,F403
from .base import BASE_DIR, MODULE_DATABASES

DEBUG = False
ALLOWED_HOSTS = ["127.0.0.1", "localhost", "[::1]"]
LOAD_DATABASES = BASE_DIR.parent / "dist" / "load-test-db"
LOAD_DATABASES.mkdir(parents=True, exist_ok=True)
DATABASES = {alias: {"ENGINE": "django.db.backends.sqlite3", "NAME": str(LOAD_DATABASES / f"{alias}.sqlite3"), "CONN_MAX_AGE": 0} for alias in MODULE_DATABASES}
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
EMAIL_SEND_ON_QUEUE = False
# This measures endpoint/cache throughput, not production rate-limit capacity.
REST_FRAMEWORK = {**REST_FRAMEWORK, "DEFAULT_THROTTLE_CLASSES": []}
