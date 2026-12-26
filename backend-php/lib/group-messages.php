<?php
declare(strict_types=1);

function tj_group_message_payload(array $row, array $viewer): array {
    return [
        'id' => (string)$row['id'],
        'name' => $row['username'] ? '@' . $row['username'] : 'TJ-' . $row['display_id'],
        'mine' => (int)$row['sender_id'] === (int)$viewer['id'],
        'text' => $row['message'],
        'createdAt' => str_replace(' ', 'T', $row['created_at']) . 'Z',
    ];
}

function tj_group_messages_list(string $groupId): void {
    $me = tj_require_user();
    $group = tj_group_mine($me, $groupId);
    $query = tj_db()->prepare('SELECT m.*, u.username, u.display_id FROM tj_group_messages m JOIN tj_users u ON u.id = m.sender_id WHERE m.group_id = ? ORDER BY m.id DESC LIMIT 100');
    $query->execute([$group['id']]);
    tj_json(array_map(fn($row) => tj_group_message_payload($row, $me), array_reverse($query->fetchAll())));
}

function tj_group_message_create(string $groupId): void {
    $me = tj_require_user();
    $body = tj_body();
    $client = $body['clientId'] ?? null;
    $message = is_string($body['text'] ?? null) ? trim($body['text']) : '';
    if (!is_string($client) || !preg_match('/^[A-Za-z0-9_-]{1,80}$/D', $client) || $message === '' || mb_strlen($message) > 1000) {
        tj_fail(400, 'validation_error');
    }
    $db = tj_db();
    tj_tx_begin($db);
    try {
        $group = tj_group_mine($me, $groupId, true);
        $find = $db->prepare('SELECT * FROM tj_group_messages WHERE group_id = ? AND sender_id = ? AND client_id = ?');
        $keys = [$group['id'], $me['id'], $client];
        $find->execute($keys);
        $row = $find->fetch();
        $created = !$row;
        if ($row && $row['message'] !== $message) {
            tj_tx_rollback($db);
            tj_fail(409, 'idempotency_conflict');
        }
        if ($created) {
            $db->prepare('INSERT INTO tj_group_messages (group_id, sender_id, client_id, message, created_at) VALUES (?, ?, ?, ?, ?)')
                ->execute([...$keys, $message, tj_now()]);
            $find->execute($keys);
            $row = $find->fetch();
        }
        tj_tx_commit($db);
    } catch (Throwable $error) {
        tj_tx_rollback($db);
        throw $error;
    }
    tj_json(tj_group_message_payload($row + $me, $me), $created ? 201 : 200);
}
