<?php
declare(strict_types=1);

function tj_finance_debt_amount($value): int {
    if (!is_int($value) || $value < 1 || $value > TJ_FINANCE_MAX_TOMAN) tj_fail(400, 'invalid_amount');
    return $value;
}

function tj_finance_debt_history(PDO $db, int $uid, ?int $debtId = null): array {
    $sql = 'SELECT s.id,s.debt_id,t.id AS transaction_id,t.request_id,t.amount_toman,t.occurred_at
        FROM tj_finance_debt_settlements s JOIN tj_finance_transactions t ON t.id=s.transaction_id
        JOIN tj_finance_debts d ON d.id=s.debt_id WHERE d.user_id=? AND t.user_id=?';
    $params = [$uid, $uid];
    if ($debtId !== null) { $sql .= ' AND d.id=?'; $params[] = $debtId; }
    $q = $db->prepare($sql . ' ORDER BY s.id DESC');
    $q->execute($params);
    $history = [];
    foreach ($q->fetchAll() as $row) {
        $history[(int)$row['debt_id']][] = [
            'id'=>(int)$row['id'], 'transaction_id'=>(int)$row['transaction_id'],
            'request_id'=>$row['request_id'], 'amount_toman'=>(int)$row['amount_toman'],
            'occurred_at'=>str_replace(' ', 'T', $row['occurred_at']) . 'Z',
        ];
    }
    return $history;
}

function tj_finance_debt_row(array $row, array $history): array {
    $row['id'] = (int)$row['id'];
    $row['principal_toman'] = (int)$row['principal_toman'];
    $row['settlements'] = $history[$row['id']] ?? [];
    $row['remaining_toman'] = $row['principal_toman'] - array_sum(array_column($row['settlements'], 'amount_toman'));
    $row['remind'] = (bool)$row['remind'] && $row['remaining_toman'] > 0;
    unset($row['user_id']);
    return $row;
}

function tj_finance_debts_list(): void {
    $me = tj_require_user(); $db = tj_db(); $uid = (int)$me['id'];
    $q = $db->prepare('SELECT * FROM tj_finance_debts WHERE user_id=? ORDER BY id DESC');
    $q->execute([$uid]);
    $rows = $q->fetchAll();
    $history = tj_finance_debt_history($db, $uid);
    tj_json(['debts'=>array_map(fn($row) => tj_finance_debt_row($row, $history), $rows)]);
}

function tj_finance_debt_create(): void {
    $me = tj_require_user(); $body = tj_body(); $uid = (int)$me['id'];
    $clientId = tj_finance_text($body['client_id'] ?? null, 80, true);
    if (str_starts_with($clientId, 'peer-')) tj_fail(400, 'reserved_client_id');
    $kind = $body['kind'] ?? null;
    if (!in_array($kind, ['debt','receivable'], true)) tj_fail(400, 'validation_error');
    $person = tj_finance_text($body['person'] ?? null, 100, true);
    $subject = tj_finance_text($body['subject'] ?? null, 160, true);
    $principal = tj_finance_debt_amount($body['principal_toman'] ?? null);
    $due = isset($body['due_date']) ? tj_finance_budget_date($body['due_date'])->format('Y-m-d') : null;
    $remind = array_key_exists('remind', $body) ? $body['remind'] : false;
    if (!is_bool($remind) || ($remind && $due === null)) tj_fail(400, 'validation_error');
    $friend = $body['friend_id'] ?? null;
    if ($friend !== null && (!is_string($friend) || !preg_match('/^[a-f0-9]{32}$/D', $friend))) tj_fail(400, 'validation_error');

    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db, $uid);
    $q = $db->prepare('SELECT * FROM tj_finance_debts WHERE user_id=? AND client_id=?');
    $q->execute([$uid, $clientId]);
    if ($old = $q->fetch()) {
        if ([$old['kind'],$old['person'],$old['subject'],(int)$old['principal_toman'],$old['due_date'],(bool)$old['remind'],$old['friend_id']]
            !== [$kind,$person,$subject,$principal,$due,$remind,$friend]) {
            tj_tx_rollback($db); tj_fail(409, 'request_conflict');
        }
        $row = tj_finance_debt_row($old, tj_finance_debt_history($db, $uid, (int)$old['id']));
        tj_tx_commit($db); tj_json($row);
    }
    if ($friend !== null) {
        $friendQuery = $db->prepare("SELECT id FROM tj_users WHERE public_id=? AND status='active'");
        $friendQuery->execute([$friend]);
        $other = (int)$friendQuery->fetchColumn();
        if (!$other || $other === $uid || !tj_social_are_friends($uid, $other)) {
            tj_tx_rollback($db); tj_fail(404, 'friend_not_found');
        }
    }
    $db->prepare('INSERT INTO tj_finance_debts
        (user_id,client_id,kind,person,subject,principal_toman,due_date,remind,friend_id) VALUES (?,?,?,?,?,?,?,?,?)')
        ->execute([$uid,$clientId,$kind,$person,$subject,$principal,$due,(int)$remind,$friend]);
    $q->execute([$uid, $clientId]);
    $row = tj_finance_debt_row($q->fetch(), []);
    tj_tx_commit($db); tj_json($row, 201);
}

function tj_finance_debt_settle(): void {
    $me = tj_require_user(); $body = tj_body(); $uid = (int)$me['id'];
    $debtId = tj_finance_id($body['debt_id'] ?? null);
    $accountId = tj_finance_id($body['account_id'] ?? null);
    $requestId = tj_finance_text($body['request_id'] ?? null, 80, true);
    $amount = tj_finance_debt_amount($body['amount_toman'] ?? null);
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db, $uid);
    $q = $db->prepare('SELECT * FROM tj_finance_debts WHERE user_id=? AND id=?');
    $q->execute([$uid, $debtId]);
    $debt = $q->fetch();
    if (!$debt) { tj_tx_rollback($db); tj_fail(404, 'debt_not_found'); }
    $row = tj_finance_debt_row($debt, tj_finance_debt_history($db, $uid, $debtId));
    $retry = in_array($requestId, array_column($row['settlements'], 'request_id'), true);
    if (!$retry && $amount > $row['remaining_toman']) {
        tj_tx_rollback($db); tj_fail(400, 'settlement_exceeds_remaining');
    }
    $kind = $row['kind'] === 'debt' ? 'debt_payment' : 'debt_receipt';
    [$txId] = tj_finance_post($db, $uid, $requestId, $kind, $amount, $accountId, null, null,
        '', 'debt:' . $debtId, $body['occurred_at'] ?? null);
    if (!$retry) {
        $db->prepare('INSERT INTO tj_finance_debt_settlements (debt_id,transaction_id) VALUES (?,?)')
            ->execute([$debtId, $txId]);
        $row = tj_finance_debt_row($debt, tj_finance_debt_history($db, $uid, $debtId));
    }
    tj_tx_commit($db); tj_json($row, $retry ? 200 : 201);
}
