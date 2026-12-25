import re
import zoneinfo
from datetime import date

from rest_framework import serializers

from .models import AppRelease, AuthSession, LegalDocument, Profile, UserModule, UserSettings
from .dashboard_preferences import validate_main_dashboard, validate_occasion_stars

CALENDARS = {"jalali", "gregorian", "hijri"}


class ConsentSerializer(serializers.Serializer):
    doc_type = serializers.ChoiceField(choices=LegalDocument.DocType.choices)
    version = serializers.IntegerField(min_value=1)


class SessionMetaSerializer(serializers.Serializer):
    platform = serializers.ChoiceField(choices=AuthSession.Platform.choices, required=False)
    device_name = serializers.CharField(max_length=100, required=False, allow_blank=True)


USERNAME_PATTERN = r"^[A-Za-z0-9_.]{3,30}$"


class RegisterSerializer(SessionMetaSerializer):
    """Create an account with an email, password and username."""
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(max_length=128, trim_whitespace=False)
    username = serializers.RegexField(USERNAME_PATTERN, max_length=30)
    gender = serializers.ChoiceField(choices=Profile.Gender.choices, required=False, allow_null=True)
    birth_date = serializers.DateField(required=False, allow_null=True)
    first_name = serializers.CharField(max_length=60, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=60, required=False, allow_blank=True)
    consents = ConsentSerializer(many=True, required=False)

    def validate_username(self, value):
        return value.lower()

    def validate_birth_date(self, value):
        today = date.today()
        if value is not None and (value > today or value.year < today.year - 120):
            raise serializers.ValidationError("invalid_date")
        return value


class LoginSerializer(SessionMetaSerializer):
    email = serializers.EmailField(max_length=254, required=False)
    username = serializers.RegexField(USERNAME_PATTERN, max_length=30, required=False)
    password = serializers.CharField(max_length=128, trim_whitespace=False)

    def validate(self, attrs):
        if ("email" in attrs) == ("username" in attrs):
            raise serializers.ValidationError({"username": "Provide either a username or an email address."})
        return attrs


class GoogleLoginSerializer(SessionMetaSerializer):
    id_token = serializers.CharField(max_length=4096)


class RefreshSerializer(serializers.Serializer):
    refresh_token = serializers.CharField(max_length=200)


class TokenSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=200)


class PasswordResetSerializer(TokenSerializer):
    password = serializers.CharField(max_length=128, trim_whitespace=False)


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(max_length=128, trim_whitespace=False, required=False, allow_blank=True)
    new_password = serializers.CharField(max_length=128, trim_whitespace=False)


class EmailSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)


class SessionSerializer(serializers.ModelSerializer):
    current = serializers.SerializerMethodField()

    class Meta:
        model = AuthSession
        fields = ["id", "device_name", "platform", "user_agent", "created_at", "last_used_at", "current"]

    def get_current(self, obj):
        current = self.context.get("current_session")
        return current is not None and obj.pk == current.pk


class ProfileSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)
    email_verified = serializers.SerializerMethodField()
    avatar_file_id = serializers.UUIDField(source="avatar_id", read_only=True)
    version = serializers.IntegerField(required=False)

    class Meta:
        model = Profile
        fields = [
            "first_name", "last_name", "username", "public_id", "phone", "gender", "birth_date",
            "avatar_file_id", "email", "email_verified", "version", "updated_at",
        ]
        read_only_fields = ["public_id", "updated_at"]

    def get_email_verified(self, obj):
        return obj.user.email_verified_at is not None

    def validate_username(self, value):
        return value.lower() if value else None

    # Gender can only be filled in when still empty (older accounts).
    def _set_once(self, field, value):
        current = getattr(self.instance, field, None) if self.instance else None
        if current not in (None, "") and value != current:
            raise serializers.ValidationError("locked")
        return value if value not in ("",) else current

    def validate_gender(self, value):
        return self._set_once("gender", value)

    def validate_birth_date(self, value):
        return RegisterSerializer.validate_birth_date(self, value) if value is not None else None

    def validate_phone(self, value):
        return value or None


class SettingsSerializer(serializers.ModelSerializer):
    calendars_enabled = serializers.ListField(child=serializers.ChoiceField(choices=sorted(CALENDARS)), allow_empty=False)
    version = serializers.IntegerField(required=False)

    class Meta:
        model = UserSettings
        exclude = ["user"]
        read_only_fields = ["updated_at"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["calendars_enabled"] = instance.calendars_enabled_list
        data["preferences"] = instance.effective_preferences
        return data

    def validate_preferences(self, value):
        """A partial object of known boolean switches, merged into what is
        stored, so a client can PATCH one switch without sending the rest."""
        if not isinstance(value, dict):
            raise serializers.ValidationError("Must be an object.")
        unknown = sorted(set(value) - set(UserSettings.PREFERENCE_DEFAULTS))
        if unknown:
            raise serializers.ValidationError(f"Unknown keys: {', '.join(unknown)}.")
        defaults = UserSettings.PREFERENCE_DEFAULTS
        for k, v in value.items():
            if k in ("task_categories", "habit_categories"):
                if not isinstance(v, list) or len(v) > 40 or any(
                    not isinstance(name, str) or not name.strip() or len(name) > 40 for name in v
                ) or len(set(v)) != len(v):
                    raise serializers.ValidationError("Invalid workspace categories.")
                continue
            if k == "setup_referral" and v not in ("", "telegram", "instagram", "friends", "sms", "google", "other"):
                raise serializers.ValidationError("Invalid referral source.")
            if k == "setup_age" and (not isinstance(v, str) or v and not re.fullmatch(r"[1-9][0-9]?|10[0-9]|110", v)):
                raise serializers.ValidationError("Invalid reported age.")
            if k == "setup_goals":
                allowed = {"occasions", "planning", "habits", "finance", "university", "period"}
                if not isinstance(v, str) or len(v) > 60 or v and (set(v.split(",")) - allowed or len(v.split(",")) != len(set(v.split(",")))):
                    raise serializers.ValidationError("Invalid workspace choices.")
            if k in ("setup_referral", "setup_age", "setup_goals"):
                continue
            if k == "period_calendar_mode":
                if v not in ("off", "desk", "always"):
                    raise serializers.ValidationError("Invalid calendar mode.")
                continue
            if k == "main_dashboard":
                validate_main_dashboard(v)
                continue
            if k == "occasion_stars":
                validate_occasion_stars(v)
                continue
            if k == "occasion_countdown_limit":
                if type(v) is not int or not 1 <= v <= 7:
                    raise serializers.ValidationError("occasion_countdown_limit: an integer from 1 to 7.")
                continue
            if k == "occasion_countdowns":
                if not isinstance(v, dict) or len(v) > 1000:
                    raise serializers.ValidationError("occasion_countdowns: at most 1000 countdowns.")
                for rule, title in v.items():
                    if not isinstance(rule, str) or len(rule) > 1200 or not re.fullmatch(r"(?:jalali|gregorian|hijri):(?:[1-9]|1[0-2]):(?:[1-9]|[12][0-9]|3[01]):[^\s|]{1,1100}", rule):
                        raise serializers.ValidationError("occasion_countdowns: invalid occasion key.")
                    if not isinstance(title, str) or not title.strip() or len(title) > 300:
                        raise serializers.ValidationError("occasion_countdowns: invalid title.")
                continue
            if k == "occasion_reminders":
                if not isinstance(v, dict) or len(v) > 1000:
                    raise serializers.ValidationError("occasion_reminders: at most 1000 occasion plans.")
                for rule, reminders in v.items():
                    if not isinstance(rule, str) or len(rule) > 1200 or not re.fullmatch(r"(?:jalali|gregorian|hijri):(?:[1-9]|1[0-2]):(?:[1-9]|[12][0-9]|3[01]):[^\s|]{1,1100}", rule):
                        raise serializers.ValidationError("occasion_reminders: invalid occasion key.")
                    if not isinstance(reminders, list) or len(reminders) > 10:
                        raise serializers.ValidationError("occasion_reminders: at most 10 reminders per occasion.")
                    ids = set()
                    for reminder in reminders:
                        required = {"id", "days_before", "time", "enabled"}
                        if not isinstance(reminder, dict) or not required <= reminder.keys() or reminder.keys() - (required | {"delivery"}):
                            raise serializers.ValidationError("occasion_reminders: invalid reminder.")
                        if "delivery" in reminder and reminder["delivery"] not in ("notification", "alarm"):
                            raise serializers.ValidationError("occasion_reminders: invalid delivery.")
                        rid = reminder["id"]
                        if not isinstance(rid, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", rid) or rid in ids:
                            raise serializers.ValidationError("occasion_reminders: invalid or repeated reminder id.")
                        ids.add(rid)
                        lead, clock, enabled = reminder["days_before"], reminder["time"], reminder["enabled"]
                        if type(lead) is not int or not 0 <= lead <= 56 or not isinstance(clock, str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", clock) or type(enabled) is not bool:
                            raise serializers.ValidationError("occasion_reminders: invalid lead, time or enabled flag.")
                continue
            if isinstance(defaults[k], str):
                if not isinstance(v, str) or not re.fullmatch(r"[a-z]{1,40}", v):
                    raise serializers.ValidationError(f"{k}: a short lowercase id.")
            elif not isinstance(v, bool):
                raise serializers.ValidationError("Every switch must be true or false.")
        merged = dict(self.instance.preferences or {}) if self.instance else {}
        merged.update(value)
        return merged

    def validate_item_colors(self, value):
        """{"task"|"habit"|"event": "#RRGGBB" or null}; nothing else."""
        if not isinstance(value, dict) or set(value) - {"task", "habit", "event"}:
            raise serializers.ValidationError("Only task, habit and event.")
        for v in value.values():
            if v is not None and not (isinstance(v, str) and re.fullmatch(r"#[0-9A-Fa-f]{6}", v)):
                raise serializers.ValidationError("Colors are #RRGGBB or null.")
        return {k: v for k, v in value.items() if v}

    def validate_timezone(self, value):
        if value not in zoneinfo.available_timezones():
            raise serializers.ValidationError("Unknown IANA timezone.")
        return value

    def validate(self, attrs):
        enabled = attrs.get("calendars_enabled", self.instance.calendars_enabled_list if self.instance else None)
        primary = attrs.get("calendar_primary", self.instance.calendar_primary if self.instance else None)
        if enabled is not None and primary not in enabled:
            raise serializers.ValidationError({"calendar_primary": "Must be one of the enabled calendars."})
        if "calendars_enabled" in attrs:
            attrs["calendars_enabled"] = ",".join(c for c in ("jalali", "gregorian", "hijri") if c in attrs["calendars_enabled"])
        return attrs


class UserModuleSerializer(serializers.ModelSerializer):
    key = serializers.CharField(source="module.key", read_only=True)
    kind = serializers.CharField(source="module.kind", read_only=True)
    name_fa = serializers.CharField(source="module.name_fa", read_only=True)
    name_en = serializers.CharField(source="module.name_en", read_only=True)

    class Meta:
        model = UserModule
        fields = ["key", "kind", "name_fa", "name_en", "enabled", "position", "data_purged_at", "version"]
        read_only_fields = ["data_purged_at", "version"]


class LegalDocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = LegalDocument
        fields = ["doc_type", "version", "lang", "title", "body", "published_at"]


class AppReleaseSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppRelease
        fields = ["platform", "version_name", "version_code", "download_url", "size_bytes", "sha256", "min_os", "changelog_fa", "changelog_en", "published_at"]
