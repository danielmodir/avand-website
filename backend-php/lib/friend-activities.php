<?php
declare(strict_types=1);

function tj_friend_day(): string { return (new DateTimeImmutable('now', new DateTimeZone('Asia/Tehran')))->format('Y-m-d'); }

function tj_friend_activity_row(array $row, int $viewer): array {
    return [
        'id' => $row['id'], 'clientId' => $row['client_id'], 'friendId' => $row['friend_id'],
        'friendName' => $row['peer_username'] ? '@' . $row['peer_username'] : 'TJ-' . $row['peer_display'],
        'completedDates' => json_decode($row['completed_dates'] ?? '[]', true) ?: [],
        'outgoing' => (int)$row['sender_id'] === $viewer, 'kind' => $row['kind'],
        'title' => $row['title'], 'date' => $row['activity_date'] ?? '',
        'amount' => (int)$row['amount'], 'done' => $row['kind'] === 'habit' ? in_array(tj_friend_day(), json_decode($row['completed_dates'] ?? '[]', true) ?: [], true) : (bool)$row['done'],
        'createdAt' => str_replace(' ', 'T', $row['created_at']) . 'Z',
    ];
}

// Resolve the peer through the same active friendship for reads and updates.
function tj_friend_activity_query(): string {
    return "SELECT a.*, u.public_id AS friend_id, u.username AS peer_username, u.display_id AS peer_display FROM tj_friend_activities a
        JOIN tj_connections c ON c.id=a.connection_id
        JOIN tj_users u ON u.id=CASE WHEN c.requester_id=? THEN c.addressee_id ELSE c.requester_id END
        WHERE (c.requester_id=? OR c.addressee_id=?) AND c.status='accepted' AND u.status='active'";
}

function tj_friend_activities_list(): void {
    $id = (int)tj_require_user()['id'];
    $q = tj_db()->prepare(tj_friend_activity_query() . ' ORDER BY a.created_at DESC, a.id DESC');
    $q->execute([$id, $id, $id]);
    $rows = [];
    foreach ($q as $row) $rows[] = tj_friend_activity_row($row, $id);
    tj_json($rows);
}

function tj_friend_activity_create(): void {
    $me = tj_require_user();
    $body = tj_body();
    $kind = $body['kind'] ?? null;
    $title = $body['title'] ?? null;
    $client = $body['clientId'] ?? null;
    $date = $body['date'] ?? '';
    $amount = $body['amount'] ?? 0;
    if (!in_array($kind, ['message', 'task', 'habit', 'event', 'debt'], true)
        || !is_string($title) || trim($title) === '' || mb_strlen($title) > 2000
        || !is_string($client) || !preg_match('/^[a-zA-Z0-9_-]{1,80}$/D', $client)
        || !is_string($body['friendId'] ?? null) || !is_string($date)
        || ($date !== '' && (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $date, $parts)
            || !checkdate((int)$parts[2], (int)$parts[3], (int)$parts[1])))
        || !is_int($amount) || ($kind === 'debt' ? ($amount <= 0 || $amount > 9007199254740991) : $amount !== 0)) {
        tj_fail(400, 'validation_error');
    }
    $title = trim($title);
    $friend = tj_social_other($me, $body['friendId']);
    $id = (int)$me['id'];
    $peer = (int)$friend['id'];
    $db = tj_db();
    tj_tx_begin($db);
    try {
        $lock = tj_driver() === 'mysql' ? ' FOR UPDATE' : '';
        $q = $db->prepare("SELECT id FROM tj_connections WHERE status='accepted' AND
            ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))" . $lock);
        $q->execute([$id, $peer, $peer, $id]);
        $connection = $q->fetchColumn();
        if (!$connection) { tj_tx_rollback($db); tj_fail(404, 'not_found'); }
        $q = $db->prepare('SELECT * FROM tj_friend_activities WHERE connection_id=? AND sender_id=? AND client_id=?');
        $q->execute([$connection, $id, $client]);
        $row = $q->fetch();
        $created = !$row;
        if ($created) {
            $row = ['id'=>tj_new_public_id(), 'client_id'=>$client, 'sender_id'=>$id, 'kind'=>$kind,
                'title'=>$title, 'activity_date'=>$date ?: null, 'amount'=>$amount, 'done'=>false, 'created_at'=>tj_now()];
            $db->prepare('INSERT INTO tj_friend_activities
                (id, connection_id, sender_id, client_id, kind, title, activity_date, amount, created_at)
                VALUES (?,?,?,?,?,?,?,?,?)')->execute([$row['id'], $connection, $id, $client, $kind,
                    $title, $row['activity_date'], $amount, $row['created_at']]);
            if ($kind === 'message') {
                $sender = $me['username'] ? '@' . $me['username'] : 'TJ-' . $me['display_id'];
                $db->prepare('INSERT INTO tj_notices (public_id,title,body,audience,filters,recipients,created_by,created_at) VALUES (?,?,?,?,?,1,?,?)')
                    ->execute([$row['id'], $sender, $title, 'user', 'null', $id, $row['created_at']]);
                $notice = (int)$db->lastInsertId();
                $db->prepare('INSERT INTO tj_notice_recipients (notice_id,user_id) VALUES (?,?)')->execute([$notice,$peer]);
                $db->prepare('INSERT INTO tj_push_queue (user_id, slot, due_at, title, body, data)
                    SELECT DISTINCT user_id, ?, ?, ?, ?, ? FROM tj_push_subs WHERE user_id=?')
                    ->execute(['friend|' . $row['id'], $row['created_at'], $sender, mb_substr($title, 0, 300),
                        json_encode(['kind'=>'friend_message', 'id'=>$row['id'], 'friendId'=>$me['public_id']]), $peer]);
            }
        } elseif ($row['kind'] !== $kind || $row['title'] !== $title
            || ($row['activity_date'] ?? '') !== $date || (int)$row['amount'] !== $amount) {
            tj_tx_rollback($db); tj_fail(409, 'client_id_conflict');
        }
        tj_tx_commit($db);
    } catch (Throwable $e) {
        tj_tx_rollback($db);
        throw $e;
    }
    $row['peer_username'] = $friend['username'];
    $row['peer_display'] = $friend['display_id'];
    $row['friend_id'] = $friend['public_id'];
    tj_json(tj_friend_activity_row($row, $id), $created ? 201 : 200);
}

function tj_friend_activity_update(string $key): void {
    $id = (int)tj_require_user()['id'];
    $body = tj_body();
    if (array_diff(array_keys($body), ['done', 'date']) || !is_bool($body['done'] ?? null)) tj_fail(400, 'validation_error');
    $db = tj_db();
    tj_tx_begin($db);
    try {
        $lock = tj_driver() === 'mysql' ? ' FOR UPDATE' : '';
        $q = $db->prepare(tj_friend_activity_query() . ' AND a.id=?' . $lock);
        $q->execute([$id, $id, $id, $key]);
        $row = $q->fetch();
        if (!$row) { tj_tx_rollback($db); tj_fail(404, 'not_found'); }
        if ($row['kind'] === 'message') { tj_tx_rollback($db); tj_fail(400, 'validation_error'); }
        if ($row['kind'] === 'habit') {
            $day = $body['date'] ?? tj_friend_day();
            if (!is_string($day) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $day, $m) || !checkdate((int)$m[2], (int)$m[3], (int)$m[1])) {
                tj_tx_rollback($db); tj_fail(400, 'validation_error');
            }
            $days = array_fill_keys(json_decode($row['completed_dates'] ?? '[]', true) ?: [], true);
            if ($body['done']) $days[$day] = true; else unset($days[$day]);
            ksort($days);
            $row['completed_dates'] = json_encode(array_keys($days));
            $db->prepare('UPDATE tj_friend_activities SET completed_dates=? WHERE id=?')->execute([$row['completed_dates'], $key]);
        } else {
            $row['done'] = (int)$body['done'];
            $db->prepare('UPDATE tj_friend_activities SET done=? WHERE id=?')->execute([$row['done'], $key]);
        }
        tj_tx_commit($db);
    } catch (Throwable $e) {
        tj_tx_rollback($db);
        throw $e;
    }
    tj_json(tj_friend_activity_row($row, $id));
}
