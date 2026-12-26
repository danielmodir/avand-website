"""Local benchmark server only. Never import into deployment startup."""
import os
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings.load_test"
import django
django.setup()
from django.core.management.commands.runserver import Command
from django.core.servers.basehttp import WSGIServer


class BenchmarkServer(WSGIServer):
    request_queue_size = 128


class BenchmarkCommand(Command):
    server_cls = BenchmarkServer


BenchmarkCommand().run_from_argv(["manage.py", "runserver", "127.0.0.1:8750", "--noreload", "--skip-checks"])
