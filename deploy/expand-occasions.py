"""Rebuild self-hosted occasions from pinned, offline research snapshots.

No network operations. Source and schema notes: docs/occasion-calendar-coverage.md.
"""
import collections
import copy
import difflib
import hashlib
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HERE = Path(__file__).resolve().parent
OUT = ROOT / "frontend/assets/data"
IRAN_PDF = "https://calendar.ut.ac.ir/documents/2139738/7092644/Calendar-1405.pdf/64228cbb-f4de-dc32-4d2b-57db3c8e322f?t=1761972997587"
IRAN_REPO = "https://github.com/persian-calendar/events/blob/503bb203ac50a0ca79f36840ef74e1eee7eabb1d/events.json"
IRAN_1406 = "https://calendar.ut.ac.ir/documents/2139738/7092644/Calendar-1406-Edited.pdf/5544e23e-f7e7-50f7-4cbf-48ece1c607a2?t=1794908705458"
IRAN_1406_MIRROR = "https://shenasname.ir/wp-content/uploads/2026/11/%D8%AA%D9%82%D9%88%DB%8C%D9%85-%D8%B1%D8%B3%D9%85%DB%8C-%D8%B3%D8%A7%D9%84-1406-%D9%87%D8%AC%D8%B1%DB%8C-%D8%B4%D9%85%D8%B3%DB%8C.pdf"
IRAN_DECREE = "https://iqna.ir/fa/news/4393276"
UN_LIST = "https://www.un.org/en/observances/list-days-weeks"
MONTHS = {
    "shamsi": ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"],
    "hijri": ["محرم", "صفر", "ربيع الاول", "ربيع الثاني", "جمادي الاولي", "جمادي الثانيه", "رجب", "شعبان", "رمضان", "شوال", "ذوالقعده", "ذوالحجه"],
    "gregorian": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
}
CAL = {"Persian": "shamsi", "Hijri": "hijri", "Gregorian": "gregorian"}

def read(name):
    return json.loads((HERE / name).read_text(encoding="utf-8"))

def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def table(name):
    result = {}
    for line in (HERE / name).read_text(encoding="utf-8").splitlines():
        if line.strip():
            index, text = line.split("|", 1)
            result[int(index)] = text
    return result

def short_title(title):
    return re.sub(r"\s+", " ", re.sub(r"\([^)]*\)|\[[^]]*\]", "", title)).strip()

def norm(title):
    title = short_title(title).replace("ي", "ی").replace("ك", "ک").replace("أ", "ا").replace("إ", "ا").replace("آ", "ا")
    title = "".join(c for c in unicodedata.normalize("NFKD", title) if not unicodedata.combining(c))
    for word in ["علیه السلام", "علیها السلام", "سلام الله علیها", "عجل الله تعالی فرجه", "ره", "حضرت", "حکیم", "استاد", "اَشو", "بزرگداشت"]:
        title = title.replace(word, "")
    return re.sub(r"[^a-zA-Zا-ی]", "", title).replace("روزملی", "روز").replace("ملی", "").lower()

def rule_identity(row):
    return (row["event_name"], row["date"]["type"], tuple(row["date"]["date"]), json.dumps(row.get("recurrence"), sort_keys=True))

def month_number(row):
    name = " ".join(row["date"]["date"][1:])
    if name == "اَمرداد":
        return 5
    return MONTHS[row["date"]["type"]].index(name) + 1

def make(title, calendar, month, day, holiday=False, recurrence=None, year_dates=None):
    row = {"is_holiday": bool(holiday), "event_name": title, "date": {"type": calendar, "date": [str(day), MONTHS[calendar][month - 1]]}}
    if recurrence:
        row["recurrence"] = recurrence
    if year_dates:
        row["year_dates"] = year_dates
    return row

legacy = read("occasion-legacy-source.json")
descriptions = read("occasion-legacy-descriptions.json")
entries = descriptions["entries"]
rows = []
seen = set()
removed_duplicates = []
for index, row in enumerate(legacy):
    key = rule_identity(row)
    if key in seen:
        removed_duplicates.append(index)
        continue
    seen.add(key)
    rows.append(copy.deepcopy(row))
baseline_count = len(rows)
audit = {"access_date": "2026-12-05", "legacy_rows": len(legacy), "duplicate_legacy_indices_removed": removed_duplicates, "corrections": [], "coverage": [], "excluded": []}

def legacy_change(index, recurrence=None, holiday=None):
    source = legacy[index]
    row = next(r for r in rows if r["event_name"] == source["event_name"] and r["date"] == source["date"])
    if recurrence:
        row["recurrence"] = recurrence
    if holiday is not None:
        row["is_holiday"] = holiday
    audit["corrections"].append({"legacy_index": index, "event_name": row["event_name"], "recurrence": recurrence, "is_holiday": row["is_holiday"]})

# Preserve original title/month/day anchors so existing reminder IDs stay stable.
legacy_change(57, {"kind": "month-end"})
legacy_change(109, {"kind": "month-end"})
legacy_change(64, {"kind": "nth-weekday", "nth": 3, "weekday": 0})
legacy_change(115, {"kind": "nth-day-of-year", "nth": 256})
legacy_change(128, {"kind": "last-weekday", "weekday": 0})
legacy_change(164, {"kind": "nth-weekday", "nth": 3, "weekday": 4})
legacy_change(236, {"kind": "month-end"}, holiday=False)
for row in rows:
    if row["event_name"] == legacy[232]["event_name"]:
        row["recurrence"] = {"kind": "last-weekday", "weekday": 3, "offset": -1}
        audit["corrections"].append({"legacy_index": 232, "event_name": row["event_name"], "recurrence": row["recurrence"]})

def add(row, source_id, source_title, english, sources, explicit=None):
    """Alias only matching calendar rules, or an explicitly reviewed legacy match."""
    candidate = None
    if explicit is not None:
        prior = legacy[explicit]
        candidate = next((r for r in rows if r["event_name"] == prior["event_name"] and r["date"] == prior["date"]), None)
    n = norm(row["event_name"])
    if candidate is None:
        for r in rows:
            if r["date"]["type"] != row["date"]["type"] or month_number(r) != month_number(row):
                continue
            if r.get("recurrence") != row.get("recurrence"):
                continue
            if not row.get("recurrence") and r["date"]["date"][0] != row["date"]["date"][0]:
                continue
            rn = norm(r["event_name"])
            if n and rn and (n == rn or (min(len(n), len(rn)) >= 5 and (n in rn or rn in n)) or difflib.SequenceMatcher(None, n, rn).ratio() >= .94):
                candidate = r
                break
    appended = candidate is None
    if appended:
        candidate = row
        rows.append(candidate)
    if source_id.startswith("iran"):
        candidate["is_holiday"] = candidate["is_holiday"] or row["is_holiday"]
    if source_id not in candidate.setdefault("source_ids", []):
        candidate["source_ids"].append(source_id)
    audit["coverage"].append({"source": source_id, "source_title": source_title, "event_name": candidate["event_name"], "date": candidate["date"], "appended": appended})
    key = candidate["event_name"]
    if key not in entries:
        title = short_title(row["event_name"])
        if source_id.startswith("iran"):
            fa = f"در تقویم رسمی ایران، این مناسبت برای «{title}» ثبت شده است."
            en = "Iran's official calendar marks this occasion: " + english.rstrip(".") + "."
        else:
            fa = f"این مناسبت در فهرست رسمی مناسبت‌ها با موضوع «{title}» آمده است."
            en = "This officially listed observance focuses on: " + english.rstrip(".") + "."
        entries[key] = {"fa": fa, "en": en, "sources": sources}
    else:
        old_urls = {s["url"] for s in entries[key]["sources"]}
        for source in sources[:1]:
            if source["url"] not in old_urls:
                entries[key]["sources"].append(source)
                old_urls.add(source["url"])
    return candidate

iran_source = read("occasion-expanded-source.json")
iran = [r for r in iran_source["data"] if r["type"] == "Iran"]
simple = [r for r in iran if r["rule"] == "simple"]
en = table("occasion-iran-english.tsv")
assert len(en) == len(simple) == 438
IRAN_REVIEWED = {
    0: 0, 1: 2, 4: 4, 5: 5, 6: 8, 8: 14, 9: 15,
    19: 25, 27: 29, 28: 29, 33: 32, 43: 42, 49: 47, 50: 48, 51: 50,
    52: 51, 53: 51, 56: 54, 58: 55, 60: 58, 73: 72, 74: 72, 80: 77,
    83: 78, 93: 82, 94: 82, 96: 83, 98: 86, 106: 89, 110: 92,
    114: 93, 115: 93, 121: 95, 126: 98, 127: 98, 129: 99,
    133: 103, 134: 103, 136: 104, 137: 104, 141: 105, 142: 107,
    146: 108, 155: 112, 157: 117, 158: 117, 160: 118, 163: 122,
    166: 125, 168: 124, 169: 126, 170: 127, 174: 133, 178: 138,
    184: 146, 187: 150, 188: 151, 198: 154, 201: 155, 202: 158,
    204: 159, 212: 165, 213: 165, 215: 167, 223: 170, 224: 174,
    228: 178, 234: 179, 246: 192, 254: 198, 263: 210, 265: 215,
    268: 216, 273: 224, 274: 224, 281: 226, 290: 230, 292: 233,
    293: 26, 294: 31, 315: 173, 330: 84, 331: 85, 333: 87, 339: 102,
    340: 106, 341: 110, 342: 114, 343: 116, 347: 119, 348: 119,
    350: 141, 351: 143, 352: 157, 354: 172, 357: 181, 359: 191,
    360: 194, 361: 199, 362: 201, 363: 201, 365: 202, 367: 207,
    368: 208, 369: 211, 370: 213, 371: 214, 373: 217, 374: 219,
    377: 9, 378: 12, 379: 13, 381: 17, 382: 16, 383: 17,
    384: 21, 385: 22, 388: 36, 389: 39, 394: 46, 398: 61,
    399: 63, 400: 66, 402: 69, 403: 70, 404: 73, 407: 190,
    410: 6, 412: 34, 413: 37, 414: 38, 415: 45, 416: 53,
    418: 56, 419: 65, 420: 71, 421: 91, 424: 123, 426: 128,
    427: 131, 428: 135, 429: 136, 430: 142, 431: 144,
    432: 145, 434: 169, 435: 171, 437: 183,
}
# The three Night of Power anchors are distinct; choose matching rule rather than
# aliasing the 20th and 22nd to an 18th-day record.
IRAN_REVIEWED.pop(381, None)
IRAN_REVIEWED.pop(383, None)
for i, src in enumerate(simple):
    src = copy.deepcopy(src)
    if i in (104, 105):
        src.update(calendar="Hijri", month=1, day=1)
        audit["corrections"].append({"source": "iran1405-transcription", "source_index": i, "from": "shamsi 5/8", "to": "hijri 1/1", "reason": "Official 1406 PDF page index 4; institutional coverage also confirms first Muharram"})
    if i == 380:
        src.update(month=7, day=1)
        audit["corrections"].append({"source": "iran1406-decree", "source_index": i, "from": "hijri 9/19", "to": "hijri 7/1", "reason": "Published Council resolution moves Nahj al-Balagha Day to first Rajab"})
    if i == 266:
        # Official UT 1405 PDF appendix page 16 (PDF page index 15), line 642.
        src["day"] = 20
        audit["corrections"].append({"source": "iran1405", "source_index": i, "from": "11/1", "to": "11/20", "reason": "UT official PDF occupational/other-events appendix"})
    title = src["title"]
    recurrence = None
    if i == 425:
        recurrence = {"kind": "last-weekday", "weekday": 4}
    if i == 426:
        recurrence = {"kind": "last-weekday", "weekday": 0}
    row = make(title, CAL[src["calendar"]], src["month"], src["day"], src["holiday"], recurrence)
    add(row, "iran1405", title, en[i], [{"title": "Iranian calendar 1405 — CC0 transcription", "url": IRAN_REPO}], IRAN_REVIEWED.get(i))

iran_1406_count = 0
for line in (HERE / "occasion-1406-additions.tsv").read_text(encoding="utf-8").splitlines():
    if not line.strip():
        continue
    parts = line.split("|")
    calendar, month, day, fa, english, page = parts[:6]
    original_title = parts[6] if len(parts) > 6 else fa
    cite = {"title": "Official Iranian calendar 1406 — mirrored PDF, page index " + page, "url": IRAN_1406_MIRROR}
    if page == "decree":
        cite = {"title": "Council resolution on new calendar observances, reproduced by IQNA", "url": IRAN_DECREE}
    add(make(fa, calendar, int(month), int(day)), "iran1406", original_title, english, [cite])
    iran_1406_count += 1
# The decree expands the food-day wording without replacing its saved title.
food = next(r for r in rows if r["event_name"] == legacy[145]["event_name"])
add(copy.deepcopy(food), "iran1406", "روز جهانی غذا و تغذیه سالم", "World Food Day and healthy nutrition", [{"title": "Calendar observance resolution — food and healthy nutrition", "url": IRAN_DECREE}], explicit=145)
entries[food["event_name"]]["fa"] = "روز جهانی غذا توجه را به گرسنگی، دسترسی به غذا و تغذیه سالم جلب می‌کند. این مناسبت با فعالیت سازمان خواربار و کشاورزی ملل متحد پیوند دارد."
entries[food["event_name"]]["en"] = "World Food Day draws attention to hunger, food access and healthy nutrition. It is associated with the work of the UN Food and Agriculture Organization."
for title in (simple[104]["title"], simple[105]["title"], simple[380]["title"]):
    if title in entries:
        entries[title]["sources"].append({"title": "1406 official PDF and current calendar resolution", "url": IRAN_DECREE if title == simple[380]["title"] else IRAN_1406_MIRROR})
        row = next(r for r in rows if r["event_name"] == title)
        if "iran1406" not in row.setdefault("source_ids", []):
            row["source_ids"].append("iran1406")

for src in iran:
    if src["rule"] == "simple":
        continue
    if src["rule"] == "single event":
        audit["excluded"].append({"source": "iran1405-transcription", **src, "reason": "A one-off eclipse from 1401 is not an annual observance."})
        continue
    kind = {"nth weekday of month": "nth-weekday", "last weekday of month": "last-weekday", "end of month": "month-end"}[src["rule"]]
    recur = {"kind": kind}
    if "weekday" in src:
        recur["weekday"] = (src["weekday"] + 6) % 7
    if "nth" in src:
        recur["nth"] = src["nth"]
    if "offset" in src:
        recur["offset"] = src["offset"]
    if src["rule"] == "last weekday of month" and src["calendar"] == "Persian":
        # The evening precedes the final Wednesday within Esfand. In 1402
        # that was 22 Esfand, not the year's final Tuesday on 29 Esfand.
        recur = {"kind": "last-weekday", "weekday": 3, "offset": -1}
    anchor = 30 if kind == "month-end" else 1
    explicit = 109 if src["rule"] == "end of month" and src["month"] == 2 else 57 if src["rule"] == "end of month" else None
    row = make(src["title"], CAL[src["calendar"]], src["month"], anchor, src["holiday"], recur)
    eng = {
        "nth-weekday": "The Qalishuyan ceremony at Ardehal and the remembrance of Ali ibn Muhammad al-Baqir",
        "month-end": "A Shi'a religious commemoration held on the final day of its lunar month",
        "last-weekday": "Quds Day on Ramadan's last Friday" if src["calendar"] == "Hijri" else "Appreciation of neighbors on the eve of the year's last Wednesday",
    }[kind]
    add(row, "iran1405", src["title"], eng, [{"title": "Official Iranian calendar 1405 — Calendar Center", "url": IRAN_PDF}, {"title": "Pinned calendar transcription — recurrence rules", "url": IRAN_REPO}], explicit)

un = read("occasion-un-parsed.json")
un_fa = table("occasion-un-persian.tsv")
assert len(un) == len(un_fa) == 249
un_rules = {
    53: {"kind": "nth-weekday", "nth": 4, "weekday": 4},
    66: {"kind": "year-specific"},
    71: {"kind": "nth-weekday", "nth": 2, "weekday": 6},
    123: {"kind": "nth-weekday", "nth": 1, "weekday": 6},
    172: {"kind": "last-weekday", "weekday": 4},
    182: {"kind": "nth-weekday", "nth": 1, "weekday": 1},
    186: {"kind": "nth-weekday", "nth": 2, "weekday": 6},
    187: {"kind": "nth-weekday", "nth": 2, "weekday": 6},
    208: {"kind": "nth-weekday", "nth": 3, "weekday": 0},
    214: {"kind": "nth-weekday", "nth": 3, "weekday": 4},
}
un_reviewed = {24: 1, 28: 3, 34: 6, 45: 19, 89: 53, 93: 56, 100: 59, 102: 62, 105: 65, 116: 71, 141: 91, 170: 120, 174: 123, 177: 129, 178: 131, 181: 132, 183: 134, 185: 136, 189: 139, 192: 145, 193: 147, 207: 160, 214: 164, 217: 162, 220: 166, 225: 169, 227: 171, 235: 175, 236: 176}
un_topic_to_name = {}
for src in un:
    i = src["i"]
    month = MONTHS["gregorian"].index(src["month"]) + 1
    recurrence = un_rules.get(i)
    year_dates = {"2026": {"month": 5, "day": 1}} if i == 66 else None
    row = make(un_fa[i], "gregorian", month, src["day"], recurrence=recurrence, year_dates=year_dates)
    link = src["url"].replace("http://", "https://")
    result = add(row, "un", src["title"], src["title"], [{"title": "United Nations — " + src["title"], "url": link}], un_reviewed.get(i))
    un_topic_to_name[norm(src["title"])] = result["event_name"]
    if i == 70:
        row2 = copy.deepcopy(row)
        row2["date"]["date"][0] = "9"
        add(row2, "un", src["title"] + " — second day", src["title"], [{"title": "UN — Second World War remembrance days (8 and 9 May)", "url": link}])

for line in (HERE / "occasion-extra-days.tsv").read_text(encoding="utf-8").splitlines():
    if not line.strip():
        continue
    org, month, day, fa, english, url = line.split("|")
    recurrence = {"kind": "nth-weekday", "nth": 1, "weekday": 4} if "against-school-violence" in url else None
    add(make(fa, "gregorian", int(month), int(day), recurrence=recurrence), org, english, english, [{"title": org.upper() + " — " + english, "url": url}])

# Assign UNESCO coverage to already represented UN entries; all unique UNESCO
# additions are explicitly translated above. Record gaps instead of inventing.
extra_english = {line.split("|")[4] for line in (HERE / "occasion-extra-days.tsv").read_text(encoding="utf-8").splitlines() if line.strip()}
unesco_aliases = {
    "World Teachers' Day": "World Teachers’ Day",
    "International Day of the Girl": "International Day of the Girl Child",
    "Kiswahili Language Day": "World Kiswahili Language Day",
    "International Day of Solidarity with the Palestinian People.": "International Day of Solidarity with the Palestinian People",
    "World Arabic Language Day": "Arabic Language Day",
}
unesco_gaps = []
for src in read("occasion-unesco-parsed.json"):
    if src["title"] in extra_english:
        continue
    title = unesco_aliases.get(src["title"], src["title"])
    found = un_topic_to_name.get(norm(title))
    if found:
        audit["coverage"].append({"source": "unesco", "source_title": src["title"], "event_name": found, "appended": False})
        source = {"title": "UNESCO — " + src["title"], "url": src["url"]}
        if source["url"] not in {s["url"] for s in entries[found]["sources"]}:
            entries[found]["sources"].append(source)
    else:
        unesco_gaps.append(src)

# Mandated WHO campaign-day subset: thirteen days and two week starts.
who_topics = {
    "World Neglected Tropical Diseases Day": (1, 30), "World TB Day": (3, 24),
    "World Health Day": (4, 7), "World Chagas Disease Day": (4, 14),
    "World Malaria Day": (4, 25), "World Immunization Week": (4, 24),
    "World No Tobacco Day": (5, 31), "World Blood Donor Day": (6, 14),
    "World Drowning Prevention Day": (7, 25), "World Hepatitis Day": (7, 28),
    "World Patient Safety Day": (9, 17), "World Prematurity Day": (11, 15),
    "World Cervical Cancer Elimination Day": (11, 17),
    "World AMR Awareness Week": (11, 18), "World AIDS Day": (12, 1),
}
audit["who_mandated_scope"] = who_topics
who_mapping = {
    "World Neglected Tropical Diseases Day": "روز جهانی بیماری‌های گرمسیری نادیده‌گرفته‌شده",
    "World TB Day": un_fa[35], "World Health Day": legacy[19]["event_name"],
    "World Chagas Disease Day": un_fa[47], "World Malaria Day": un_fa[60],
    "World Immunization Week": un_fa[58], "World No Tobacco Day": legacy[53]["event_name"],
    "World Blood Donor Day": legacy[62]["event_name"], "World Drowning Prevention Day": un_fa[135],
    "World Hepatitis Day": un_fa[138], "World Patient Safety Day": un_fa[167],
    "World Prematurity Day": "روز جهانی نوزادان نارس",
    "World Cervical Cancer Elimination Day": "روز جهانی حذف سرطان دهانه رحم",
    "World AMR Awareness Week": un_fa[212], "World AIDS Day": legacy[169]["event_name"],
}
audit["who_coverage"] = [{"source_title": title, "event_name": name, "month": who_topics[title][0], "day": who_topics[title][1]} for title, name in who_mapping.items()]
assert all(name in entries for name in who_mapping.values())
# Curated cultural additions are reviewed separately from official holiday lists.
cultural = read("occasion-cultural-additions.json")
for addition in cultural["items"]:
    row = addition["rule"]
    if rule_identity(row) not in {rule_identity(old) for old in rows}:
        rows.append(row)
    entries[row["event_name"]] = addition["description"]
audit["cultural_additions"] = len(cultural["items"])
for enrichment in cultural.get("enrichments", []):
    for row in rows:
        if row["event_name"] == enrichment["event_name"]:
            row.update({key: enrichment[key] for key in ("event_name_en", "aliases") if key in enrichment})

audit["unesco_unmapped"] = unesco_gaps
audit["iran_transcription_rows"] = len(iran)
audit["iran_simple_rows"] = len(simple)
audit["iran_annual_rule_rows"] = len(iran) - len([r for r in iran if r["rule"] == "single event"])
audit["iran1406_new_names"] = iran_1406_count
audit["iran1406_primary_pdf"] = IRAN_1406
audit["iran1406_pdf_mirror"] = IRAN_1406_MIRROR
audit["un_source_entries"] = len(un)
audit["unesco_source_entries"] = len(read("occasion-unesco-parsed.json"))
audit["final_rows"] = len(rows)
audit["new_rows"] = len(rows) - baseline_count
audit["description_keys"] = len(entries)
audit["calendar_counts"] = dict(collections.Counter(r["date"]["type"] for r in rows))
audit["recurrence_counts"] = dict(collections.Counter(r.get("recurrence", {}).get("kind", "fixed") for r in rows))
input_files = [
    "occasion-cultural-additions.json",
    "occasion-legacy-source.json", "occasion-legacy-descriptions.json",
    "occasion-expanded-source.json", "occasion-iran-english.tsv",
    "occasion-un-parsed.json", "occasion-un-persian.tsv",
    "occasion-extra-days.tsv", "occasion-unesco-parsed.json",
    "occasion-un-source.md", "occasion-unesco-source.md", "occasion-who-source.md",
    "occasion-1405-pdf-extract.txt",
    "occasion-1406-additions.tsv", "occasion-1406-decree-source.md",
    "occasion-1406-pypdf-extract.txt", "occasion-calendar-1406-source.pdf",
]
audit["input_sha256"] = {name: hashlib.sha256((HERE / name).read_bytes()).hexdigest() for name in input_files}
assert not unesco_gaps, unesco_gaps
assert all(r["event_name"] in entries for r in rows)
assert len({rule_identity(r) for r in rows}) == len(rows)
save(OUT / "occasions.json", rows)
save(ROOT / "backend/apps/calendar_data/data/occasions.json", rows)
save(HERE / "occasion-descriptions-full.json", {"version": 2, "entries": entries})
for calendar, name in {"shamsi": "jalali", "hijri": "hijri", "gregorian": "gregorian"}.items():
    titles = {r["event_name"] for r in rows if r["date"]["type"] == calendar}
    chunk = {"version": 1, "entries": {title: entries[title] for title in entries if title in titles}}
    save(OUT / f"occasion-descriptions-{name}.json", chunk)
    assert (OUT / f"occasion-descriptions-{name}.json").stat().st_size < 300 * 1024
obsolete = OUT / "occasion-descriptions.json"
if obsolete.exists():
    obsolete.unlink()
save(ROOT / "docs/occasion-calendar-audit.json", audit)
print(json.dumps({k: audit[k] for k in ["legacy_rows", "final_rows", "new_rows", "description_keys", "calendar_counts", "recurrence_counts", "unesco_unmapped"]}, ensure_ascii=False))
