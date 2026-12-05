<?php
declare(strict_types=1);
// Test without a web server, bootstrap or database. Official bundled rows win.
function tj_hijri_months(): array {
    return json_decode(file_get_contents(__DIR__ . '/../../frontend/assets/data/hijri-months.json'), true)['months'];
}
require __DIR__ . '/../lib/dates.php';
function expect_date(array $rule, int $anchorMonth, string $actual, bool $hit = true): void {
    $ymd = array_map('intval', explode('-', $actual));
    if (tj_occasion_recurrence_on($rule, $anchorMonth, tj_g2jdn(...$ymd)) !== $hit) {
        throw new RuntimeException('Wrong occurrence: ' . $actual . ' ' . json_encode($rule));
    }
}
function rule(string $calendar, array $recurrence, array $yearDates = []): array {
    return ['date'=>['type'=>$calendar], 'recurrence'=>$recurrence, 'year_dates'=>$yearDates];
}
expect_date(rule('shamsi',['kind'=>'last-weekday','weekday'=>3,'offset'=>-1]),12,'2024-03-12');
expect_date(rule('shamsi',['kind'=>'last-weekday','weekday'=>3,'offset'=>-1]),12,'2024-03-19',false);
expect_date(rule('shamsi',['kind'=>'month-end']),12,'2025-03-20');
expect_date(rule('hijri',['kind'=>'last-weekday','weekday'=>5]),9,'2027-03-05');
expect_date(rule('hijri',['kind'=>'month-end']),5,'2026-11-10');
expect_date(rule('gregorian',['kind'=>'nth-weekday','nth'=>3,'weekday'=>4]),11,'2026-11-19');
expect_date(rule('gregorian',['kind'=>'nth-day-of-year','nth'=>256]),9,'2024-09-12');
expect_date(rule('gregorian',['kind'=>'nth-day-of-year','nth'=>256]),9,'2026-09-13');
expect_date(rule('gregorian',['kind'=>'nth-day-of-year','nth'=>366]),12,'2027-01-01',false);
expect_date(rule('gregorian',['kind'=>'nth-day-of-year','nth'=>1,'offset'=>-1]),1,'2026-12-31');
$vesak = rule('gregorian',['kind'=>'year-specific'], ['2026'=>['month'=>5,'day'=>1]]);
expect_date($vesak,5,'2026-05-01');
expect_date($vesak,5,'2027-05-01',false);
$actual = tj_occasions_on(2026,11,19);
if (!array_filter($actual, static fn($row) => strpos($row['title'], 'فلسفه') !== false && $row['rule_day'] === 21)) {
    throw new RuntimeException('Shipped metadata or stable Philosophy anchor not used');
}
echo "Occasion recurrences: PASS\n";
