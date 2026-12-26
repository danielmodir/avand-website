<?php
declare(strict_types=1);

function tj_savings_goal_row(array $row): array {
    return ['id'=>(int)$row['id'], 'client_id'=>$row['client_id'], 'name'=>$row['name'],
        'target_toman'=>(int)$row['target_toman']];
}

function tj_savings_movement_row(array $row): array {
    return ['request_id'=>$row['request_id'], 'account_id'=>(int)$row['account_id'],
        'amount_toman'=>(int)$row['amount_toman'],
        'source_goal_id'=>$row['source_goal_id'] === null ? null : (int)$row['source_goal_id'],
        'destination_goal_id'=>$row['destination_goal_id'] === null ? null : (int)$row['destination_goal_id'],
        'created_at'=>str_replace(' ', 'T', $row['created_at']) . 'Z'];
}

function tj_savings_amount($raw): int {
    if (!is_int($raw) || $raw < 1 || $raw > TJ_FINANCE_MAX_TOMAN) tj_fail(400, 'invalid_amount');
    return $raw;
}

function tj_savings_list(): void {
    $uid = (int)tj_require_user()['id']; $db = tj_db();
    $q = $db->prepare('SELECT * FROM tj_finance_savings_goals WHERE user_id=? ORDER BY id');
    $q->execute([$uid]); $goals = array_map('tj_savings_goal_row', $q->fetchAll());
    $q = $db->prepare('SELECT * FROM tj_finance_savings_movements WHERE user_id=? ORDER BY id DESC');
    $q->execute([$uid]);
    tj_json(['goals'=>$goals, 'movements'=>array_map('tj_savings_movement_row', $q->fetchAll())]);
}

function tj_savings_goal_create(): void {
    $uid = (int)tj_require_user()['id']; $body = tj_body();
    $clientId = tj_finance_text($body['client_id'] ?? null, 80, true);
    $name = tj_finance_text($body['name'] ?? null, 100, true);
    $target = tj_savings_amount($body['target_toman'] ?? null);
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db, $uid);
    $q = $db->prepare('SELECT * FROM tj_finance_savings_goals WHERE user_id=? AND client_id=?');
    $q->execute([$uid, $clientId]); $old = $q->fetch();
    if ($old) {
        if ($old['name'] !== $name || (int)$old['target_toman'] !== $target) {
            tj_tx_rollback($db); tj_fail(409, 'request_conflict');
        }
        tj_tx_commit($db); tj_json(tj_savings_goal_row($old));
    }
    $db->prepare('INSERT INTO tj_finance_savings_goals (user_id,client_id,name,target_toman) VALUES (?,?,?,?)')
       ->execute([$uid, $clientId, $name, $target]);
    $id = (int)$db->lastInsertId();
    tj_tx_commit($db);
    tj_json(['id'=>$id, 'client_id'=>$clientId, 'name'=>$name, 'target_toman'=>$target], 201);
}

function tj_savings_movement_create(): void {
    $uid = (int)tj_require_user()['id']; $body = tj_body();
    $requestId = tj_finance_text($body['request_id'] ?? null, 80, true);
    $amount = tj_savings_amount($body['amount_toman'] ?? null);
    $account = tj_finance_id($body['account_id'] ?? null);
    $source = isset($body['source_goal_id']) ? tj_finance_id($body['source_goal_id']) : null;
    $destination = isset($body['destination_goal_id']) ? tj_finance_id($body['destination_goal_id']) : null;
    if ($source === $destination) tj_fail(400, 'validation_error');
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db, $uid);
    $q = $db->prepare('SELECT * FROM tj_finance_savings_movements WHERE user_id=? AND request_id=?');
    $q->execute([$uid, $requestId]);
    if ($old = $q->fetch()) {
        $row = tj_savings_movement_row($old);
        if ([$row['account_id'], $row['source_goal_id'], $row['destination_goal_id'], $row['amount_toman']]
            !== [$account, $source, $destination, $amount]) {
            tj_tx_rollback($db); tj_fail(409, 'request_conflict');
        }
        tj_tx_commit($db); tj_json($row);
    }
    $q = $db->prepare('SELECT id FROM tj_finance_accounts WHERE user_id=? AND id=? AND archived_at IS NULL');
    $q->execute([$uid, $account]);
    if (!$q->fetchColumn()) { tj_tx_rollback($db); tj_fail(404, 'account_not_found'); }
    $q = $db->prepare('SELECT id FROM tj_finance_savings_goals WHERE user_id=? AND id=?');
    foreach ([$source, $destination] as $goal) {
        if ($goal === null) continue;
        $q->execute([$uid, $goal]);
        if (!$q->fetchColumn()) { tj_tx_rollback($db); tj_fail(404, 'savings_goal_not_found'); }
    }
    $q = $db->prepare('SELECT account_id,source_goal_id,destination_goal_id,amount_toman
        FROM tj_finance_savings_movements WHERE user_id=? ORDER BY id');
    $q->execute([$uid]);
    $reserved = 0; $sourceReserved = 0; $destinationReserved = 0;
    while ($row = $q->fetch()) {
        $rowSource = $row['source_goal_id'] === null ? null : (int)$row['source_goal_id'];
        $rowDestination = $row['destination_goal_id'] === null ? null : (int)$row['destination_goal_id'];
        $rowAmount = (int)$row['amount_toman'];
        if ($destination !== null) {
            if ($rowDestination === $destination) $destinationReserved += $rowAmount;
            if ($rowSource === $destination) $destinationReserved -= $rowAmount;
        }
        if ((int)$row['account_id'] !== $account) continue;
        if ($rowSource === null) $reserved += $rowAmount;
        if ($rowDestination === null) $reserved -= $rowAmount;
        if ($source !== null) {
            if ($rowDestination === $source) $sourceReserved += $rowAmount;
            if ($rowSource === $source) $sourceReserved -= $rowAmount;
        }
    }
    if ($source !== null && $sourceReserved < $amount) {
        tj_tx_rollback($db); tj_fail(409, 'savings_insufficient_reserved');
    }
    if ($source === null && tj_finance_balance($db, $uid, $account) - $reserved < $amount) {
        tj_tx_rollback($db); tj_fail(409, 'savings_insufficient_free');
    }
    if ($destination !== null && $destinationReserved + $amount > TJ_FINANCE_MAX_TOMAN) {
        tj_tx_rollback($db); tj_fail(409, 'balance_limit');
    }
    $created = tj_now();
    $db->prepare('INSERT INTO tj_finance_savings_movements
        (user_id,request_id,account_id,source_goal_id,destination_goal_id,amount_toman,created_at)
        VALUES (?,?,?,?,?,?,?)')->execute([$uid, $requestId, $account, $source, $destination, $amount, $created]);
    tj_tx_commit($db);
    tj_json(tj_savings_movement_row(['request_id'=>$requestId, 'account_id'=>$account,
        'source_goal_id'=>$source, 'destination_goal_id'=>$destination, 'amount_toman'=>$amount, 'created_at'=>$created]), 201);
}
