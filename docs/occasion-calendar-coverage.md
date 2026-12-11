# Occasion calendar coverage and recurrence schema

Snapshot reviewed: 2026-12-05; cultural extension reviewed 2026-12-11. Regenerate offline with
`python deploy/expand-occasions.py`. The importer performs no network requests.

## Result and bounded meaning of completeness

The former 238-row BaseMax dataset was a small, mixed calendar snapshot.
The 2026-12-05 dataset contained **785 annual or explicitly dated rules**:
394 Solar Hijri, 84 Hijri lunar and 307 Gregorian. There are 779 distinct
display names with Persian and English descriptions.

Four exact duplicate rows were removed (legacy indices 231, 234, 235 and 237).
All 231 original names and every original name/calendar/month/day reminder
identity remain represented. The resulting 234 distinct legacy rules gained
551 new rules.

This is comprehensive coverage of the sources below, not a claim to enumerate
every national, local, commercial or unofficial world day.

| Source scope | Source entries | Treatment |
| --- | ---: | --- |
| Iranian 1405 CC0 transcription | 445 | All 444 annual rows mapped; the stale one-off 1401 eclipse excluded |
| Iranian annual subset | 438 fixed + 6 movable | 286 new records; 158 mapped to retained records or combined labels |
| Iranian 1406 PDF and latest resolution | 23 additional names | New annual labels from the main tables, appendices and the published resolution; three date-rule corrections and food-day wording also applied |
| UN official days/weeks list | 249 displayed entries | All mapped; duplicate October bird entry merged, second WWII remembrance date added |
| UNESCO official list | 71 | All mapped: 47 existing UN topics and 24 additional UNESCO topics |
| WHO mandated global campaigns | 13 days + 2 week starts | All 15 mapped; 3 missing official health days added |
| Existing cultural/historical set | 238 input rows | Retained, with four exact duplicates removed and identified movable-date fixes |

UN's list mixes day and week-start entries. A week is represented by its
**start**, rather than repeating the same label on all seven days. The two
World Migratory Bird Day occurrences and the two WWII remembrance dates have
separate annual rules. Multiple labels printed on a single Iranian calendar
date are represented separately unless an existing combined label already
covers the same topics.

`docs/occasion-calendar-audit.json` is the machine-readable source-to-display
mapping, source counts, exclusions, corrections and SHA-256 input manifest.
It records 250 UN mapping operations because the 249 input entries include
a duplicate and the importer additionally represents 9 May.

## Iranian primary source and transcription limits

Primary publication:
[University of Tehran Calendar Center — official 1405 calendar, final edition](https://calendar.ut.ac.ir/documents/2139738/7092644/Calendar-1405.pdf/64228cbb-f4de-dc32-4d2b-57db3c8e322f?t=1761972997587).

Machine-readable input:
[persian-calendar/events, revision 503bb203ac50a0ca79f36840ef74e1eee7eabb1d](https://github.com/persian-calendar/events/blob/503bb203ac50a0ca79f36840ef74e1eee7eabb1d/events.json).
The file explicitly identifies the 1405 Calendar Center PDF as its Iranian
source. Its [CC0 dedication](https://github.com/persian-calendar/events/blob/503bb203ac50a0ca79f36840ef74e1eee7eabb1d/COPYING)
permits this offline transformation.

Coverage counts above describe complete import of the transcription's Iranian
annual subset. They are **not certification of a fresh line-by-line
transcription of the entire official PDF**. The official PDF was read through
the web PDF extractor and its event appendices were checked. The occupational
appendix matches the imported professional observances. A confirmed
transcription error was corrected: **Chaharmahal and Bakhtiari Day is
20 Bahman, not 1 Bahman** (official PDF page index 15, appendix, extracted line
642). An old 1401 eclipse left in the source is excluded instead of being
turned into an annual event.

The [official revised 1406 PDF](https://calendar.ut.ac.ir/documents/2139738/7092644/Calendar-1406-Edited.pdf/5544e23e-f7e7-50f7-4cbf-48ece1c607a2?t=1794908705458)
was initially blocked by the university host's interstitial. A
[mirror of that official PDF](https://shenasname.ir/wp-content/uploads/2026/11/%D8%AA%D9%82%D9%88%DB%8C%D9%85-%D8%B1%D8%B3%D9%85%DB%8C-%D8%B3%D8%A7%D9%84-1406-%D9%87%D8%AC%D8%B1%DB%8C-%D8%B4%D9%85%D8%B3%DB%8C.pdf)
was then downloaded. Its seventeen pages were extracted locally with pypdf;
the Bahman and Esfand pages were rendered and visually checked. The file,
clean text and input hash are retained in the authoring snapshots. A remote
PDF/OCR extraction contained corrupt text and was discarded as an input.

The 1406 comparison adds twenty-two names from the main tables and appendices.
The latest [calendar resolution reproduced from the Council's media office by IQNA](https://iqna.ir/fa/news/4393276)
also adds Zakat Promotion Day on 9 Azar, making twenty-three new names.
It expands the food-day wording to include healthy nutrition and moves
Nahj al-Balagha Day from 19 Ramadan to 1 Rajab. Two transcription errors were
also corrected: Religious Poetry Day and Mohtasham Kashani Day occur on
1 Muharram, not the fixed 8 Mordad. The exact newly adopted entries and their
source page indices are in `deploy/occasion-1406-additions.tsv`.

Boys' Day is 10 Rajab, Quran Day is 1 Ramadan and Qom Day is 23 Rabi I.
They remain lunar rules, rather than taking their incidental 1406 solar dates.
The 1406 editorial additions are layered on the comprehensive 1405
transcription; this is not a new independent transcription of every line in
both PDF editions. Newly adopted annual labels follow the same all-year
display policy as the existing dataset, rather than claiming the labels were
already formally adopted in earlier years.

Two long current-event titles are neutrally shortened for display. Their
original printed titles remain in the audit mapping and TSV source column.
The descriptions attribute these commemorations to the official calendar,
without adding independent political or casualty claims.

Astronomical forecasts and eclipse tables are outside this observance import;
Friday/weekend calculation also remains the calendar application's concern.
The old local cultural/historical labels are retained as such, rather than
being relabeled as official Iranian observances.

## International sources and movable dates

The following complete index pages were retrieved and saved as offline
research snapshots:

- [United Nations — List of International Days and Weeks](https://www.un.org/en/observances/list-days-weeks).
- [UNESCO — List of International Days](https://www.unesco.org/en/days/list).
- [WHO — Global health days and weeks](https://www.who.int/campaigns).
  The mandatory scope on that page is thirteen days and two weeks; this does
  not claim coverage of every disease-awareness campaign worldwide.

Displayed index dates are not reliable recurrence definitions: several are
dates from a particular year. These rules use the organizer's stated annual
pattern instead:

| Observance | Recurrence | Supporting organizer |
| --- | --- | --- |
| Girls in ICT Day | Fourth Thursday in April | [ITU](https://www.itu.int/women-and-girls/girls-in-ict/about-international-girls-in-ict-day/) |
| Migratory Bird Day | Second Saturday in May and October | [UNEP](https://www.unep.org/en/news-and-stories/story/spreading-word-migratory-birds) |
| Cooperatives Day | First Saturday in July | [UN DESA](https://social.desa.un.org/issues/cooperatives/events/coopsday2026) |
| Maritime Day | Last Thursday in September | [IMO](https://www.imo.org/en/MediaCentre/PressBriefings/pages/World-Maritime-Day-2025-Our-Ocean.aspx) |
| Habitat Day | First Monday in October | [UN](https://www.un.org/en/observances/habitat-day) |
| School violence/bullying awareness | First Thursday in November | [UNESCO](https://www.unesco.org/en/days/against-school-violence-and-bullying) |
| Road traffic victims' remembrance | Third Sunday in November | [WHO](https://www.who.int/groups/united-nations-road-safety-collaboration/world-day-of-remembrance) |
| Philosophy Day | Third Thursday in November | [UNESCO](https://www.unesco.org/en/days/philosophy) |

Vesak is a lunar/full-moon observance, so the index's 1 May is not frozen as an
annual Gregorian date. The record uses `year-specific` with the verified
[UN 2026 occurrence](https://indonesia.un.org/en/314540-day-vesak-2026-secretary-generals-message-ant%C3%B3nio-guterres).
An unprovided year must produce no fabricated Vesak date. This is a known
coverage limit for years outside the supplied lookup.

WHO now lists World Prematurity Day on **15 November** and Cervical Cancer
Elimination Day on **17 November**; the import follows the current mandatory
campaign list, rather than older generic awareness-calendar dates.

Iran's transcription has historic fixed dates for Maritime/Deaf observances.
Their international forms use organizer-based moving dates here. The Iranian
Child Day label is mapped to the retained Iranian 16 Mehr record, separately
from the UN 20 November child-rights day. Handicrafts maps to the retained
10 June international rule. These mappings avoid duplicate presentations of
the same occasion and are visible in the audit.

## Existing-rule corrections and stable reminder identities

The following existing titles retain their original anchor fields, so saved
reminder IDs do not change; the recurrence determines the real occurrence:

- Imam Reza's death and Imam Jawad's death: final day of their respective
  Hijri months, using the application's Hijri month boundaries.
- Father's Day: third Sunday in June.
- Programmer's Day: the 256th Gregorian day, accounting for leap years.
- Deaf observance: last Sunday in September.
- Philosophy Day: third Thursday in November.
- Chaharshanbe Suri: the evening before the last Wednesday of Esfand.
- Year end: final day of Esfand; its former automatic holiday flag was removed.

The same evening rule applies to the neighbors' observance: the last Wednesday
of Esfand minus one day. In 1402, the correct evening was 22 Esfand
(12 March 2024), even though the year's final Tuesday was 29 Esfand.
[IRNA's contemporaneous reporting](https://www.irna.ir/photo/85416877/%D9%85%D8%B5%D8%AF%D9%88%D9%85%D8%A7%D9%86-%DA%86%D9%87%D8%A7%D8%B1%D8%B4%D9%86%D8%A8%D9%87-%D8%B3%D9%88%D8%B1%DB%8C-%DB%B1%DB%B4%DB%B0%DB%B2)
explicitly dates the event to Tuesday 22 Esfand. The source's AncientIran
last-Tuesday shorthand is therefore not used for this edge case.

Other legacy ancient birthdays, folklore and historical labels have not all
received a new independent date audit. The description research notes continue
to qualify uncertain or weakly documented labels.

## JSON schema and runtime contract

Every row preserves the old shape:

```json
{
  "is_holiday": false,
  "event_name": "عنوان",
  "date": { "type": "gregorian", "date": ["21", "November"] },
  "recurrence": { "kind": "nth-weekday", "nth": 3, "weekday": 4 }
}
```

`date.type` is `shamsi`, `hijri` or `gregorian`. Day anchors are strings.
New month names are a single string; several original lunar anchors retain
their older split array (for example `["1","ربيع","الاول"]`), so readers must
join all elements after the day when parsing the month.

`recurrence` is optional. Its calendar is the row's `date.type`:

| kind | Fields | Meaning |
| --- | --- | --- |
| `nth-weekday` | `nth` 1–5, `weekday` 0–6 | nth weekday of the anchor month |
| `last-weekday` | `weekday` 0–6 | last weekday of the anchor month |
| `month-end` | none | final valid day of the anchor month |
| `nth-day-of-year` | `nth` 1–366 | ordinal day, one-based |
| `year-specific` | top-level `year_dates` | use only the explicit date for the requested year |

Weekdays use JavaScript numbering: Sunday 0 through Saturday 6. An optional
integer `offset` shifts the calculated day by that many days. An ordinal that
does not exist in a particular year must not spill into another year.
For `year-specific`:

```json
{
  "recurrence": { "kind": "year-specific" },
  "year_dates": { "2026": { "month": 5, "day": 1 } }
}
```

Years and numeric months in `year_dates` use the record's own calendar.
No record with `recurrence` may also be indexed as a fixed anchor date.
`source_ids` supplies source-scope provenance and is optional on legacy-only
records. It does not affect reminder identity.

## Files, payload and verification

Published JSON:

| File | Keys/rules | Raw bytes |
| --- | ---: | ---: |
| `occasions.json` | 785 rules | 210,149 |
| `occasion-descriptions-jalali.json` | 392 names | 274,982 |
| `occasion-descriptions-hijri.json` | 82 names | 65,885 |
| `occasion-descriptions-gregorian.json` | 305 names | 190,336 |

All three description chunks use `{version:1, entries:{...}}`. Their union is
the full 779-name description set. Load only the requested calendar's chunk;
citations are strings for optional user navigation, never runtime web
retrieval. The full version-2 tooling description source lives in
`deploy/occasion-descriptions-full.json` and is not published.

Offline research inputs and the authoring translations are in `deploy/`,
with the `occasion-` prefix. The importer reads these snapshots and writes the
published files plus the audit. It does not contact the original sources.

Validation command:
`node --test --test-isolation=none tests/occasion-data.test.js`.
The five tests verify retained reminder anchors, source coverage counts,
duplicate-free rules, chunk union/size, bilingual citations, recurrence
metadata, the corrected province day, the explicit Vesak-year limit and
the proper lunar/solar rules for the latest religious and provincial additions.
Runtime rendering and recurrence execution are verified separately by the
parent implementation.


## Cultural extension — 2026-12-11

`deploy/occasion-cultural-additions.json` adds 18 sourced rules without changing
any original name/date reminder identity. Current totals: **803 rules**, 404
Solar Hijri / 84 Hijri / 315 Gregorian, **797 distinct description keys**.
The generator also writes the identical standalone Django fallback dataset.

Eight additional cultural observances cover Halloween, US and Canadian
Thanksgiving, Mexico's Day of the Dead, Boxing Day, Christmas Eve, New Year's
Eve and April Fools' Day. Existing Christmas, Valentine's Day and Gregorian
New Year are enriched with English search aliases instead of duplicated.
US Thanksgiving uses the fourth Thursday of November; Canada uses the second
Monday of October. These are cultural/country-specific observances, **never
marked as Iranian public holidays**. Day of the Dead is represented on
2 November; its description explains the wider regional festival period.

Ten Iranian additions comprise Farvardingan, Ordibeheshtgan, Khordadgan,
Amordadgan, Shahrivargan, Azargan, three further Dey name-day feasts and
Kashan's Esbandi. The nine name-day entries explicitly say `(نام‌روز)` and use
the nominal traditional month/day, not a purported universal conversion into
all modern civil/Zoroastrian community calendars. Their descriptions and the
Ancient category hint explain that distinction. Existing Tirgan, Mehrgan,
Abangan, Bahmangan, Sadeh, Yalda and Spandarmad titles/anchors remain intact.

Research sources (reviewed 11 December 2026):

- [US OPM holidays](https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/)
- [Library and Archives Canada closures](https://www.canada.ca/en/library-archives/services/public/visit/holiday-closures.html)
- [UNESCO: indigenous festivities for the dead](https://ich.unesco.org/en/RL/day-of-the-dead-heritage-00054)
- [TIME: Halloween history](https://time.com/4539688/halloween-2016-costumes-history/)
- [Associated Press: April Fools' Day](https://apnews.com/article/8802b21a462b5682b4e263e20cbf123f)
- [J. J. Modi, Religious Ceremonies and Customs of the Parsees, 1937](https://www.avesta.org/ritual/rcc1937.pdf)
- [Encyclopaedia Iranica: Zoroastrian festivals](https://www.iranicaonline.org/articles/festivals-index/festivals-i/)
- [Iranica: Esbandi of Kashan and its calendar conversion](https://www.iranicaonline.org/articles/kashan-vi-the-esbandi-festival/)
- [Iranica: Mehrgan's different calendar placements](https://www.iranicaonline.org/articles/mehragan/)
- [Visit Iran: regional/calendar differences for Tirgan](https://visitiran.ir/en/festivals-ceremonies/tiregan)

Calendar settings and Occasions settings share independent Iranian,
International/cultural, Ancient and lunar-Religious switches, in addition to
the original source-calendar switches. Reminder plans remain explicit opt-ins;
hiding a source does not erase personal reminder records.
