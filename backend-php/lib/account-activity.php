<?php
/* Daily operational usage counts. They contain no item content and are
 * never joined to the anonymous product analytics. */
declare(strict_types=1);

const TJ_ACTIVITY_WINDOW_DAYS = 30;
const TJ_ACTIVITY_RETENTION_DAYS = 90;

function tj_activity_since(int $days): string {
    return gmdate('Y-m-d', time() - ($days - 1) * 86400);
}

function tj_activity_changed_kinds(array $before, array $after): array {
    $changed = [];
    foreach (['task', 'habit', 'event'] as $kind) {
        $section = $kind . 's';
        if (($before[$section] ?? []) != ($after[$section] ?? [])) $changed[] = $kind;
    }
    return $changed;
}

function tj_record_activity(PDO $db, int $userId, array $kinds): void {
    $task = (int)in_array('task', $kinds, true);
    $habit = (int)in_array('habit', $kinds, true);
    $event = (int)in_array('event', $kinds, true);
    if (!$task && !$habit && !$event) return;
    $now = tj_now();
    $day = substr($now, 0, 10);
    $lastPruned = $db->query('SELECT pruned_day FROM tj_activity_window WHERE id = 1')->fetchColumn();
    if (!$lastPruned || $lastPruned < $day) {
        $prune = $db->prepare('UPDATE tj_activity_window SET pruned_day = ? WHERE id = 1 AND (pruned_day IS NULL OR pruned_day < ?)');
        $prune->execute([$day, $day]);
        if ($prune->rowCount() > 0) {
            $db->prepare('DELETE FROM tj_account_activity WHERE activity_day < ?')->execute([tj_activity_since(TJ_ACTIVITY_RETENTION_DAYS)]);
        }
    }
    $sql = 'INSERT INTO tj_account_activity (user_id, activity_day, last_at, task_writes, habit_writes, event_writes) VALUES (?, ?, ?, ?, ?, ?)';
    $sql .= tj_driver() === 'sqlite'
        ? ' ON CONFLICT(user_id, activity_day) DO UPDATE SET last_at = MAX(last_at, excluded.last_at),
            task_writes = task_writes + excluded.task_writes, habit_writes = habit_writes + excluded.habit_writes, event_writes = event_writes + excluded.event_writes'
        : ' ON DUPLICATE KEY UPDATE last_at = GREATEST(last_at, VALUES(last_at)),
            task_writes = task_writes + VALUES(task_writes), habit_writes = habit_writes + VALUES(habit_writes), event_writes = event_writes + VALUES(event_writes)';
    $db->prepare($sql)->execute([$userId, $day, $now, $task, $habit, $event]);
}

function tj_activity_started(PDO $db): string {
    return (string)$db->query('SELECT started_at FROM tj_activity_window WHERE id = 1')->fetchColumn();
}

function tj_activity_status(array $user, bool $observed, string $started): string {
    if ($user['status'] !== 'active') return 'excluded';
    if ($observed) return 'active';
    $expectedFrom = max(tj_activity_since(TJ_ACTIVITY_WINDOW_DAYS) . ' 00:00:00', $user['created_at']);
    return $started !== '' && $started <= $expectedFrom ? 'inactive' : 'unknown';
}

function tj_activity_recent_users(PDO $db, array $ids): array {
    if (!$ids) return [];
    $in = implode(',', array_fill(0, count($ids), '?'));
    $query = $db->prepare("SELECT user_id, MAX(last_at) AS last_at FROM tj_account_activity WHERE user_id IN ($in)
        AND activity_day >= ? AND activity_day <= ? GROUP BY user_id");
    $query->execute(array_merge($ids, [tj_activity_since(TJ_ACTIVITY_WINDOW_DAYS), gmdate('Y-m-d')]));
    return array_column($query->fetchAll(), 'last_at', 'user_id');
}

function tj_activity_account(PDO $db, int $id): array {
    $query = $db->prepare('SELECT activity_day AS day, task_writes AS tasks, habit_writes AS habits, event_writes AS events
        FROM tj_account_activity WHERE user_id = ? AND activity_day BETWEEN ? AND ? ORDER BY activity_day');
    $query->execute([$id, tj_activity_since(TJ_ACTIVITY_WINDOW_DAYS), gmdate('Y-m-d')]);
    $days = $query->fetchAll();
    $totals = ['tasks'=>0, 'habits'=>0, 'events'=>0];
    foreach ($days as $day) foreach ($totals as $key => $count) $totals[$key] += (int)$day[$key];
    $last = $db->prepare('SELECT MAX(last_at) FROM tj_account_activity WHERE user_id = ? AND activity_day BETWEEN ? AND ?');
    $last->execute([$id, tj_activity_since(TJ_ACTIVITY_RETENTION_DAYS), gmdate('Y-m-d')]);
    return ['days'=>$days, 'active_days'=>count($days), 'totals'=>$totals, 'window_days'=>TJ_ACTIVITY_WINDOW_DAYS,
        'from'=>tj_activity_since(TJ_ACTIVITY_WINDOW_DAYS), 'through'=>gmdate('Y-m-d'), 'last_at'=>$last->fetchColumn() ?: null];
}

function tj_activity_overview(PDO $db, ?int $days = null): array {
    $started = tj_activity_started($db);
    $today = gmdate('Y-m-d');
    $cutoff = tj_activity_since(TJ_ACTIVITY_WINDOW_DAYS);
    $query = $db->prepare("SELECT COUNT(*) AS eligible,
        SUM(CASE WHEN observed.user_id IS NOT NULL THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN observed.user_id IS NULL AND (u.created_at >= ? OR ? >= ?) THEN 1 ELSE 0 END) AS inactive
        FROM tj_users u LEFT JOIN (SELECT DISTINCT user_id FROM tj_account_activity WHERE activity_day BETWEEN ? AND ?) observed
        ON observed.user_id = u.id WHERE u.status = 'active'");
    $query->execute([$started, "$cutoff 00:00:00", $started, $cutoff, $today]);
    $counts = $query->fetch();
    $eligible = (int)$counts['eligible']; $active = (int)$counts['active']; $inactive = (int)$counts['inactive'];
    $result = ['window_days'=>TJ_ACTIVITY_WINDOW_DAYS, 'started_at'=>$started, 'eligible'=>$eligible, 'active'=>$active,
        'inactive'=>$inactive, 'unknown'=>$eligible-$active-$inactive];
    if ($days === null) return $result;
    $trend = $db->prepare("SELECT a.activity_day AS day, COUNT(*) AS users, SUM(a.task_writes) AS tasks,
        SUM(a.habit_writes) AS habits, SUM(a.event_writes) AS events
        FROM tj_account_activity a JOIN tj_users u ON u.id = a.user_id AND u.status = 'active'
        WHERE a.activity_day BETWEEN ? AND ? GROUP BY a.activity_day ORDER BY a.activity_day");
    $trend->execute([tj_activity_since($days), $today]);
    return $result + ['daily'=>$trend->fetchAll()];
}
