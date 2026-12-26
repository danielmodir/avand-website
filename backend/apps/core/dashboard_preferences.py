"""Bounded display preferences only; source records stay in their own modules."""
import re
from datetime import datetime

from rest_framework import serializers


def valid_iso(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})", value):
        return False
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).utcoffset() is not None
    except ValueError:
        return False


def validate_main_dashboard(value):
    def fail():
        raise serializers.ValidationError("main_dashboard: invalid display configuration.")

    if not isinstance(value, dict) or set(value) != {"schemaVersion", "onboardingCompleted", "widgets", "layouts", "updatedAt"}:
        fail()
    if type(value["schemaVersion"]) is not int or value["schemaVersion"] != 1 or type(value["onboardingCompleted"]) is not bool or not valid_iso(value["updatedAt"]):
        fail()
    widgets, layouts = value["widgets"], value["layouts"]
    if not isinstance(widgets, list) or len(widgets) > 13 or not isinstance(layouts, dict) or set(layouts) - {"shared", "mobile", "tablet", "desktop"}:
        fail()
    ids, types, widget_types = set(), set(), {}
    for widget in widgets:
        if not isinstance(widget, dict) or set(widget) != {"id", "type", "settings"}:
            fail()
        wid, kind, settings = widget["id"], widget["type"], widget["settings"]
        if not isinstance(wid, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", wid) or wid in ids or not isinstance(kind, str) or kind not in {f"W{n:02}" for n in range(1, 14)} or kind in types:
            fail()
        ids.add(wid)
        types.add(kind)
        widget_types[wid] = kind
        if not isinstance(settings, dict) or set(settings) - {"period", "range", "accountId", "hidden", "details", "collapsed"}:
            fail()
        for key, option in settings.items():
            if key == "period" and option not in ("daily", "weekly", "monthly"):
                fail()
            if key == "range" and option not in ("today", "tomorrow", "week", "month", "upcoming"):
                fail()
            if key == "accountId" and (not isinstance(option, str) or not re.fullmatch(r"[A-Za-z0-9_-]{0,64}", option)):
                fail()
            if key in ("hidden", "details", "collapsed") and type(option) is not bool:
                fail()
    for device, rows in layouts.items():
        # Older shared and desktop documents can still have six-column positions.
        columns = 6 if device in ("shared", "desktop") else 4
        if not isinstance(rows, list) or len(rows) > 13:
            fail()
        seen = set()
        for row in rows:
            if not isinstance(row, dict) or set(row) != {"id", "x", "y", "w", "h"}:
                fail()
            rid = row["id"]
            if not isinstance(rid, str) or rid not in ids or rid in seen:
                fail()
            seen.add(rid)
            if any(type(row[k]) is not int for k in ("x", "y", "w", "h")) or not 0 <= row["x"] < columns or not 0 <= row["y"] <= 1000 or row["x"] + row["w"] > columns:
                fail()
            width, height = row["w"], row["h"]
            kind = widget_types[rid]
            if ((kind in ("W05", "W07") and 2 <= width <= 4 and 2 <= height <= 4)
                    or (kind == "W08" and (width, height) == (3, 2))):
                if row["x"] + width > 4:
                    fail()
                continue
            wide = {1: {"W01", "W02", "W03", "W04", "W05", "W07", "W09", "W10"},
                    2: {"W08", "W12", "W13"}, 4: {"W04", "W05", "W07"}}
            if width == 4:
                if row["x"] != 0 or kind not in wide.get(height, ()):
                    fail()
            elif ((width, height) not in ((1, 1), (2, 1), (2, 2))
                    or (width == 1 and kind == "W10") or (height == 2 and kind == "W09")
                    or (kind == "W13" and (width, height) == (2, 1))):
                fail()
    return value


def validate_occasion_stars(value):
    if not isinstance(value, dict) or len(value) > 1000:
        raise serializers.ValidationError("occasion_stars: at most 1000 occasions.")
    for key, star in value.items():
        if not isinstance(key, str) or len(key) > 1200 or not re.fullmatch(r"(?:jalali|gregorian|hijri):(?:[1-9]|1[0-2]):(?:[1-9]|[12][0-9]|3[01]):[^\s|]{1,1100}", key):
            raise serializers.ValidationError("occasion_stars: invalid occasion key.")
        # Older local exports may have just a title. Preserve it without inventing a time.
        if isinstance(star, str):
            title = star
        elif isinstance(star, dict) and set(star) == {"title", "starredAt"} and valid_iso(star["starredAt"]):
            title = star["title"]
        else:
            raise serializers.ValidationError("occasion_stars: invalid star.")
        if not isinstance(title, str) or not title.strip() or len(title) > 300:
            raise serializers.ValidationError("occasion_stars: invalid title.")
    return value
