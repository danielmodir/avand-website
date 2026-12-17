"""Validation for planning writes. The database check constraints repeat
the single-row rules as a last line of defense; rules that look at other
rows (ownership, subtask depth, photo limit) live only here."""
import re

from rest_framework import serializers

from apps.common.exceptions import ApiError

from .models import Category, Event, Habit, HabitLog, Task, TaskOccurrence

COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
RECURRENCE_FIELDS = ["rec_mode", "rec_interval", "rec_weekdays", "rec_until", "rec_anchor", "rec_calendar"]
REPEAT_KINDS = ("interval", "weekdays", "monthly", "yearly")
REMINDER_FIELDS = ["reminder_delivery", "reminder_type", "reminder_time", "reminder_every_hours", "reminder_text", "reminder_lead_minutes", "reminder_every_minutes", "reminder_window_end"]
SYNC_FIELDS = ["id", "version", "created_at", "updated_at", "deleted_at"]
READ_ONLY = ["id", "created_at", "updated_at", "deleted_at"]


def validate_attachment_photos(value):
    import base64
    for data in value:
        if not re.fullmatch(r"data:(?:image/(?:jpeg|png|webp)|application/(?:pdf|octet-stream|msword|vnd\.[A-Za-z0-9.+-]+));(?:name=[^;,\s]+;)?base64,[A-Za-z0-9+/=\r\n]+", data):
            raise serializers.ValidationError("invalid_attachment")
        try:
            raw = base64.b64decode(data.split(",", 1)[1], validate=True)
        except ValueError:
            raise serializers.ValidationError("invalid_attachment")
        if len(raw) > 3 * 1024 * 1024:
            raise serializers.ValidationError("file_too_large")
    return value


def validate_item_decoration(value):
    if "sticker" in value and value["sticker"] not in ("", "cake", "book", "star", "heart", "gift", "work", "music", "leaf"):
        raise ApiError("invalid_sticker")
    if "priority" in value and (type(value["priority"]) is not int or not 1 <= value["priority"] <= 4):
        raise ApiError("invalid_priority")


def merged(attrs, instance, field, default=None):
    if field in attrs:
        return attrs[field]
    return getattr(instance, field, default) if instance is not None else default


class OwnedSerializer(serializers.ModelSerializer):
    """Adds `version` (required on update) and checks that referenced
    categories belong to the same user."""

    version = serializers.IntegerField(required=False)

    @property
    def user_id(self):
        return self.context["user_id"]

    def validate_category(self, category):
        if category is not None and (category.user_id != self.user_id or category.deleted_at is not None):
            raise ApiError("category_not_found", 400)
        return category

    def check_schedule(self, attrs, kinds=("none",) + REPEAT_KINDS):
        inst = self.instance
        start, end = merged(attrs, inst, "start_date"), merged(attrs, inst, "end_date")
        if start and end and end < start:
            raise ApiError("end_before_start")
        mode = merged(attrs, inst, "rec_mode", "none")
        if mode not in kinds:
            raise ApiError("invalid_recurrence")
        if mode == "weekdays" and not merged(attrs, inst, "rec_weekdays", 0):
            raise ApiError("weekdays_required")
        # Every N days up to a month, months up to a year, years up to 10.
        limit = {"interval": 30, "monthly": 12, "yearly": 10}.get(mode)
        if limit and not 1 <= (merged(attrs, inst, "rec_interval", 1) or 1) <= limit:
            raise ApiError("invalid_rec_interval")
        if mode in ("monthly", "yearly") and not merged(attrs, inst, "rec_anchor"):
            raise ApiError("rec_anchor_required")
        until = merged(attrs, inst, "rec_until")
        if until and (mode == "none" or (start and until < start)):
            raise ApiError("invalid_rec_until")
        rtype = merged(attrs, inst, "reminder_type", "none")
        if rtype in ("at_time", "repeating") and not merged(attrs, inst, "reminder_time"):
            raise ApiError("reminder_time_required")
        window_end = merged(attrs, inst, "reminder_window_end")
        if rtype == "repeating":
            if window_end is not None:
                if (window_end == merged(attrs, inst, "reminder_time")
                        or window_end.second or window_end.microsecond
                        or merged(attrs, inst, "reminder_time").second or merged(attrs, inst, "reminder_time").microsecond
                        or not 1 <= (merged(attrs, inst, "reminder_every_minutes") or 0) <= 1440):
                    raise ApiError("reminder_window_invalid")
            elif not 1 <= (merged(attrs, inst, "reminder_every_hours") or 0) <= 24:
                raise ApiError("reminder_every_hours_invalid")
        else:
            attrs["reminder_window_end"] = None
        if rtype == "countdown" and not (15 <= (merged(attrs, inst, "reminder_lead_minutes") or 0) <= 10080
                                         and 15 <= (merged(attrs, inst, "reminder_every_minutes") or 0) <= 1440):
            raise ApiError("reminder_countdown_invalid")


class CategorySerializer(OwnedSerializer):
    class Meta:
        model = Category
        fields = SYNC_FIELDS + ["name", "color", "sort_order"]
        read_only_fields = READ_ONLY

    def validate_color(self, value):
        if value and not COLOR_RE.match(value):
            raise serializers.ValidationError("#RRGGBB")
        return value

    def validate_name(self, value):
        value = value.strip()
        clash = Category.objects.filter(user_id=self.user_id, name=value, deleted_at__isnull=True)
        if self.instance is not None:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise ApiError("category_name_taken", 409)
        return value


class TaskSerializer(OwnedSerializer):
    parent_id = serializers.UUIDField(required=False, allow_null=True)
    category_id = serializers.PrimaryKeyRelatedField(source="category", queryset=Category.objects.all(), required=False, allow_null=True)
    origin_task_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = Task
        fields = SYNC_FIELDS + ["parent_id", "category_id", "title", "description", "sticker", "priority", "pinned", "sort_order", "start_date", "end_date",
                                "start_time", "end_time"] \
            + RECURRENCE_FIELDS + REMINDER_FIELDS + ["reminder_date", "origin_task_id", "origin_date"]
        read_only_fields = READ_ONLY

    def validate_category_id(self, category):
        return self.validate_category(category)

    def validate(self, attrs):
        self.check_schedule(attrs)
        if merged(attrs, self.instance, "reminder_type") == "before_start":
            raise ApiError("invalid_reminder_type")
        # A one-time task's reminder on a later day of its range.
        reminder_date = merged(attrs, self.instance, "reminder_date")
        if reminder_date is not None:
            end_date = merged(attrs, self.instance, "end_date")
            if (merged(attrs, self.instance, "reminder_type") != "at_time" or merged(attrs, self.instance, "rec_mode", "none") != "none"
                    or end_date is None or not merged(attrs, self.instance, "start_date") < reminder_date <= end_date):
                raise ApiError("invalid_reminder_date")
        if merged(attrs, self.instance, "reminder_type") == "countdown" and merged(attrs, self.instance, "start_time") is None:
            raise ApiError("start_time_required")
        # Same day: the end time can't come before the start time.
        start_time, end_time = merged(attrs, self.instance, "start_time"), merged(attrs, self.instance, "end_time")
        if start_time is not None and end_time is not None and not merged(attrs, self.instance, "end_date") and end_time <= start_time:
            raise ApiError("end_before_start")

        parent_id = merged(attrs, self.instance, "parent_id")
        if parent_id is not None:
            if self.instance is not None and parent_id == self.instance.pk:
                raise ApiError("task.subtask_depth")
            parent = Task.objects.filter(pk=parent_id, user_id=self.user_id, deleted_at__isnull=True).first()
            if parent is None:
                raise ApiError("task.parent_not_found")
            siblings = Task.objects.filter(parent_id=parent_id, deleted_at__isnull=True)
            if self.instance is not None:
                siblings = siblings.exclude(pk=self.instance.pk)
            if siblings.count() >= 10:
                raise ApiError("task.subtask_limit")
            if parent.parent_id is not None:
                raise ApiError("task.subtask_depth")  # one level only
            if self.instance is not None and Task.objects.filter(parent_id=self.instance.pk, deleted_at__isnull=True).exists():
                raise ApiError("task.subtask_depth")  # a task with subtasks can't become one
            if merged(attrs, self.instance, "rec_mode", "none") != "none":
                raise ApiError("task.subtask_recurring")
        origin = attrs.get("origin_task_id")
        if origin and not Task.objects.filter(pk=origin, user_id=self.user_id).exists():
            raise ApiError("task.origin_not_found")
        return attrs


class HabitSerializer(OwnedSerializer):
    validate_photos = staticmethod(validate_attachment_photos)
    photos = serializers.ListField(child=serializers.CharField(max_length=4200000), max_length=3, required=False)
    category_id = serializers.PrimaryKeyRelatedField(source="category", queryset=Category.objects.all(), required=False, allow_null=True)

    class Meta:
        model = Habit
        fields = SYNC_FIELDS + ["category_id", "title", "description", "photos", "sticker", "priority", "start_date", "end_date", "sort_order", "tracker", "goal", "subhabits"] + RECURRENCE_FIELDS + REMINDER_FIELDS
        read_only_fields = READ_ONLY

    def validate_category_id(self, category):
        return self.validate_category(category)

    def validate_goal(self, value):
        if value is None:
            return None
        if not isinstance(value, dict) or set(value) != {"period", "target"}:
            raise ApiError("invalid_habit_goal")
        limits = {"daily": 1, "weekly": 7, "monthly": 31}
        period, target = value["period"], value["target"]
        if period not in limits or type(target) is not int or not 1 <= target <= limits[period]:
            raise ApiError("invalid_habit_goal")
        return {"period": period, "target": target}

    def validate_subhabits(self, value):
        from datetime import date
        if not isinstance(value, list) or len(value) > 10:
            raise ApiError("invalid_subhabits")
        seen = set()
        for row in value:
            if not isinstance(row, dict) or set(row) != {"id", "title", "completedDates"}:
                raise ApiError("invalid_subhabits")
            if not isinstance(row["id"], str) or not 1 <= len(row["id"]) <= 80 or row["id"] in seen:
                raise ApiError("invalid_subhabits")
            if not isinstance(row["title"], str) or not row["title"].strip() or len(row["title"]) > 300:
                raise ApiError("invalid_subhabits")
            if not isinstance(row["completedDates"], list) or len(row["completedDates"]) > 5000:
                raise ApiError("invalid_subhabits")
            try:
                for key in row["completedDates"]:
                    if not isinstance(key, str) or len(key) != 10 or date.fromisoformat(key).isoformat() != key:
                        raise ValueError()
            except (TypeError, ValueError):
                raise ApiError("invalid_subhabits")
            seen.add(row["id"])
        return value

    def validate_tracker(self, t):
        """None, a counter (target 1-999 or none) or a timer (up, or down from 1-600 minutes)."""
        if t is None:
            return None
        if not isinstance(t, dict):
            raise ApiError("invalid_tracker")
        if t.get("kind") == "counter":
            target = t.get("target")
            if target is not None and not (isinstance(target, int) and 1 <= target <= 999):
                raise ApiError("invalid_tracker")
            return {"kind": "counter", "target": target}
        if t.get("kind") == "timer" and t.get("mode") in ("up", "down"):
            minutes = t.get("minutes")
            if t["mode"] == "down" and not (isinstance(minutes, int) and 1 <= minutes <= 600):
                raise ApiError("invalid_tracker")
            return {"kind": "timer", "mode": t["mode"], "minutes": minutes if t["mode"] == "down" else None}
        raise ApiError("invalid_tracker")

    def validate(self, attrs):
        if self.instance is None and "rec_mode" not in attrs:
            attrs["rec_mode"] = "interval"
        self.check_schedule(attrs, kinds=REPEAT_KINDS)
        if merged(attrs, self.instance, "reminder_type") in ("before_start", "countdown"):
            raise ApiError("invalid_reminder_type")
        return attrs


class EventSerializer(OwnedSerializer):
    validate_photos = staticmethod(validate_attachment_photos)
    photos = serializers.ListField(child=serializers.CharField(max_length=4200000), max_length=3, required=False)
    category_id = serializers.PrimaryKeyRelatedField(source="category", queryset=Category.objects.all(), required=False, allow_null=True)
    origin_event_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = Event
        fields = SYNC_FIELDS + ["category_id", "title", "description", "photos", "sticker", "show_in_planning", "show_in_occasions", "location", "meeting_url", "start_date", "end_date", "all_day", "start_time", "end_time"] \
            + RECURRENCE_FIELDS + REMINDER_FIELDS + ["reminder_minutes_before", "kind", "color", "origin_event_id", "origin_date"]
        read_only_fields = READ_ONLY

    def validate_category_id(self, category):
        return self.validate_category(category)

    def validate_meeting_url(self, value):
        if value and not value.lower().startswith(("https://", "http://")):
            raise ApiError("invalid_meeting_url")
        return value

    def validate(self, attrs):
        self.check_schedule(attrs)
        inst = self.instance
        all_day = merged(attrs, inst, "all_day", True)
        start_time, end_time = merged(attrs, inst, "start_time"), merged(attrs, inst, "end_time")
        if all_day:
            attrs["start_time"] = attrs["end_time"] = None
        elif start_time is None:
            raise ApiError("start_time_required")
        elif end_time is not None and not merged(attrs, inst, "end_date") and end_time <= start_time:
            raise ApiError("end_before_start")
        if merged(attrs, inst, "reminder_type") == "before_start":
            minutes = merged(attrs, inst, "reminder_minutes_before")
            if all_day or minutes is None or minutes > 10080:
                raise ApiError("invalid_reminder_minutes")
        if merged(attrs, inst, "reminder_type") == "countdown" and all_day:
            raise ApiError("start_time_required")
        origin = attrs.get("origin_event_id")
        if origin and not Event.objects.filter(pk=origin, user_id=self.user_id).exists():
            raise ApiError("event.origin_not_found")
        return attrs


class OccurrenceSerializer(serializers.ModelSerializer):
    task_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = TaskOccurrence
        fields = ["task_id", "occurrence_date", "status", "completed_at", "version", "updated_at"]


class HabitLogSerializer(serializers.ModelSerializer):
    habit_id = serializers.UUIDField(read_only=True)

    class Meta:
        model = HabitLog
        fields = ["habit_id", "log_date", "status", "value", "version", "updated_at"]


class StatusSerializer(serializers.Serializer):
    status = serializers.CharField(max_length=10)
    version = serializers.IntegerField(required=False)
