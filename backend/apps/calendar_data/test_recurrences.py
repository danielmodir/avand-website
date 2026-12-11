from datetime import date

from django.core.cache import cache
from django.test import TestCase

from .loaders import OCCASIONS_FILE, load_occasions
from .conversions import HijriCalendar
from .models import Occasion
from .services import occasions_for_jalali_year


class RecurrenceTests(TestCase):
    databases = '__all__'

    def setUp(self):
        cache.clear()

    def dates(self, title, year):
        return [r for r in occasions_for_jalali_year(year) if r['title_fa'] == title]

    def make(self, title, calendar, month, day, recurrence, **extra):
        return Occasion.objects.create(title_fa=title, calendar=calendar, month=month, day=day,
                                       recurrence=recurrence, **extra)

    def test_month_end_and_eve_of_last_wednesday_preserve_anchor(self):
        self.make('Chaharshanbe test', 'jalali', 12, 28, {'kind':'last-weekday','weekday':3,'offset':-1})
        self.make('Year end test', 'jalali', 12, 29, {'kind':'month-end'})
        # 1402 ends on Tuesday: its last Tuesday is NOT the festival's evening.
        self.assertEqual(self.dates('Chaharshanbe test', 1402)[0]['date'], '2024-03-12')
        self.assertEqual(self.dates('Year end test', 1403)[0]['date'], '2025-03-20')
        self.assertEqual(self.dates('Chaharshanbe test', 1402)[0]['rule_day'], 28)

    def test_philosophy_and_programmer_leap_year_and_no_fabricated_vesak(self):
        self.make('Philosophy test', 'gregorian', 11, 21, {'kind':'nth-weekday','nth':3,'weekday':4})
        self.make('Programmer test', 'gregorian', 9, 13, {'kind':'nth-day-of-year','nth':256})
        self.make('Vesak test', 'gregorian', 5, 1, {'kind':'year-specific'},
                  year_dates={'2026':{'month':5,'day':1}})
        self.assertEqual(self.dates('Philosophy test', 1405)[0]['date'], '2026-11-19')
        self.assertEqual(self.dates('Programmer test', 1403)[0]['date'], '2024-09-12')
        self.assertEqual(self.dates('Programmer test', 1405)[0]['date'], '2026-09-13')
        self.assertEqual(self.dates('Vesak test', 1405)[0]['date'], '2026-05-01')
        self.assertEqual(self.dates('Vesak test', 1406), [])

    def test_official_ramadan_last_friday_and_hijri_month_end(self):
        self.make('Quds test','hijri',9,1,{'kind':'last-weekday','weekday':5})
        self.make('Hijri end test','hijri',5,30,{'kind':'month-end'})
        self.assertEqual(self.dates('Quds test',1405)[0]['date'],'2027-03-05')
        self.assertEqual(self.dates('Hijri end test',1405)[0]['date'],'2026-11-10')
        self.assertFalse(self.dates('Hijri end test',1405)[0]['estimated'])

    def test_offsets_cross_years_and_nonexistent_ordinals_do_not_spill(self):
        self.make('Previous year test','gregorian',1,1,{'kind':'nth-day-of-year','nth':1,'offset':-1})
        self.make('Ordinal 366 test','gregorian',12,31,{'kind':'nth-day-of-year','nth':366})
        self.make('Fifth weekday test','gregorian',2,1,{'kind':'nth-weekday','nth':5,'weekday':1})
        self.assertEqual(self.dates('Previous year test',1405)[0]['date'],'2026-12-31')
        self.assertEqual(self.dates('Ordinal 366 test',1405),[])
        self.assertEqual(self.dates('Ordinal 366 test',1403)[0]['date'],'2024-12-31')
        self.assertEqual(self.dates('Fifth weekday test',1405),[])

    def test_import_uses_shipped_rules_and_preserves_metadata_on_retry(self):
        self.assertEqual(load_occasions(Occasion),803)
        self.assertEqual(load_occasions(Occasion),803)
        self.assertEqual(Occasion.objects.filter(source='dataset',is_active=True).count(),803)
        self.assertEqual(Occasion.objects.get(title_fa='هالووین').title_en,'Halloween')
        self.assertTrue(str(OCCASIONS_FILE).replace('\\','/').endswith('frontend/assets/data/occasions.json'))
        self.assertTrue(Occasion.objects.filter(recurrence__kind='year-specific').exists())

    def test_movables_shift_arithmetic_fallback_to_published_boundary(self):
        # A supplied sighting two days later shifts the unknown future too.
        baseline = HijriCalendar([(date(2027,3,10),1448,10)])
        shifted = HijriCalendar([(date(2027,3,12),1448,10)])
        self.assertEqual(baseline.convert_rule_day(date(2028,1,1))[:3],
                         shifted.convert_rule_day(date(2028,1,3))[:3])
        self.assertTrue(baseline.convert_rule_day(date(2028,1,1))[3])
