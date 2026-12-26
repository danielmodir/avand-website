"""Turns yearly occasion definitions into the real dates of a Jalali year."""
from collections import defaultdict
from datetime import timedelta

from django.core.cache import cache

from .conversions import HijriCalendar, gregorian_to_jalali, jalali_year_range
from .models import HijriMonthStart, Occasion

CACHE_SECONDS = 600


def resolve_recurrence(recurrence, year_dates, year, month, days):
    """Resolve in the rule's own calendar; days are (date, month, day, estimated)."""
    kind = recurrence.get("kind")
    candidates = [row for row in days if row[1] == month]
    if kind in ("nth-weekday", "last-weekday"):
        weekday = recurrence.get("weekday")
        if type(weekday) is not int or not 0 <= weekday <= 6:
            return None
        candidates = [row for row in candidates if (row[0].weekday() + 1) % 7 == weekday]
        if kind == "last-weekday":
            return candidates[-1] if candidates else None
        nth = recurrence.get("nth")
        return candidates[nth - 1] if type(nth) is int and 1 <= nth <= 5 and len(candidates) >= nth else None
    if kind == "month-end":
        return candidates[-1] if candidates else None
    if kind == "nth-day-of-year":
        nth = recurrence.get("nth")
        # A partial boundary year must never masquerade as an ordinal index.
        if not days or days[0][1:3] != (1, 1):
            return None
        return days[nth - 1] if type(nth) is int and 1 <= nth <= 366 and len(days) >= nth else None
    if kind == "year-specific":
        target = year_dates.get(str(year), {}) if isinstance(year_dates, dict) else {}
        if not isinstance(target, dict):
            return None
        return next((row for row in days if (row[1], row[2]) == (target.get("month"), target.get("day"))), None)
    return None


def occasions_for_jalali_year(jy):
    key = f"calendar:occasions:v3:{jy}"
    cached = cache.get(key)
    if cached is not None:
        return cached

    by_date = defaultdict(list)
    movable = []
    for o in Occasion.objects.filter(is_active=True):
        if o.recurrence:
            movable.append(o)
        else:
            by_date[(o.calendar, o.month, o.day)].append(o)
    hijri = HijriCalendar.from_db()

    start, end = jalali_year_range(jy)
    result, day = [], start
    while day <= end:
        _, jm, jd = gregorian_to_jalali(day.year, day.month, day.day)
        hy, hm, hd, estimated = hijri.convert(day)
        matches = (
            [(o, False) for o in by_date[("jalali", jm, jd)]]
            + [(o, False) for o in by_date[("gregorian", day.month, day.day)]]
            + [(o, estimated) for o in by_date[("hijri", hm, hd)]]
        )
        for o, est in matches:
            result.append({
                "date": day.isoformat(), "calendar": o.calendar, "title_fa": o.title_fa, "title_en": o.title_en,
                "rule_month": o.month, "rule_day": o.day,
                "is_holiday": o.is_holiday,
                # Hijri occasions outside the officially announced months are
                # placed with arithmetic and may be a day off.
                "estimated": est,
            })
        day += timedelta(days=1)
    # Build complete nearby calendar years once per offset. This also handles
    # offsets crossing a month or year without walking a huge offset span.
    indexes = {}
    for o in movable:
        recurrence = o.recurrence
        if not isinstance(recurrence, dict):
            continue
        offset = recurrence.get("offset", 0)
        if type(offset) is not int:
            continue
        if offset not in indexes:
            years = defaultdict(list)
            try:
                cursor, stop = start - timedelta(days=offset + 370), end + timedelta(days=370 - offset)
            except (OverflowError, ValueError):
                continue
            while cursor <= stop:
                y, m, d = gregorian_to_jalali(cursor.year, cursor.month, cursor.day)
                years[("jalali", y)].append((cursor, m, d, False))
                years[("gregorian", cursor.year)].append((cursor, cursor.month, cursor.day, False))
                y, m, d, est = hijri.convert_rule_day(cursor)
                years[("hijri", y)].append((cursor, m, d, est))
                cursor += timedelta(days=1)
            indexes[offset] = years
        for (calendar, year), days in indexes[offset].items():
            if calendar != o.calendar:
                continue
            resolved = resolve_recurrence(recurrence, o.year_dates or {}, year, o.month, days)
            if not resolved:
                continue
            day = resolved[0] + timedelta(days=offset)
            if start <= day <= end:
                result.append({"date": day.isoformat(), "calendar": o.calendar,
                               "title_fa": o.title_fa, "title_en": o.title_en,
                               "rule_month": o.month, "rule_day": o.day,
                               "is_holiday": o.is_holiday, "estimated": resolved[3]})
    result.sort(key=lambda row: (row["date"], row["calendar"], row["title_fa"]))
    cache.set(key, result, CACHE_SECONDS)
    return result


def hijri_months_between(start, end):
    return list(
        HijriMonthStart.objects.filter(starts_on__gte=start - timedelta(days=31), starts_on__lte=end)
        .values("hijri_year", "hijri_month", "starts_on", "is_forecast")
    )


def clear_cache():
    cache.delete_many([f"calendar:occasions:v3:{y}" for y in range(1300, 1501)])
