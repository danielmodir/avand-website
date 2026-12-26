<?php
declare(strict_types=1);

/* Calendar-agnostic recurrence over an ordered year's actual dates.
 * Each day is [JDN, calendar month, calendar day]. Weekdays use JS 0=Sun. */
function tj_occasion_resolve_recurrence(array $rule, array $yearDates, int $year, int $month, array $days): ?int {
    $kind = $rule['kind'] ?? '';
    $candidates = array_values(array_filter($days, static fn($d) => $d[1] === $month));
    if ($kind === 'nth-weekday' || $kind === 'last-weekday') {
        $weekday = $rule['weekday'] ?? null;
        if (!is_int($weekday) || $weekday < 0 || $weekday > 6) return null;
        $candidates = array_values(array_filter($candidates, static fn($d) => ($d[0] + 1) % 7 === $weekday));
        if ($kind === 'last-weekday') return $candidates ? $candidates[count($candidates) - 1][0] : null;
        $nth = $rule['nth'] ?? null;
        return is_int($nth) && $nth >= 1 && $nth <= 5 && count($candidates) >= $nth ? $candidates[$nth - 1][0] : null;
    }
    if ($kind === 'month-end') return $candidates ? $candidates[count($candidates) - 1][0] : null;
    if ($kind === 'nth-day-of-year') {
        $nth = $rule['nth'] ?? null;
        if (!$days || $days[0][1] !== 1 || $days[0][2] !== 1) return null;
        return is_int($nth) && $nth >= 1 && $nth <= 366 && count($days) >= $nth ? $days[$nth - 1][0] : null;
    }
    if ($kind === 'year-specific') {
        $target = $yearDates[(string)$year] ?? [];
        foreach ($days as $d) if ($d[1] === ($target['month'] ?? null) && $d[2] === ($target['day'] ?? null)) return $d[0];
    }
    return null;
}
