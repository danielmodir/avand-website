<?php

function tj_recurrence_row(array $row): array {
    return [
        'client_id'=>$row['client_id'], 'name'=>$row['name'], 'kind'=>$row['kind'],
        'amount_toman'=>(int)$row['amount_toman'], 'account_id'=>(int)$row['account_id'],
        'frequency'=>$row['frequency'], 'start_date'=>$row['start_date'], 'end_date'=>$row['end_date'],
        'reminder_time'=>$row['reminder_time'], 'paused'=>(bool)$row['paused'], 'revision'=>(int)$row['revision'],
    ];
}

function tj_recurrence_history_row(array $row): array {
    return [
        'client_id'=>$row['client_id'], 'due_date'=>$row['due_date'],
        'transaction_id'=>(int)$row['transaction_id'], 'transaction_request_id'=>$row['request_id'],
        'linked'=>(bool)$row['linked'],
    ];
}

function tj_recurrence_history_query(PDO $db, string $where): PDOStatement {
    return $db->prepare("SELECT s.client_id, o.due_date, o.transaction_id, o.linked, t.request_id
        FROM tj_finance_recurrence_occurrences o
        JOIN tj_finance_recurrences s ON s.id=o.schedule_id AND s.user_id=o.user_id
        JOIN tj_finance_transactions t ON t.id=o.transaction_id AND t.user_id=o.user_id
        WHERE o.user_id=? $where");
}

function tj_recurrence_find(PDO $db, int $uid, string $clientId) {
    $q = $db->prepare('SELECT * FROM tj_finance_recurrences WHERE user_id=? AND client_id=?');
    $q->execute([$uid,$clientId]);
    return $q->fetch();
}

function tj_recurrence_fail(PDO $db, int $status, string $code): void {
    tj_tx_rollback($db);
    tj_fail($status, $code);
}

function tj_recurrence_list(): void {
    $uid = (int)tj_require_user()['id']; $db = tj_db();
    $q = $db->prepare('SELECT * FROM tj_finance_recurrences WHERE user_id=? ORDER BY id');
    $q->execute([$uid]);
    $rows = array_map('tj_recurrence_row', $q->fetchAll());
    $q = tj_recurrence_history_query($db, 'ORDER BY o.due_date DESC, o.id DESC');
    $q->execute([$uid]);
    tj_json(['schedules'=>$rows,'history'=>array_map('tj_recurrence_history_row',$q->fetchAll())]);
}

function tj_recurrence_create(): void {
    $uid = (int)tj_require_user()['id']; $b = tj_body();
    $clientId = tj_finance_text($b['client_id'] ?? null, 80, true);
    $name = tj_finance_text($b['name'] ?? null, 100, true);
    $amount = $b['amount_toman'] ?? null;
    if (!is_int($amount) || $amount < 1 || $amount > TJ_FINANCE_MAX_TOMAN) tj_fail(400,'invalid_amount');
    $account = tj_finance_id($b['account_id'] ?? null);
    $start = tj_finance_budget_date($b['start_date'] ?? null)->format('Y-m-d');
    $end = isset($b['end_date']) ? tj_finance_budget_date($b['end_date'])->format('Y-m-d') : null;
    $reminder = tj_finance_text($b['reminder_time'] ?? '', 5);
    $kind = $b['kind'] ?? null; $frequency = $b['frequency'] ?? null;
    if (!in_array($kind,['income','expense'],true) || !in_array($frequency,['daily','weekly','monthly'],true)
        || ($end !== null && $end < $start)
        || ($reminder !== '' && !preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D',$reminder))) tj_fail(400,'validation_error');
    $fields = ['client_id'=>$clientId, 'name'=>$name, 'kind'=>$kind, 'amount_toman'=>$amount,
        'account_id'=>$account, 'frequency'=>$frequency, 'start_date'=>$start, 'end_date'=>$end,
        'reminder_time'=>$reminder];
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db,$uid);
    $old = tj_recurrence_find($db,$uid,$clientId);
    if ($old) {
        $row = tj_recurrence_row($old);
        if (array_intersect_key($row,$fields) !== $fields) tj_recurrence_fail($db,409,'request_conflict');
        tj_tx_commit($db);
        tj_json($row);
    }
    $q = $db->prepare('SELECT id FROM tj_finance_accounts WHERE user_id=? AND id=? AND archived_at IS NULL');
    $q->execute([$uid,$account]);
    if (!$q->fetch()) tj_recurrence_fail($db,404,'account_not_found');
    $db->prepare('INSERT INTO tj_finance_recurrences
        (user_id,client_id,name,kind,amount_toman,account_id,frequency,start_date,end_date,reminder_time)
        VALUES (?,?,?,?,?,?,?,?,?,?)')->execute(array_merge([$uid],array_values($fields)));
    tj_tx_commit($db);
    tj_json($fields + ['paused'=>false,'revision'=>0],201);
}

function tj_recurrence_pause(): void {
    $uid = (int)tj_require_user()['id']; $b = tj_body();
    $clientId = tj_finance_text($b['client_id'] ?? null, 80, true);
    $paused = $b['paused'] ?? null; $revision = $b['revision'] ?? null;
    if (!is_bool($paused) || !is_int($revision) || $revision < 0) tj_fail(400,'validation_error');
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db,$uid);
    $row = tj_recurrence_find($db,$uid,$clientId);
    if (!$row) tj_recurrence_fail($db,404,'financeRecurrenceMissing');
    $row = tj_recurrence_row($row);
    if ($row['revision'] === $revision) {
        $db->prepare('UPDATE tj_finance_recurrences SET paused=?,revision=? WHERE user_id=? AND client_id=?')
            ->execute([(int)$paused,$revision+1,$uid,$clientId]);
        $row['paused'] = $paused;
        $row['revision']++;
    } elseif ($row['revision'] !== $revision + 1 || $row['paused'] !== $paused) {
        tj_recurrence_fail($db,409,'request_conflict');
    }
    tj_tx_commit($db);
    tj_json($row);
}

function tj_recurrence_matches(array $row, DateTimeImmutable $day): bool {
    $start = tj_finance_budget_date($row['start_date']);
    if ($day < $start || ($row['end_date'] !== null && $day->format('Y-m-d') > $row['end_date'])) return false;
    if ($row['frequency'] === 'daily') return true;
    if ($row['frequency'] === 'weekly') return $start->diff($day)->days % 7 === 0;
    $months = ((int)$day->format('Y') - (int)$start->format('Y')) * 12
        + (int)$day->format('n') - (int)$start->format('n');
    return tj_finance_budget_period_start($start,'monthly',$months) == $day;
}

function tj_recurrence_confirm(): void {
    $uid = (int)tj_require_user()['id']; $b = tj_body();
    $clientId = tj_finance_text($b['client_id'] ?? null, 80, true);
    $day = tj_finance_budget_date($b['due_date'] ?? null);
    $due = $day->format('Y-m-d');
    $link = isset($b['transaction_request_id']) ? tj_finance_text($b['transaction_request_id'],80,true) : null;
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db,$uid);
    $row = tj_recurrence_find($db,$uid,$clientId);
    if (!$row) tj_recurrence_fail($db,404,'financeRecurrenceMissing');
    $id = (int)$row['id'];
    $q = tj_recurrence_history_query($db, 'AND o.schedule_id=? AND o.due_date=?');
    $q->execute([$uid,$id,$due]);
    if ($old = $q->fetch()) {
        $old = tj_recurrence_history_row($old);
        if ($old['linked'] !== ($link !== null) || ($link !== null && $old['transaction_request_id'] !== $link)) {
            tj_recurrence_fail($db,409,'request_conflict');
        }
        tj_tx_commit($db);
        tj_json($old);
    }
    $today = (new DateTimeImmutable('now',new DateTimeZone('Asia/Tehran')))->format('Y-m-d');
    if ($row['paused'] || $due > $today || !tj_recurrence_matches($row,$day)) {
        tj_recurrence_fail($db,409,'financeRecurrenceNotDue');
    }
    if ($link !== null) {
        $q = $db->prepare("SELECT t.id FROM tj_finance_transactions t
            JOIN tj_finance_entries e ON e.transaction_id=t.id AND e.user_id=t.user_id
            JOIN tj_finance_accounts a ON a.id=e.account_id AND a.user_id=e.user_id
            WHERE t.user_id=? AND t.request_id=? AND t.kind=? AND t.amount_toman=? AND a.id=? AND a.kind='bank'");
        $q->execute([$uid,$link,$row['kind'],$row['amount_toman'],$row['account_id']]);
        if (!($txId = $q->fetchColumn())) tj_recurrence_fail($db,400,'financeRecurrenceInvalidLink');
        $q = $db->prepare('SELECT id FROM tj_finance_recurrence_occurrences WHERE user_id=? AND transaction_id=?');
        $q->execute([$uid,$txId]);
        if ($q->fetch()) tj_recurrence_fail($db,409,'request_conflict');
        $requestId = $link;
    } else {
        $requestId = "recurrence-$id-$due";
        [$txId] = tj_finance_post($db,$uid,$requestId,$row['kind'],(int)$row['amount_toman'],
            (int)$row['account_id'],null,null,$row['name'],$requestId,null);
    }
    $db->prepare('INSERT INTO tj_finance_recurrence_occurrences (user_id,schedule_id,due_date,transaction_id,linked)
        VALUES (?,?,?,?,?)')->execute([$uid,$id,$due,$txId,(int)($link !== null)]);
    tj_tx_commit($db);
    tj_json(tj_recurrence_history_row(['client_id'=>$clientId,'due_date'=>$due,'transaction_id'=>$txId,
        'request_id'=>$requestId,'linked'=>$link !== null]),201);
}
