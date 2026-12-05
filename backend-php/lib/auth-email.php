<?php
declare(strict_types=1);

function tj_change_email_target(array $body): string {
    $raw = $body['email'] ?? null;
    if (!is_string($raw) || strlen($raw) > 254 || !tj_valid_email(strtolower(trim($raw)))) tj_fail(400, 'validation_error');
    return strtolower(trim($raw));
}

function tj_change_email_owner(PDO $db, int $uid): array {
    $q = $db->prepare('SELECT * FROM tj_users WHERE id=?' . (tj_driver() === 'mysql' ? ' FOR UPDATE' : ''));
    $q->execute([$uid]);
    return $q->fetch();
}

function tj_change_email_fail(PDO $db, int $status, string $code): never {
    tj_tx_rollback($db); tj_fail($status, $code);
}

function tj_change_email_taken(PDO $db, int $uid, string $email): bool {
    $q = $db->prepare('SELECT id FROM tj_users WHERE email=? AND id<>?');
    $q->execute([$email, $uid]);
    return (bool)$q->fetch();
}

function tj_change_email_request(): void {
    $me = tj_require_user(); $email = tj_change_email_target(tj_body()); $uid = (int)$me['id'];
    tj_throttle('email_change_request', (string)$uid, 5, 3600);
    tj_throttle('email_change_request_ip', tj_client_ip(), 30, 3600);
    $db = tj_db(); tj_tx_begin($db); $owner = tj_change_email_owner($db, $uid);
    if ($owner['email'] === $email) tj_change_email_fail($db, 400, 'email_unchanged');
    if (tj_change_email_taken($db, $uid, $email)) tj_change_email_fail($db, 409, 'email_taken');
    $q = $db->prepare("SELECT id FROM tj_tokens WHERE user_id=? AND purpose='change_email' AND created_at>?");
    $q->execute([$uid, tj_now(-60)]);
    if ($q->fetch()) tj_change_email_fail($db, 429, 'throttled');
    $code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $db->prepare("DELETE FROM tj_tokens WHERE user_id=? AND purpose='change_email'")->execute([$uid]);
    $db->prepare("INSERT INTO tj_tokens (user_id,purpose,token_hash,new_email,expires_at,created_at,attempts) VALUES (?,'change_email',?,?,?,?,0)")
        ->execute([$uid, tj_code_hash($uid, 'change_email|' . $email, $code), $email, tj_now(TJ_CODE_TTL), tj_now()]);
    tj_tx_commit($db);
    tj_code_email($email, 'تأیید ایمیل جدید توجیبی · Confirm your new email',
        'برای تأیید ایمیل جدیدت این کد رو تو توجیبی وارد کن.', 'Enter this code in Toojibee to confirm your new email.', $code);
    tj_json(['sent'=>true]);
}

function tj_change_email_confirm(): void {
    $me = tj_require_user(); $b = tj_body(); $email = tj_change_email_target($b); $uid = (int)$me['id'];
    $code = tj_clean_code(tj_str($b, 'code', 40));
    tj_throttle('email_change_confirm', (string)$uid, 10, 900);
    tj_throttle('email_change_confirm_ip', tj_client_ip(), 30, 900);
    $db = tj_db(); tj_tx_begin($db); $owner = tj_change_email_owner($db, $uid);
    $q = $db->prepare("SELECT * FROM tj_tokens WHERE user_id=? AND purpose='change_email' AND used_at IS NULL");
    $q->execute([$uid]); $token = $q->fetch();
    if (!$token || $token['expires_at'] <= tj_now() || (int)$token['attempts'] >= TJ_CODE_TRIES) tj_change_email_fail($db, 400, 'code_expired');
    if ($token['new_email'] !== $email || strlen($code) !== 6 || !hash_equals($token['token_hash'], tj_code_hash($uid, 'change_email|' . $email, $code))) {
        $db->prepare('UPDATE tj_tokens SET attempts=attempts+1 WHERE id=?')->execute([$token['id']]);
        tj_tx_commit($db); // A rejected attempt still consumes the finite budget.
        tj_fail(400, (int)$token['attempts'] + 1 >= TJ_CODE_TRIES ? 'code_expired' : 'invalid_code');
    }
    if (tj_change_email_taken($db, $uid, $email)) tj_change_email_fail($db, 409, 'email_taken');
    try {
        $db->prepare('UPDATE tj_users SET email=?,email_verified_at=?,updated_at=? WHERE id=?')->execute([$email,tj_now(),tj_now(),$uid]);
    } catch (PDOException $e) {
        tj_tx_rollback($db);
        if (in_array((string)$e->getCode(), ['23000','23505'], true)) tj_fail(409, 'email_taken');
        throw $e;
    }
    $db->prepare('UPDATE tj_tokens SET used_at=? WHERE id=?')->execute([tj_now(),$token['id']]);
    // Old-mailbox password reset/verification codes must not survive the swap.
    $db->prepare("DELETE FROM tj_tokens WHERE user_id=? AND purpose IN ('reset','reset_code','verify','verify_code')")->execute([$uid]);
    $db->prepare('UPDATE tj_sessions SET revoked_at=? WHERE user_id=? AND id<>? AND revoked_at IS NULL')->execute([tj_now(),$uid,$me['session_id']]);
    tj_tx_commit($db);
    // Google subject links are deliberately untouched: never relink by email.
    tj_json(tj_public_user(array_merge($owner, ['email'=>$email,'email_verified_at'=>tj_now()])));
}
