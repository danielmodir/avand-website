<?php
declare(strict_types=1);

/* Private, owner-scoped ledger. Amounts are integer toman; no finance row
 * enters the general /sync document, and no group endpoint can read it. */
const TJ_FINANCE_MAX_TOMAN = 9000000000000000;

// Called only inside the locked friend-activity transaction. Acceptance records
// obligations; money moves exclusively through the existing settlement API.
function tj_finance_accept_friend_debt(PDO $db, array $activity, int $recipient): void {
    $sender = (int)$activity['sender_id'];
    $q = $db->prepare('SELECT id,public_id,username,display_id FROM tj_users WHERE id IN (?,?) ORDER BY id');
    $q->execute([$sender, $recipient]);
    $users = [];
    foreach ($q->fetchAll() as $user) $users[(int)$user['id']] = $user;
    if (count($users) !== 2) throw new RuntimeException('Missing debt participant');
    $client = 'peer-' . $activity['id'];
    $existing = $db->prepare('SELECT * FROM tj_finance_debts WHERE user_id=? AND client_id=?');
    $insert = $db->prepare('INSERT INTO tj_finance_debts
        (user_id,client_id,kind,person,subject,principal_toman,due_date,remind,friend_id) VALUES (?,?,?,?,?,?,?,?,?)');
    foreach ([$sender, $recipient] as $owner) {
        $peer = $users[$owner === $sender ? $recipient : $sender];
        $debtor = ($activity['debt_direction'] ?? 'recipient') === 'sender' ? $sender : $recipient;
        $kind = $owner === $debtor ? 'debt' : 'receivable';
        $person = $peer['username'] ? '@' . $peer['username'] : 'TJ-' . $peer['display_id'];
        $expected = [$kind, $person, $activity['title'], (int)$activity['amount'], $activity['activity_date'] ?: null, 0, $peer['public_id']];
        $existing->execute([$owner, $client]);
        if ($old = $existing->fetch()) {
            if ([$old['kind'], $old['person'], $old['subject'], (int)$old['principal_toman'], $old['due_date'], (int)$old['remind'], $old['friend_id']] !== $expected) {
                tj_tx_rollback($db); tj_fail(409, 'request_conflict');
            }
            continue;
        }
        $insert->execute(array_merge([$owner, $client], $expected));
    }
}

function tj_finance_text($value, int $max, bool $required = false): string {
    if (!is_string($value) || mb_strlen($value) > $max || ($required && trim($value) === '')) tj_fail(400, 'validation_error');
    return trim($value);
}

function tj_finance_id($value): int {
    if (!is_int($value) || $value < 1) tj_fail(400, 'validation_error');
    return $value;
}

function tj_finance_lock_user(PDO $db, int $uid): void {
    if (tj_driver() !== 'mysql') return; // SQLite BEGIN IMMEDIATE owns the write lock.
    $q = $db->prepare('SELECT id FROM tj_users WHERE id=? FOR UPDATE');
    $q->execute([$uid]);
}

function tj_finance_balance(PDO $db, int $uid, int $accountId): int {
    $q = $db->prepare('SELECT COALESCE(SUM(amount_toman),0) FROM tj_finance_entries WHERE user_id=? AND account_id=?');
    $q->execute([$uid, $accountId]);
    return (int)$q->fetchColumn();
}

function tj_finance_state(): void {
    $me = tj_require_user(); $db = tj_db(); $uid = (int)$me['id'];
    $limit=filter_var($_GET['limit']??'100',FILTER_VALIDATE_INT);
    if($limit===false||$limit<1||$limit>100)tj_fail(400,'validation_error');
    $before=null;
    if(isset($_GET['before_id'])){
        $before=filter_var($_GET['before_id'],FILTER_VALIDATE_INT);
        if($before===false||$before<1)tj_fail(400,'validation_error');
    }
    $q=$db->prepare('SELECT account_id,SUM(amount_toman) AS balance FROM tj_finance_entries WHERE user_id=? GROUP BY account_id');
    $q->execute([$uid]);$balances=[];foreach($q->fetchAll() as $row)$balances[(int)$row['account_id']]=(int)$row['balance'];
    $q = $db->prepare('SELECT id,client_id,name,kind,color,icon,archived_at FROM tj_finance_accounts WHERE user_id=? ORDER BY id');
    $q->execute([$uid]); $accounts = [];
    foreach ($q->fetchAll() as $a) {
        $a['id'] = (int)$a['id']; $a['archived'] = $a['archived_at'] !== null;
        unset($a['archived_at']); $a['balance_toman'] = $balances[$a['id']]??0;
        $accounts[] = $a;
    }
    $q = $db->prepare('SELECT id,client_id,name,kind,parent_id,color,icon,archived_at FROM tj_finance_categories WHERE user_id=? ORDER BY id');
    $q->execute([$uid]); $categories = [];
    foreach ($q->fetchAll() as $c) {
        $c['id'] = (int)$c['id'];$c['parent_id'] = $c['parent_id'] === null ? null : (int)$c['parent_id'];
        $c['archived'] = $c['archived_at'] !== null;unset($c['archived_at']);$categories[] = $c;
    }
    $where='user_id=?';$args=[$uid];
    if($before!==null){
        $q=$db->prepare('SELECT occurred_at FROM tj_finance_transactions WHERE user_id=? AND id=?');$q->execute([$uid,$before]);$anchor=$q->fetch();
        if(!$anchor)tj_fail(404,'not_found');
        $where.=' AND (occurred_at<? OR (occurred_at=? AND id<?))';array_push($args,$anchor['occurred_at'],$anchor['occurred_at'],$before);
    }
    $q=$db->prepare('SELECT id,request_id,kind,amount_toman,occurred_at,category_id,note,source_id FROM tj_finance_transactions WHERE '.$where.' ORDER BY occurred_at DESC,id DESC LIMIT '.($limit+1));
    $q->execute($args);$rows=$q->fetchAll();$hasMore=count($rows)>$limit;$rows=array_slice($rows,0,$limit);$entries=[];
    if($rows){
        $ids=array_column($rows,'id');$placeholders=implode(',',array_fill(0,count($ids),'?'));
        $q=$db->prepare('SELECT transaction_id,account_id,amount_toman FROM tj_finance_entries WHERE user_id=? AND transaction_id IN ('.$placeholders.') ORDER BY id');
        $q->execute(array_merge([$uid],$ids));foreach($q->fetchAll() as $entry)$entries[$entry['transaction_id']][]=['account_id'=>(int)$entry['account_id'],'amount_toman'=>(int)$entry['amount_toman']];
    }
    $transactions=[];
    foreach($rows as $t){
        $t['id']=(int)$t['id'];$t['amount_toman']=(int)$t['amount_toman'];$t['category_id']=$t['category_id']===null?null:(int)$t['category_id'];
        $t['occurred_at']=str_replace(' ','T',$t['occurred_at']).'Z';$t['entries']=$entries[$t['id']]??[];$transactions[]=$t;
    }
    tj_json(['currency'=>'TOMAN','wallet_balance_toman'=>array_sum(array_column($accounts,'balance_toman')),
        'accounts'=>$accounts,'categories'=>$categories,'transactions'=>$transactions,
        'transaction_page'=>['limit'=>$limit,'has_more'=>$hasMore,'next_before_id'=>$hasMore?(int)end($rows)['id']:null]]);
}

function tj_finance_category_create(): void {
    $me = tj_require_user(); $b = tj_body(); $uid = (int)$me['id'];
    $clientId = tj_finance_text($b['client_id'] ?? null, 80, true);
    $name = tj_finance_text($b['name'] ?? null, 100, true);
    $kind = $b['kind'] ?? null;
    if (!in_array($kind,['income','expense'],true)) tj_fail(400,'validation_error');
    $parentId = isset($b['parent_id']) ? tj_finance_id($b['parent_id']) : null;
    $color = tj_finance_text($b['color'] ?? '',32);
    $icon = tj_finance_text($b['icon'] ?? '',40);
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db,$uid);
    $q = $db->prepare('SELECT * FROM tj_finance_categories WHERE user_id=? AND client_id=?');
    $q->execute([$uid,$clientId]); $old = $q->fetch();
    if ($old) {
        if ([$old['name'],$old['kind'],$old['parent_id'] === null ? null : (int)$old['parent_id'],$old['color'],$old['icon']]
            !== [$name,$kind,$parentId,$color,$icon]) { tj_tx_rollback($db); tj_fail(409,'request_conflict'); }
        $id = (int)$old['id']; tj_tx_commit($db);
        tj_json(['id'=>$id,'client_id'=>$clientId,'name'=>$name,'kind'=>$kind,'parent_id'=>$parentId,
            'color'=>$color,'icon'=>$icon,'archived'=>$old['archived_at']!==null]);
    }
    if ($parentId !== null) {
        $q = $db->prepare('SELECT parent_id FROM tj_finance_categories WHERE user_id=? AND id=? AND kind=? AND archived_at IS NULL');
        $q->execute([$uid,$parentId,$kind]); $parent = $q->fetch();
        if (!$parent) { tj_tx_rollback($db); tj_fail(404,'category_not_found'); }
        if ($parent['parent_id'] !== null) { tj_tx_rollback($db); tj_fail(400,'category_depth'); }
    }
    $db->prepare('INSERT INTO tj_finance_categories (user_id,client_id,name,kind,parent_id,color,icon) VALUES (?,?,?,?,?,?,?)')
       ->execute([$uid,$clientId,$name,$kind,$parentId,$color,$icon]);
    $id = (int)$db->lastInsertId(); tj_tx_commit($db);
    tj_json(['id'=>$id,'client_id'=>$clientId,'name'=>$name,'kind'=>$kind,'parent_id'=>$parentId,
        'color'=>$color,'icon'=>$icon,'archived'=>false],201);
}

function tj_finance_account_create(): void {
    $me = tj_require_user(); $b = tj_body(); $uid = (int)$me['id'];
    $clientId = tj_finance_text($b['client_id'] ?? null, 80, true);
    $name = tj_finance_text($b['name'] ?? null, 100, true);
    $kind = $b['kind'] ?? null;
    if (!in_array($kind, ['bank','cash','savings','other'], true)) tj_fail(400, 'validation_error');
    $color = tj_finance_text($b['color'] ?? '', 32);
    $icon = tj_finance_text($b['icon'] ?? '', 40);
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db, $uid);
    $q = $db->prepare('SELECT * FROM tj_finance_accounts WHERE user_id=? AND client_id=?');
    $q->execute([$uid,$clientId]); $old = $q->fetch();
    if ($old) {
        if ([$old['name'],$old['kind'],$old['color'],$old['icon']] !== [$name,$kind,$color,$icon]) {
            tj_tx_rollback($db); tj_fail(409,'request_conflict');
        }
        $id = (int)$old['id']; $balance = tj_finance_balance($db,$uid,$id);
        tj_tx_commit($db);
        tj_json(['id'=>$id,'client_id'=>$clientId,'name'=>$name,'kind'=>$kind,'color'=>$color,'icon'=>$icon,
            'archived'=>$old['archived_at']!==null,'balance_toman'=>$balance]);
    }
    $db->prepare('INSERT INTO tj_finance_accounts (user_id,client_id,name,kind,color,icon,created_at) VALUES (?,?,?,?,?,?,?)')
       ->execute([$uid,$clientId,$name,$kind,$color,$icon,tj_now()]);
    $id = (int)$db->lastInsertId(); tj_tx_commit($db);
    tj_json(['id'=>$id,'client_id'=>$clientId,'name'=>$name,'kind'=>$kind,'color'=>$color,'icon'=>$icon,
        'archived'=>false,'balance_toman'=>0], 201);
}

function tj_finance_account_update(int $accountId): void {
    $me = tj_require_user(); $b = tj_body(); $uid = (int)$me['id'];
    if (!$b || array_diff(array_keys($b), ['name','kind','archived'])) tj_fail(400, 'validation_error');
    $fields = [];
    if (array_key_exists('name', $b)) $fields['name'] = tj_finance_text($b['name'], 100, true);
    if (array_key_exists('kind', $b)) {
        if (!in_array($b['kind'], ['bank','cash','savings','other'], true)) tj_fail(400, 'validation_error');
        $fields['kind'] = $b['kind'];
    }
    if (array_key_exists('archived', $b) && !is_bool($b['archived'])) tj_fail(400, 'validation_error');
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db, $uid);
    $q = $db->prepare('SELECT * FROM tj_finance_accounts WHERE user_id=? AND id=?');
    $q->execute([$uid, $accountId]); $row = $q->fetch();
    if (!$row) { tj_tx_rollback($db); tj_fail(404, 'account_not_found'); }
    if (array_key_exists('archived', $b)) {
        $fields['archived_at'] = $b['archived'] ? ($row['archived_at'] ?? tj_now()) : null;
    }
    $set = implode(',', array_map(static fn($field) => "$field=?", array_keys($fields)));
    $db->prepare("UPDATE tj_finance_accounts SET $set WHERE user_id=? AND id=?")
        ->execute(array_merge(array_values($fields), [$uid, $accountId]));
    $row = array_merge($row, $fields);
    $balance = tj_finance_balance($db, $uid, $accountId);
    tj_tx_commit($db);
    tj_json(['id'=>$accountId,'client_id'=>$row['client_id'],'name'=>$row['name'],'kind'=>$row['kind'],
        'color'=>$row['color'],'icon'=>$row['icon'],'archived'=>$row['archived_at']!==null,'balance_toman'=>$balance]);
}

function tj_finance_edit_clock($value): string {
    if(!is_string($value)||!preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/D',$value))tj_fail(400,'validation_error');
    try{$date=new DateTimeImmutable($value);$errors=DateTimeImmutable::getLastErrors();if($errors&&($errors['warning_count']||$errors['error_count']))tj_fail(400,'validation_error');}
    catch(Exception $e){tj_fail(400,'validation_error');}
    return $date->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
}
function tj_finance_transaction_update(): void {
    $uid=(int)tj_require_user()['id'];$body=tj_body();
    $requestId=tj_finance_text($body['request_id']??null,80,true);
    $amount=$body['amount_toman']??null;
    if(!is_int($amount)||$amount<1||$amount>TJ_FINANCE_MAX_TOMAN)tj_fail(400,'invalid_amount');
    $note=tj_finance_text($body['note']??'',2000);$date=tj_finance_edit_clock($body['occurred_at']??null);
    $expected=$body['expected']??null;
    if(!is_array($expected)||count($expected)!==3||!isset($expected['amount_toman'],$expected['note'],$expected['occurred_at'])||!is_int($expected['amount_toman'])||!is_string($expected['note'])||mb_strlen($expected['note'])>2000)tj_fail(400,'validation_error');
    $before=[$expected['amount_toman'],$expected['note'],tj_finance_edit_clock($expected['occurred_at'])];
    $db=tj_db();tj_tx_begin($db);tj_finance_lock_user($db,$uid);
    $q=$db->prepare('SELECT * FROM tj_finance_transactions WHERE user_id=? AND request_id=?');$q->execute([$uid,$requestId]);$row=$q->fetch();
    if(!$row){tj_tx_rollback($db);tj_fail(404,'transaction_not_found');}
    $current=[(int)$row['amount_toman'],$row['note'],$row['occurred_at']];
    if($current===[$amount,$note,$date]){tj_tx_commit($db);tj_json(['id'=>(int)$row['id'],'request_id'=>$requestId]);return;}
    if($current!==$before){tj_tx_rollback($db);tj_fail(409,'request_conflict');}
    if($amount!==(int)$row['amount_toman']){
        $linked=!in_array($row['kind'],['income','expense'],true)||preg_match('/^(?:debt:|installment:|recurrence:)/',$row['source_id']);
        foreach(['debt_settlements','installment_payments','recurrence_occurrences'] as $table){
            $q=$db->prepare('SELECT 1 FROM tj_finance_'.$table.' WHERE transaction_id=? LIMIT 1');$q->execute([$row['id']]);$linked=$linked||$q->fetchColumn()!==false;
        }
        if($linked){tj_tx_rollback($db);tj_fail(400,'validation_error');}
        $q=$db->prepare('SELECT * FROM tj_finance_entries WHERE user_id=? AND transaction_id=?');$q->execute([$uid,$row['id']]);$entries=$q->fetchAll();
        if(count($entries)!==1){tj_tx_rollback($db);tj_fail(400,'validation_error');}
        $entry=$entries[0];$q=$db->prepare('SELECT id FROM tj_finance_accounts WHERE user_id=? AND id=? AND archived_at IS NULL');$q->execute([$uid,$entry['account_id']]);
        if($q->fetchColumn()===false){tj_tx_rollback($db);tj_fail(404,'account_not_found');}
        $newAmount=$row['kind']==='expense'?-$amount:$amount;$delta=$newAmount-(int)$entry['amount_toman'];$balance=tj_finance_balance($db,$uid,(int)$entry['account_id'])+$delta;
        if($balance<0){tj_tx_rollback($db);tj_fail(400,'financeInsufficientFunds');}
        $q=$db->prepare('SELECT COALESCE(SUM(amount_toman),0) FROM tj_finance_entries WHERE user_id=?');$q->execute([$uid]);
        if($balance>TJ_FINANCE_MAX_TOMAN||abs((int)$q->fetchColumn()+$delta)>TJ_FINANCE_MAX_TOMAN){tj_tx_rollback($db);tj_fail(400,'balance_limit');}
        $db->prepare('UPDATE tj_finance_entries SET amount_toman=? WHERE user_id=? AND id=?')->execute([$newAmount,$uid,$entry['id']]);
    }
    // Keep creation idempotency hash unchanged for a delayed original POST.
    $db->prepare('UPDATE tj_finance_transactions SET amount_toman=?,note=?,occurred_at=? WHERE user_id=? AND id=?')->execute([$amount,$note,$date,$uid,$row['id']]);
    tj_tx_commit($db);tj_json(['id'=>(int)$row['id'],'request_id'=>$requestId]);
}

function tj_finance_transaction_delete(): void {
    $uid=(int)tj_require_user()['id'];$body=tj_body();
    $requestId=tj_finance_text($body['request_id']??null,80,true);
    $db=tj_db();tj_tx_begin($db);tj_finance_lock_user($db,$uid);
    $q=$db->prepare('SELECT id FROM tj_finance_transactions WHERE user_id=? AND request_id=?');
    $q->execute([$uid,$requestId]);$id=$q->fetchColumn();
    if($id!==false){
        $q=$db->prepare('SELECT account_id,SUM(amount_toman) AS delta FROM tj_finance_entries WHERE user_id=? AND transaction_id=? GROUP BY account_id');
        $q->execute([$uid,$id]);$deltas=$q->fetchAll();$change=0;
        foreach($deltas as $entry){
            $delta=(int)$entry['delta'];$balance=tj_finance_balance($db,$uid,(int)$entry['account_id'])-$delta;
            if($balance<0){tj_tx_rollback($db);tj_fail(400,'financeInsufficientFunds');}
            if($balance>TJ_FINANCE_MAX_TOMAN){tj_tx_rollback($db);tj_fail(400,'balance_limit');}
            $change-=$delta;
        }
        $q=$db->prepare('SELECT COALESCE(SUM(amount_toman),0) FROM tj_finance_entries WHERE user_id=?');$q->execute([$uid]);
        if(abs((int)$q->fetchColumn()+$change)>TJ_FINANCE_MAX_TOMAN){tj_tx_rollback($db);tj_fail(400,'balance_limit');}
        // Related settlement/recurrence/installment records cascade with their payment.
        $db->prepare('DELETE FROM tj_finance_entries WHERE user_id=? AND transaction_id=?')->execute([$uid,$id]);
        $db->prepare('DELETE FROM tj_finance_transactions WHERE user_id=? AND id=?')->execute([$uid,$id]);
    }
    tj_tx_commit($db);tj_json(['ok'=>true]);
}

function tj_finance_transaction_create(): void {
    $me = tj_require_user(); $b = tj_body(); $uid = (int)$me['id'];
    $requestId = tj_finance_text($b['request_id'] ?? null, 80, true);
    $kind = $b['kind'] ?? null;
    if (!in_array($kind, ['opening','income','expense','transfer'], true)) tj_fail(400,'unsupported_kind');
    $amount = $b['amount_toman'] ?? null;
    if (!is_int($amount) || $amount < 1 || $amount > TJ_FINANCE_MAX_TOMAN) tj_fail(400,'invalid_amount');
    $accountId = tj_finance_id($b['account_id'] ?? null);
    $destinationId = isset($b['destination_id']) ? tj_finance_id($b['destination_id']) : null;
    if (($kind === 'transfer') !== ($destinationId !== null) || $destinationId === $accountId) tj_fail(400,'invalid_transfer');
    $categoryId = isset($b['category_id']) ? tj_finance_id($b['category_id']) : null;
    if ($categoryId !== null && !in_array($kind,['income','expense'],true)) tj_fail(400,'category_not_found');
    $note = tj_finance_text($b['note'] ?? '', 2000);
    $sourceId = tj_finance_text($b['source_id'] ?? '', 120);
    $rawDate = $b['occurred_at'] ?? null;
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db,$uid);
    [$id, $created] = tj_finance_post($db, $uid, $requestId, $kind, $amount, $accountId,
        $destinationId, $categoryId, $note, $sourceId, $rawDate);
    tj_tx_commit($db);
    tj_json(['id'=>$id,'request_id'=>$requestId], $created ? 201 : 200);
}

/* An authenticated caller owns the transaction and wallet lock. */
function tj_finance_post(PDO $db, int $uid, string $requestId, string $kind, int $amount, int $accountId,
    ?int $destinationId, ?int $categoryId, string $note, string $sourceId, $rawDate): array {
    if ($rawDate !== null && (!is_string($rawDate) ||
        !preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/D', $rawDate))) tj_fail(400,'validation_error');
    try {
        $date = $rawDate === null ? tj_now() : (new DateTimeImmutable($rawDate))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    } catch (Exception $e) { tj_fail(400,'validation_error'); }
    $hash = hash('sha256', json_encode([$kind,$amount,$accountId,$destinationId,$categoryId,$note,$sourceId,$rawDate], JSON_UNESCAPED_UNICODE));
    $q = $db->prepare('SELECT id,payload_hash FROM tj_finance_transactions WHERE user_id=? AND request_id=?');
    $q->execute([$uid,$requestId]); $old = $q->fetch();
    if ($old) {
        if (!hash_equals($old['payload_hash'],$hash)) { tj_tx_rollback($db); tj_fail(409,'request_conflict'); }
        return [(int)$old['id'], false];
    }
    $q = $db->prepare('SELECT id FROM tj_finance_accounts WHERE user_id=? AND id=? AND archived_at IS NULL');
    foreach ([$accountId,$destinationId] as $id) {
        if ($id === null) continue;
        $q->execute([$uid,$id]);
        if (!$q->fetch()) { tj_tx_rollback($db); tj_fail(404,'account_not_found'); }
    }
    $max = TJ_FINANCE_MAX_TOMAN;
    $delta = in_array($kind,['expense','transfer','debt_payment'],true) ? -$amount : $amount;
    if ($delta < 0 && tj_finance_balance($db,$uid,$accountId) + $delta < 0) {
        tj_tx_rollback($db); tj_fail(400,'financeInsufficientFunds');
    }
    if (abs(tj_finance_balance($db,$uid,$accountId) + $delta) > $max ||
        ($destinationId !== null && abs(tj_finance_balance($db,$uid,$destinationId) + $amount) > $max)) {
        tj_tx_rollback($db); tj_fail(400,'balance_limit');
    }
    $q = $db->prepare('SELECT COALESCE(SUM(amount_toman),0) FROM tj_finance_entries WHERE user_id=?');
    $q->execute([$uid]);
    if (abs((int)$q->fetchColumn() + ($kind === 'transfer' ? 0 : $delta)) > $max) {
        tj_tx_rollback($db); tj_fail(400,'balance_limit');
    }
    if ($categoryId !== null) {
        $q = $db->prepare('SELECT id FROM tj_finance_categories WHERE user_id=? AND id=? AND kind=? AND archived_at IS NULL');
        $q->execute([$uid,$categoryId,$kind]);
        if (!$q->fetch()) { tj_tx_rollback($db); tj_fail(404,'category_not_found'); }
    }
    $db->prepare('INSERT INTO tj_finance_transactions
        (user_id,request_id,payload_hash,kind,amount_toman,occurred_at,category_id,note,source_id,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)')
       ->execute([$uid,$requestId,$hash,$kind,$amount,$date,$categoryId,$note,$sourceId,tj_now()]);
    $txId = (int)$db->lastInsertId();
    $entry = $db->prepare('INSERT INTO tj_finance_entries (user_id,transaction_id,account_id,amount_toman) VALUES (?,?,?,?)');
    $entry->execute([$uid,$txId,$accountId,$delta]);
    if ($destinationId !== null) $entry->execute([$uid,$txId,$destinationId,$amount]);
    return [$txId, true];
}

function tj_finance_budget_date($raw): DateTimeImmutable {
    if (!is_string($raw) || !preg_match('/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/D', $raw)) tj_fail(400,'validation_error');
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $raw, new DateTimeZone('UTC'));
    if (!$date || $date->format('Y-m-d') !== $raw || (int)$date->format('Y') < 1000 || (int)$date->format('Y') > 9998) {
        tj_fail(400,'validation_error');
    }
    return $date;
}

function tj_finance_budget_row(array $row): array {
    return [
        'id'=>(int)$row['id'], 'client_id'=>$row['client_id'], 'name'=>$row['name'],
        'amount_toman'=>(int)$row['amount_toman'], 'category_id'=>$row['category_id'] === null ? null : (int)$row['category_id'],
        'period'=>$row['period'], 'start_date'=>$row['start_date'], 'end_date'=>$row['end_date'], 'rollover'=>(bool)$row['rollover']
    ];
}

function tj_finance_budget_create(): void {
    $me = tj_require_user(); $b = tj_body(); $uid = (int)$me['id'];
    $clientId = tj_finance_text($b['client_id'] ?? null, 80, true);
    $name = tj_finance_text($b['name'] ?? null, 100, true);
    $amount = $b['amount_toman'] ?? null;
    if (!is_int($amount) || $amount < 1 || $amount > TJ_FINANCE_MAX_TOMAN) tj_fail(400,'invalid_amount');
    $categoryId = isset($b['category_id']) ? tj_finance_id($b['category_id']) : null;
    $period = $b['period'] ?? null;
    $rollover = array_key_exists('rollover', $b) ? $b['rollover'] : false;
    if (!in_array($period, ['weekly','monthly','custom'], true) || !is_bool($rollover)) tj_fail(400,'validation_error');
    $start = tj_finance_budget_date($b['start_date'] ?? null)->format('Y-m-d');
    $end = $b['end_date'] ?? null;
    if ($period === 'custom') {
        $end = tj_finance_budget_date($end)->format('Y-m-d');
        if ($end < $start || $rollover) tj_fail(400,'validation_error');
    } elseif ($end !== null) {
        tj_fail(400,'validation_error');
    }
    $definition = ['client_id'=>$clientId, 'name'=>$name, 'amount_toman'=>$amount, 'category_id'=>$categoryId,
        'period'=>$period, 'start_date'=>$start, 'end_date'=>$end, 'rollover'=>$rollover];
    $db = tj_db(); tj_tx_begin($db); tj_finance_lock_user($db,$uid);
    $q = $db->prepare('SELECT * FROM tj_finance_budgets WHERE user_id=? AND client_id=?');
    $q->execute([$uid,$clientId]);
    if ($old = $q->fetch()) {
        $row = tj_finance_budget_row($old);
        tj_tx_commit($db);
        if (array_diff_key($row, ['id'=>true]) !== $definition) tj_fail(409,'request_conflict');
        tj_json($row);
    }
    if ($categoryId !== null) {
        $q = $db->prepare("SELECT id FROM tj_finance_categories WHERE user_id=? AND id=? AND kind='expense' AND archived_at IS NULL");
        $q->execute([$uid,$categoryId]);
        if (!$q->fetch()) { tj_tx_rollback($db); tj_fail(404,'category_not_found'); }
    }
    $db->prepare('INSERT INTO tj_finance_budgets
        (user_id,client_id,name,amount_toman,category_id,period,start_date,end_date,rollover) VALUES (?,?,?,?,?,?,?,?,?)')
       ->execute([$uid,$clientId,$name,$amount,$categoryId,$period,$start,$end,(int)$rollover]);
    $id = (int)$db->lastInsertId(); tj_tx_commit($db);
    tj_json(['id'=>$id] + $definition, 201);
}

function tj_finance_budget_period_start(DateTimeImmutable $anchor, string $period, int $number): DateTimeImmutable {
    if ($period === 'weekly') return $anchor->modify("+$number weeks");
    $month = $anchor->modify('first day of this month')->modify("+$number months");
    return $month->setDate((int)$month->format('Y'), (int)$month->format('m'), min((int)$anchor->format('d'), (int)$month->format('t')));
}

function tj_finance_budget_midnight(DateTimeImmutable $date, DateTimeZone $zone): string {
    return (new DateTimeImmutable($date->format('Y-m-d'), $zone))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
}

/* Gregorian dates in Tehran. Weekly/monthly periods repeat from the start,
 * clamping monthly anniversaries independently. Custom budgets run once.
 * End dates are inclusive, and spending stops at the end of as_of. */
function tj_finance_budget_periods(PDO $db, int $uid, array $budget, DateTimeImmutable $asOf, int $count, DateTimeZone $zone): array {
    $anchor = tj_finance_budget_date($budget['start_date']);
    if ($asOf < $anchor) return [];
    $period = $budget['period'];
    $end = $period === 'custom' ? tj_finance_budget_date($budget['end_date']) : null;
    $last = 0;
    if ($period === 'weekly') {
        $last = intdiv($anchor->diff($asOf)->days, 7);
    } elseif ($period === 'monthly') {
        $last = 12 * ((int)$asOf->format('Y') - (int)$anchor->format('Y')) + (int)$asOf->format('m') - (int)$anchor->format('m');
        if (tj_finance_budget_period_start($anchor, $period, $last) > $asOf) $last--;
    }
    $visible = max(0, $last - $count + 1);
    $first = $budget['rollover'] ? 0 : $visible;
    $start = $end ? $anchor : tj_finance_budget_period_start($anchor, $period, $first);
    $through = $end ? min($end, $asOf) : $asOf;
    $categoryId = $budget['category_id'];
    $sql = "SELECT t.occurred_at,t.amount_toman FROM tj_finance_transactions t
            WHERE t.user_id=? AND t.kind='expense' AND t.occurred_at>=? AND t.occurred_at<?";
    $params = [$uid, tj_finance_budget_midnight($start, $zone), tj_finance_budget_midnight($through->modify('+1 day'), $zone)];
    if ($categoryId !== null) {
        $sql .= ' AND (t.category_id=? OR t.category_id IN (SELECT id FROM tj_finance_categories WHERE user_id=? AND parent_id=?))';
        array_push($params, $categoryId, $uid, $categoryId);
    }
    $query = $db->prepare($sql . ' ORDER BY t.occurred_at');
    $query->execute($params);
    $expense = $query->fetch();
    $reports = []; $rollover = 0;
    for ($number = $first; $number <= $last; $number++) {
        $nextStart = $end ? $end->modify('+1 day') : tj_finance_budget_period_start($anchor, $period, $number + 1);
        $boundary = tj_finance_budget_midnight($nextStart, $zone);
        $spent = 0;
        while ($expense && $expense['occurred_at'] < $boundary) {
            $spent += (int)$expense['amount_toman'];
            if ($spent > TJ_FINANCE_MAX_TOMAN) tj_fail(400,'budget_total_limit');
            $expense = $query->fetch();
        }
        $limit = $budget['amount_toman'] + $rollover;
        if ($limit > TJ_FINANCE_MAX_TOMAN) tj_fail(400,'budget_total_limit');
        $remaining = $limit - $spent;
        if ($number >= $visible) {
            $status = $remaining < 0 ? 'over_limit' : ($remaining == 0 ? 'at_limit' :
                ($spent >= $limit - intdiv($limit, 5) ? 'near_limit' : 'on_track'));
            $reports[] = ['start_date'=>$start->format('Y-m-d'), 'end_date'=>$nextStart->modify('-1 day')->format('Y-m-d'),
                'spent_toman'=>$spent, 'rollover_toman'=>$rollover, 'limit_toman'=>$limit, 'remaining_toman'=>$remaining,
                'status'=>$status];
        }
        $rollover = $budget['rollover'] ? max(0, $remaining) : 0;
        $start = $nextStart;
    }
    return array_reverse($reports);
}

function tj_finance_budget_list(): void {
    $me = tj_require_user(); $db = tj_db(); $uid = (int)$me['id'];
    $zone = new DateTimeZone('Asia/Tehran');
    $asOf = tj_finance_budget_date($_GET['as_of'] ?? (new DateTimeImmutable('now', $zone))->format('Y-m-d'));
    $count = $_GET['periods'] ?? '6';
    if (!is_string($count) || !preg_match('/^(?:[1-9]|1[0-9]|2[0-4])$/D', $count)) tj_fail(400,'validation_error');
    $query = $db->prepare('SELECT * FROM tj_finance_budgets WHERE user_id=? ORDER BY id');
    $query->execute([$uid]);
    $budgets = [];
    foreach ($query->fetchAll() as $raw) {
        $budget = tj_finance_budget_row($raw);
        $budget['periods'] = tj_finance_budget_periods($db,$uid,$budget,$asOf,(int)$count,$zone);
        $budgets[] = $budget;
    }
    tj_json(['as_of'=>$asOf->format('Y-m-d'), 'timezone'=>$zone->getName(), 'budgets'=>$budgets]);
}
