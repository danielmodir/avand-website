<?php
/* Anonymous, opt-in product counts (Settings → "Help improve Toojibee").
 *
 * The app sends an event name only when the person switched this on. What's
 * kept is how many times each event happened on each day, in one small JSON
 * file in the data folder: no account, no IP, no device id, no time of day,
 * nothing about anyone's tasks or period. A throttle per IP (not stored with
 * the counts) keeps it from being flooded.
 *
 *   POST /stats {event}                one of TJ_STAT_EVENTS
 *   GET  /admin/stats?days=30  (stats.view)  aggregate counts for 7, 30 or 90 days
 */
declare(strict_types=1);

const TJ_STAT_EVENTS = [
    'onboarding_done',  // the first tutorial was finished or skipped
    'first_task',       // the first task on this device
    'first_habit',      // the first habit on this device
    'return_d1', 'return_d7', 'return_d30', // opened again 1, 7, 30 days after first use
    'share',            // something was shared (a day, an invite, a group)
    'perf_lcp_good','perf_lcp_mid','perf_lcp_slow','perf_render_good','perf_render_slow',
    'invite_accepted',  // a friend's invite link was used
    'app_open', 'setup_open', 'setup_complete', 'setup_skip', 'guide_open',
    'workspace_menu', 'workspace_switch', 'search_open',
    'task_create', 'habit_create', 'event_create', 'reminder_save',
];
const TJ_STAT_DAYS = 90;

function tj_stats_file(): string { return tj_data_dir() . '/stats-counts.json'; }

function tj_stats_post(): void {
    tj_throttle('stats', tj_client_ip(), 180, 3600);
    $event = tj_body()['event'] ?? null;
    if (!is_string($event) || !in_array($event, TJ_STAT_EVENTS, true)) tj_fail(400, 'unknown_event');
    $day = gmdate('Y-m-d');
    $f = @fopen(tj_stats_file(), 'c+');
    if (!$f) tj_fail(503, 'stats_unavailable');
    try {
        if (!flock($f, LOCK_EX)) tj_fail(503, 'stats_unavailable');
        $data = json_decode((string)stream_get_contents($f), true) ?: [];
        $data[$day][$event] = ($data[$day][$event] ?? 0) + 1;
        // Only the last TJ_STAT_DAYS days are kept.
        $since = gmdate('Y-m-d', time() - (TJ_STAT_DAYS - 1) * 86400);
        foreach (array_keys($data) as $d) if ($d < $since) unset($data[$d]);
        $payload = json_encode($data, JSON_THROW_ON_ERROR);
        if (!rewind($f) || fwrite($f, $payload) !== strlen($payload) || !ftruncate($f, strlen($payload)) || !fflush($f)) {
            tj_fail(503, 'stats_unavailable');
        }
    } finally {
        fclose($f);
    }
    tj_json(['ok' => true]);
}

function tj_admin_stats(): void {
    tj_admin_require('stats.view');
    $days = filter_var($_GET['days'] ?? '30', FILTER_VALIDATE_INT);
    if (!in_array($days, [7, 30, 90], true)) tj_fail(400, 'validation_error');
    $data = [];
    if (is_file(tj_stats_file())) {
        $file = @fopen(tj_stats_file(), 'r');
        if (!$file) tj_fail(503, 'stats_unavailable');
        try {
            if (!flock($file, LOCK_SH)) tj_fail(503, 'stats_unavailable');
            $data = json_decode((string) stream_get_contents($file), true) ?: [];
        } finally {
            fclose($file);
        }
    }
    $since = gmdate('Y-m-d', time() - ($days - 1) * 86400);
    $today = gmdate('Y-m-d');
    $data = array_filter($data, static fn($day) => $day >= $since && $day <= $today, ARRAY_FILTER_USE_KEY);
    $totals = [];
    foreach ($data as $day => $events) foreach ($events as $e => $n) $totals[$e] = ($totals[$e] ?? 0) + $n;
    ksort($data);
    $db = tj_db();
    $presence = $db->prepare("SELECT COUNT(*) FROM tj_users WHERE status = 'active' AND last_seen_at >= ?");
    $presence->execute([tj_now(-TJ_ONLINE_WINDOW)]);
    $sessions = $db->prepare("SELECT COUNT(DISTINCT s.user_id) FROM tj_sessions s JOIN tj_users u ON u.id = s.user_id
        WHERE u.status = 'active' AND s.revoked_at IS NULL AND s.refresh_expires > ?");
    $sessions->execute([tj_now()]);
    tj_json(['days' => $data, 'totals' => $totals, 'events' => TJ_STAT_EVENTS, 'from' => $since, 'through' => $today,
        'activity' => tj_activity_overview($db, $days),
        'presence' => ['online' => (int)$presence->fetchColumn(), 'window_seconds' => TJ_ONLINE_WINDOW, 'signed_in' => (int)$sessions->fetchColumn()]]);
}
