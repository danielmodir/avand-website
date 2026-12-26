<?php
declare(strict_types=1);

/* Layout preferences contain display choices and source IDs, never source records. */
function tj_dashboard_iso($value): bool {
    if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/D', $value)) return false;
    try { new DateTimeImmutable($value); $errors = DateTimeImmutable::getLastErrors(); return !$errors || (!$errors['warning_count'] && !$errors['error_count']); }
    catch (Exception $e) { return false; }
}
function tj_dashboard_keys($value, array $keys): bool {
    if (!($value instanceof stdClass)) return false;
    $actual = array_keys(get_object_vars($value));
    sort($actual); sort($keys);
    return $actual === $keys;
}
function tj_validate_main_dashboard($data): void {
    $prefs = $data->settings->prefs ?? null;
    if (!($prefs instanceof stdClass)) return;
    if (property_exists($prefs, 'mainDashboardDeskEnabled') && !is_bool($prefs->mainDashboardDeskEnabled)) tj_fail(400, 'validation_error', ['field'=>'mainDashboardDeskEnabled']);
    if (!property_exists($prefs, 'mainDashboard')) return;
    $d = $prefs->mainDashboard;
    $fail = function (): void { tj_fail(400, 'validation_error', ['field'=>'mainDashboard']); };
    if (!tj_dashboard_keys($d, ['schemaVersion','onboardingCompleted','widgets','layouts','updatedAt']) || $d->schemaVersion !== 1 || !is_bool($d->onboardingCompleted) || !tj_dashboard_iso($d->updatedAt)) $fail();
    if (!is_array($d->widgets) || count($d->widgets) > 13 || !($d->layouts instanceof stdClass) || array_diff(array_keys(get_object_vars($d->layouts)), ['shared','mobile','tablet','desktop'])) $fail();
    $ids = []; $types = [];
    foreach ($d->widgets as $widget) {
        if (!tj_dashboard_keys($widget, ['id','type','settings']) || !is_string($widget->id) || !preg_match('/^[A-Za-z0-9_-]{1,64}$/D', $widget->id) || isset($ids[$widget->id]) || !is_string($widget->type) || !preg_match('/^W(?:0[1-9]|1[0-3])$/D', $widget->type) || isset($types[$widget->type]) || !($widget->settings instanceof stdClass)) $fail();
        $ids[$widget->id] = $widget->type; $types[$widget->type] = true;
        foreach (get_object_vars($widget->settings) as $key => $option) {
            if (!in_array($key, ['period','range','accountId','hidden','details','collapsed'], true)) $fail();
            if ($key === 'period' && !in_array($option, ['daily','weekly','monthly'], true)) $fail();
            if ($key === 'range' && !in_array($option, ['today','tomorrow','week','month','upcoming'], true)) $fail();
            if ($key === 'accountId' && (!is_string($option) || !preg_match('/^[A-Za-z0-9_-]{0,64}$/D', $option))) $fail();
            if (in_array($key, ['hidden','details','collapsed'], true) && !is_bool($option)) $fail();
        }
    }
    foreach (get_object_vars($d->layouts) as $device => $rows) {
        // Old clients can still send positions from their six-column layouts.
        $columns = in_array($device, ['shared','desktop'], true) ? 6 : 4;
        if (!is_array($rows) || count($rows) > 13) $fail();
        $seen = [];
        foreach ($rows as $row) {
            if (!tj_dashboard_keys($row, ['id','x','y','w','h']) || !is_string($row->id) || !isset($ids[$row->id]) || isset($seen[$row->id])) $fail();
            $seen[$row->id] = true;
            foreach (['x','y','w','h'] as $key) if (!is_int($row->$key)) $fail();
            if ($row->x < 0 || $row->x >= $columns || $row->y < 0 || $row->y > 1000 || $row->x + $row->w > $columns) $fail();
            $type = $ids[$row->id];
            if ((in_array($type, ['W05','W07'], true) && $row->w >= 2 && $row->w <= 4 && $row->h >= 2 && $row->h <= 4)
                || ($type === 'W08' && [$row->w, $row->h] === [3,2])) {
                if ($row->x + $row->w > 4) $fail();
                continue;
            }
            $wide = [1=>['W01','W02','W03','W04','W05','W07','W09','W10'],2=>['W08','W12','W13'],4=>['W04','W05','W07']];
            if ($row->w === 4) {
                if ($row->x !== 0 || !in_array($type, $wide[$row->h] ?? [], true)) $fail();
            } elseif (!in_array([$row->w,$row->h], [[1,1],[2,1],[2,2]], true)
                || ($row->w === 1 && $type === 'W10') || ($row->h === 2 && $type === 'W09')
                || ($type === 'W13' && [$row->w,$row->h] === [2,1])) $fail();
        }
    }
}
function tj_validate_occasion_stars($data): void {
    $prefs = $data->settings->prefs ?? null;
    if (!($prefs instanceof stdClass) || !property_exists($prefs, 'occasionStars')) return;
    $stars = $prefs->occasionStars;
    if (!($stars instanceof stdClass) || count(get_object_vars($stars)) > 1000) tj_fail(400, 'validation_error', ['field'=>'occasionStars']);
    foreach (get_object_vars($stars) as $key => $star) {
        if (!is_string($key) || mb_strlen($key) > 1200 || !preg_match('/^(?:jalali|gregorian|hijri):(?:[1-9]|1[0-2]):(?:[1-9]|[12][0-9]|3[01]):[^\s|]{1,1100}$/Du', $key)) tj_fail(400, 'validation_error', ['field'=>'occasionStars']);
        if (is_string($star)) $title = $star;
        elseif (tj_dashboard_keys($star, ['title','starredAt']) && tj_dashboard_iso($star->starredAt)) $title = $star->title;
        else tj_fail(400, 'validation_error', ['field'=>'occasionStars']);
        if (!is_string($title) || trim($title) === '' || mb_strlen($title) > 300) tj_fail(400, 'validation_error', ['field'=>'occasionStars']);
    }
}
