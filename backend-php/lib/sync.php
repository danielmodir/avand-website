<?php
/* One JSON document per account: the app's tasks, habits, events,
 * profile, settings and period setup. Every write carries the version it
 * started from; a mismatch answers 409 with the current copy so the
 * client can merge or retry (two devices can't silently overwrite each
 * other). The "period" part is encrypted at rest with the server key.
 */
declare(strict_types=1);
require_once __DIR__ . '/dashboard-preferences.php';
require_once __DIR__ . '/item-decoration.php';

const TJ_SYNC_KEYS = ['profile', 'settings', 'tasks', 'habits', 'events', 'period'];

/* Checklists are one level, with at most ten children per task. */
function tj_validate_task_subtasks(array $data): void {
    $tasks = $data['tasks'] ?? [];
    if (!is_array($tasks)) return;
    foreach ($tasks as $task) {
        if (!is_array($task) || !array_key_exists('subtasks', $task)) continue;
        $subs = $task['subtasks'];
        if (!is_array($subs) || count($subs) > 10) tj_fail(400, 'task.subtask_limit');
    }
}

/* New custom windows are validated without changing legacy reminders or
 * the JSON document schema. One activity still owns all of its slots. */
function tj_validate_reminder_windows(array $data): void {
    foreach (['tasks', 'habits', 'events'] as $kind) {
        $items = is_array($data[$kind] ?? null) ? $data[$kind] : [];
        foreach ($items as $item) {
            if (!is_array($item)) continue;
            $rows = [$item];
            if ($kind === 'tasks' && is_array($item['subtasks'] ?? null)) $rows = array_merge($rows, $item['subtasks']);
            foreach ($rows as $row) {
                $n = is_array($row) ? ($row['notification'] ?? null) : null;
                if (is_array($n) && isset($n['delivery']) && !in_array($n['delivery'],['notification','alarm'],true)) tj_fail(400,'invalid_reminder_delivery');
                if (!is_array($n) || ($n['type'] ?? '') !== 'repeat' || !isset($n['windowEnd']) || $n['windowEnd'] === '') continue;
                $start = $n['time'] ?? null; $end = $n['windowEnd']; $step = $n['everyMinutes'] ?? null;
                $clock = '/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D';
                if (!is_string($start) || !is_string($end) || !preg_match($clock, $start) || !preg_match($clock, $end)
                    || $start === $end || !is_int($step) || $step < 1 || $step > 1440) tj_fail(400, 'reminder_window_invalid');
            }
        }
    }
}

/* Known display toggles remain booleans in the owner document. */
function tj_validate_desk_preferences($data): void {
    $prefs = $data->settings->prefs ?? null;
    if (!($prefs instanceof stdClass)) return;
    foreach (['taskCategories', 'habitCategories'] as $key) {
        if (!property_exists($prefs, $key)) continue;
        $names = $prefs->$key;
        if (!is_array($names) || count($names)>40) tj_fail(400, 'validation_error', ['field'=>$key]);
        $seen = [];
        foreach ($names as $name) {
            if (!is_string($name) || !trim($name) || mb_strlen($name)>40 || in_array($name,$seen,true)) tj_fail(400, 'validation_error', ['field'=>$key]);
            $seen[] = $name;
        }
    }
    if (property_exists($prefs,'setupCompleted') && !is_bool($prefs->setupCompleted)) tj_fail(400,'validation_error');
    if (property_exists($prefs,'setupReferral') && !in_array($prefs->setupReferral,['','telegram','instagram','friends','sms','google','other'],true)) tj_fail(400,'validation_error');
    if (property_exists($prefs,'setupAge') && (!is_string($prefs->setupAge) || !preg_match('/^(?:[1-9][0-9]?|10[0-9]|110)?$/D',$prefs->setupAge))) tj_fail(400,'validation_error');
    if (property_exists($prefs,'setupGoals')) {
        if (!is_string($prefs->setupGoals) || strlen($prefs->setupGoals)>60) tj_fail(400,'validation_error');
        $goals = $prefs->setupGoals==='' ? [] : explode(',',$prefs->setupGoals);
        if (array_diff($goals,['occasions','planning','habits','finance','university','period']) || count(array_unique($goals))!==count($goals)) tj_fail(400,'validation_error');
    }
    if (isset($prefs->periodCalendarMode) && !in_array($prefs->periodCalendarMode,['off','desk','always'],true)) tj_fail(400,'validation_error');
    foreach (['planningShowCompleted','planningSortByTitle','habitsShowCompleted','habitsShowReport',
        'financeShowCombinedSavings','financeSortAccountsByName','financeShowDebtCapsule','financeShowReceivableCapsule',
        'financeShowInstallmentCapsule','financeShowNetCapsule','groupsSortByName','groupsShowMemberCount',
        'calendarItemRings','calendarSecondaryDates','itemPriorityColors','eventRightBorder','collapsibleSections','profileAsDesk','installmentRing','financeInRial','widgetFrames','widgetSourceTitles','formOptionHints','hapticsEnabled','occasionsIranian','occasionsInternational','occasionsAncient','occasionsReligious'] as $key) {
        if (property_exists($prefs, $key) && !is_bool($prefs->$key)) tj_fail(400, 'validation_error', ['field'=>$key]);
    }
}

/* PHP sync keeps camelCase preferences and empty objects intact. */
function tj_validate_occasion_countdowns($data): void {
    $prefs = $data->settings->prefs ?? null;
    if (!($prefs instanceof stdClass)) return;
    if (property_exists($prefs, 'occasionCountdownLimit')) {
        $limit = $prefs->occasionCountdownLimit;
        if (!is_int($limit) || $limit < 1 || $limit > 7) {
            tj_fail(400, 'validation_error', ['field'=>'occasionCountdownLimit']);
        }
    }
    if (!property_exists($prefs, 'occasionCountdowns')) return;
    $countdowns = $prefs->occasionCountdowns;
    if (!($countdowns instanceof stdClass) || count(get_object_vars($countdowns)) > 1000) {
        tj_fail(400, 'validation_error', ['field'=>'occasionCountdowns']);
    }
    foreach (get_object_vars($countdowns) as $rule => $title) {
        if (!is_string($rule) || mb_strlen($rule) > 1200 ||
            !preg_match('/^(?:jalali|gregorian|hijri):(?:[1-9]|1[0-2]):(?:[1-9]|[12][0-9]|3[01]):[^\s|]{1,1100}$/Du', $rule) ||
            !is_string($title) || trim($title) === '' || mb_strlen($title) > 300) {
            tj_fail(400, 'validation_error', ['field'=>'occasionCountdowns']);
        }
    }
}

/* $forApp: decoded as objects, so what goes back to the app keeps an
 * empty {} as {} (as arrays it would turn into [], see tj_sync_put). */
function tj_sync_read(int $userId, bool $forApp = false): array {
    $q = tj_db()->prepare('SELECT data, version, updated_at FROM tj_user_data WHERE user_id = ?');
    $q->execute([$userId]);
    $row = $q->fetch();
    if (!$row) return ['version' => 0, 'data' => new stdClass(), 'updated_at' => null];
    if ($forApp) {
        $data = json_decode($row['data']);
        if (!($data instanceof stdClass)) $data = new stdClass();
        if (isset($data->period_enc)) {
            $plain = tj_decrypt($data->period_enc);
            $data->period = $plain === null ? null : json_decode($plain);
            unset($data->period_enc);
        }
        return ['version' => (int)$row['version'], 'data' => $data, 'updated_at' => $row['updated_at']];
    }
    $data = json_decode($row['data'], true) ?: [];
    if (isset($data['period_enc'])) {
        $plain = tj_decrypt($data['period_enc']);
        $data['period'] = $plain === null ? null : json_decode($plain, true);
        unset($data['period_enc']);
    }
    return ['version' => (int)$row['version'], 'data' => $data ?: new stdClass(), 'updated_at' => $row['updated_at']];
}

function tj_sync_get(): void {
    $u = tj_require_user();
    tj_json(tj_sync_read((int)$u['id'], true));
}

function tj_sync_put(): void {
    $u = tj_require_user();
    $userId = (int)$u['id'];
    $b = tj_body();
    $base = $b['version'] ?? null;
    $incoming = $b['data'] ?? null;
    if (!is_int($base) || !is_array($incoming)) tj_fail(400, 'validation_error');
    tj_validate_reminder_windows($incoming);
    tj_validate_item_decorations($incoming);
    tj_validate_task_subtasks($incoming);
    tj_validate_subhabits($incoming);

    // Only known sections, each of the expected JSON type.
    $clean = [];
    foreach (TJ_SYNC_KEYS as $k) {
        if (!array_key_exists($k, $incoming)) continue;
        $v = $incoming[$k];
        $isList = in_array($k, ['tasks', 'habits', 'events'], true);
        if ($v === null) continue;
        if (!is_array($v) || ($isList && $v !== array_values($v))) tj_fail(400, 'validation_error', ['field' => $k]);
        $clean[$k] = $v;
    }
    // Stored from an object decode of the same body: decoded as arrays, an
    // empty {} (a task's statusByDate, a habit's progress) came back as []
    // and the app's later writes into it were dropped by JSON.stringify.
    $objects = json_decode((string)file_get_contents('php://input'))->data ?? null;
    tj_validate_occasion_countdowns($objects);
    tj_validate_desk_preferences($objects);
    tj_validate_main_dashboard($objects);
    tj_validate_occasion_stars($objects);
    foreach (array_keys($clean) as $k) if (isset($objects->$k)) $clean[$k] = $objects->$k;
    if (isset($clean['period'])) {
        $clean['period_enc'] = tj_encrypt(json_encode($clean['period'], JSON_UNESCAPED_UNICODE));
        unset($clean['period']);
    }
    $json = json_encode($clean, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (strlen($json) > TJ_MAX_SYNC_BYTES) tj_fail(413, 'too_large');

    $db = tj_db();
    tj_tx_begin($db);
    try {
        $q = $db->prepare('SELECT version, data FROM tj_user_data WHERE user_id = ?' . (tj_driver() === 'mysql' ? ' FOR UPDATE' : ''));
        $q->execute([$userId]);
        $row = $q->fetch();
        $current = $row ? (int)$row['version'] : 0;
        if ($base !== $current) {
            tj_tx_rollback($db);
            tj_fail(409, 'version_conflict', ['current' => tj_sync_read($userId, true)]);
        }
        if ($row) {
            $db->prepare('UPDATE tj_user_data SET data = ?, version = ?, updated_at = ? WHERE user_id = ?')->execute([$json, $current + 1, tj_now(), $userId]);
        } else {
            $db->prepare('INSERT INTO tj_user_data (user_id, data, version, updated_at) VALUES (?, ?, ?, ?)')->execute([$userId, $json, 1, tj_now()]);
        }
        tj_record_activity($db, $userId, tj_activity_changed_kinds($row ? (json_decode($row['data'], true) ?: []) : [], $incoming));
        tj_tx_commit($db);
    } catch (Throwable $e) {
        tj_tx_rollback($db);
        throw $e;
    }
    tj_json(['version' => $current + 1]);
}

function tj_validate_subhabits(array $data): void {
    foreach (($data['habits'] ?? []) as $habit) {
        if (!is_array($habit) || !array_key_exists('subhabits',$habit)) continue;
        $rows=$habit['subhabits']; $seen=[];
        if (!is_array($rows) || count($rows)>10) tj_fail(400,'invalid_subhabits');
        foreach ($rows as $row) {
            if (!is_array($row) || !is_string($row['id']??null) || strlen($row['id'])<1 || strlen($row['id'])>80 || isset($seen[$row['id']]) || !is_string($row['title']??null) || trim($row['title'])==='' || mb_strlen($row['title'])>300 || !is_array($row['completedDates']??null) || count($row['completedDates'])>5000) tj_fail(400,'invalid_subhabits');
            $seen[$row['id']]=true;
            foreach ($row['completedDates'] as $date) {
                if (!is_string($date) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D',$date,$m) || !checkdate((int)$m[2],(int)$m[3],(int)$m[1])) tj_fail(400,'invalid_subhabits');
            }
        }
    }
}
