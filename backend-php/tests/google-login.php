<?php
declare(strict_types=1);
// Isolated SQLite and public certificate fixtures. No live credentials.
$root = sys_get_temp_dir() . '/tj-oauth-' . bin2hex(random_bytes(6));
mkdir($root, 0700);
putenv('TJ_DATA_DIR=' . $root);
putenv('TJ_CONFIG=' . $root . '/config.php');
putenv('TJ_SECRETS=' . $root . '/secrets.php');
require __DIR__ . '/../lib/bootstrap.php';
require __DIR__ . '/../lib/auth.php';
require __DIR__ . '/../lib/google_oauth.php';
function check(bool $ok): void { if (!$ok) throw new RuntimeException('check failed'); }
function rejected(array $claims, string $reason): void {
    try { tj_google_user(tj_db(), $claims); }
    catch (DomainException $e) { check($e->getMessage() === $reason); return; }
    throw new RuntimeException('unexpected link');
}
$db = tj_db();
$add = $db->prepare('INSERT INTO tj_users(email,password_hash,created_at,updated_at,email_verified_at) VALUES (?,?,?,?,?)');
$add->execute(['owner@gmail.com','unchanged',tj_now(),tj_now(),tj_now()]);
$id = (int)$db->lastInsertId();
$claims = ['sub'=>'first','email'=>'Owner@Gmail.com','email_verified'=>true];
rejected(['email_verified'=>false]+$claims, 'google_email_unverified');
check(tj_google_user($db,$claims) === $id);
check(tj_google_user($db,$claims) === $id);
check($db->query('SELECT password_hash FROM tj_users')->fetchColumn() === 'unchanged');
rejected(['sub'=>'second']+$claims, 'google_account_exists');
$add->execute(['person@example.org','!',tj_now(),tj_now(),tj_now()]);
$workspace = (int)$db->lastInsertId();
$other = ['sub'=>'work','email'=>'person@example.org']+$claims;
rejected($other, 'google_account_exists');
check(tj_google_user($db,['hd'=>'example.org']+$other) === $workspace);
$add->execute(['pending@gmail.com','!',tj_now(),tj_now(),null]);
rejected(['sub'=>'pending','email'=>'pending@gmail.com']+$claims, 'google_account_exists');
$db->exec("UPDATE tj_users SET status='suspended' WHERE id=$id");
rejected($claims, 'account_suspended');
$new = ['sub'=>'new','email'=>'new@gmail.com']+$claims;
check(tj_google_user($db,$new) === tj_google_user($db,$new));
check((int)$db->query('SELECT COUNT(*) FROM tj_users')->fetchColumn() === 4);
file_put_contents($root.'/google-signing-certs.json',json_encode(['until'=>time()+60,'keys'=>['known'=>'fixture']]));
check(tj_google_certs('known') === ['known'=>'fixture']);
echo "Google account and cache tests passed\n";
