<?php
declare(strict_types=1);
// Integration harness for the real handlers, without a web server or real email.
if (!in_array('sqlite', PDO::getAvailableDrivers(), true)) { echo "SKIP: PDO SQLite unavailable\n"; exit; }
class EmailResponse extends RuntimeException { function __construct(public array $body) {} }
function tj_json(array $body): never { throw new EmailResponse($body); }
function tj_fail(int $status, string $code, array $extra=[]): never { throw new RuntimeException("$status:$code"); }
$db = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec('CREATE TABLE tj_users (id INTEGER PRIMARY KEY,public_id TEXT,display_id TEXT,email TEXT UNIQUE,email_verified_at TEXT,first_name TEXT,last_name TEXT,username TEXT,gender TEXT,birth_date TEXT,updated_at TEXT)');
$db->exec('CREATE TABLE tj_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INT,purpose TEXT,token_hash TEXT UNIQUE,new_email TEXT,expires_at TEXT,created_at TEXT,used_at TEXT,attempts INT DEFAULT 0)');
$db->exec('CREATE TABLE tj_sessions (id INT PRIMARY KEY,user_id INT,revoked_at TEXT)');
$db->exec("INSERT INTO tj_users VALUES(1,'owner-public','owner-tj','old@example.com','2020-01-01','Owner','Name','owner','male','1995-05-20',NULL),(2,'other-public','other-tj','other@example.com','2020-01-01','Other','Name','other','female','1995-05-20',NULL)");
$db->exec('INSERT INTO tj_sessions VALUES(10,1,NULL),(11,1,NULL),(20,2,NULL)');
$incoming=[]; $actor=1; $mails=[];
function tj_db(): PDO { return $GLOBALS['db']; }
function tj_driver(): string { return 'sqlite'; }
function tj_tx_begin(PDO $db): void { $db->beginTransaction(); }
function tj_tx_commit(PDO $db): void { $db->commit(); }
function tj_tx_rollback(PDO $db): void { if ($db->inTransaction()) $db->rollBack(); }
function tj_body(): array { return $GLOBALS['incoming']; }
function tj_require_user(): array {
    $q=tj_db()->prepare('SELECT * FROM tj_users WHERE id=?');$q->execute([$GLOBALS['actor']]);
    return array_merge($q->fetch(),['session_id'=>$GLOBALS['actor'] === 1 ? 10 : 20]);
}
function tj_str(array $body,string $key,int $max=255): string { return is_string($body[$key]??null) ? substr(trim($body[$key]),0,$max) : ''; }
function tj_now(int $offset=0): string { return gmdate('Y-m-d H:i:s',strtotime('2026-12-05 00:00:00 UTC')+$offset); }
function tj_throttle(string $kind,string $key,int $max,int $window): void {}
function tj_client_ip(): string { return '127.0.0.1'; }
function tj_secrets(): array { return ['enc_key'=>base64_encode(str_repeat('x',32))]; }
function tj_code_email(string $to,string $subject,string $fa,string $en,string $code): void { $GLOBALS['mails'][]=[$to,$code]; }
require __DIR__.'/../lib/auth.php';
require __DIR__.'/../lib/auth-email.php';
function call_email(string $handler,array $body): array {
    $GLOBALS['incoming']=$body;
    try { $handler(); } catch (EmailResponse $response) { return $response->body; }
    throw new RuntimeException('Missing endpoint response');
}
function reject_email(string $handler,array $body,string $error): void {
    try { call_email($handler,$body); }
    catch (RuntimeException $exception) { if ($exception->getMessage()===$error) return; throw $exception; }
    throw new RuntimeException('Invalid email change accepted');
}
call_email('tj_change_email_request',['email'=>'new@example.com']);
[$to,$code]=$mails[0];
if ($to!=='new@example.com' || $db->query('SELECT email FROM tj_users WHERE id=1')->fetchColumn()!=='old@example.com') throw new RuntimeException('Premature identity swap');
reject_email('tj_change_email_request',['email'=>'new@example.com'],'429:throttled');
reject_email('tj_change_email_request',['email'=>'other@example.com'],'409:email_taken');
$actor=2;reject_email('tj_change_email_confirm',['email'=>'new@example.com','code'=>$code],'400:code_expired');$actor=1;
reject_email('tj_change_email_confirm',['email'=>'different@example.com','code'=>$code],'400:invalid_code');
$db->exec("INSERT INTO tj_tokens(user_id,purpose,token_hash,new_email,expires_at,created_at) VALUES(1,'reset','old-reset-secret','','2027-01-01','2026-12-05')");
$result=call_email('tj_change_email_confirm',['email'=>'new@example.com','code'=>$code]);
if ($result['email']!=='new@example.com' || !$result['email_verified']) throw new RuntimeException('Verified swap failed');
if ($db->query("SELECT COUNT(*) FROM tj_tokens WHERE purpose='reset'")->fetchColumn()!=0) throw new RuntimeException('Old-mailbox reset survived');
if ($db->query('SELECT COUNT(*) FROM tj_sessions WHERE user_id=1 AND revoked_at IS NULL')->fetchColumn()!=1) throw new RuntimeException('Other sessions remained');
reject_email('tj_change_email_confirm',['email'=>'new@example.com','code'=>$code],'400:code_expired');
// A fresh request exercises max-attempt expiry, real expiry, and atomic collision.
$db->exec("UPDATE tj_tokens SET created_at='2026-12-04' WHERE purpose='change_email'");
call_email('tj_change_email_request',['email'=>'third@example.com']);[$to,$code]=end($mails);
$wrong=$code==='000000'?'111111':'000000';
for($i=0;$i<5;$i++) reject_email('tj_change_email_confirm',['email'=>'third@example.com','code'=>$wrong],$i<4?'400:invalid_code':'400:code_expired');
reject_email('tj_change_email_confirm',['email'=>'third@example.com','code'=>$code],'400:code_expired');
$db->exec("UPDATE tj_tokens SET attempts=0,expires_at='2026-12-04' WHERE purpose='change_email'");
reject_email('tj_change_email_confirm',['email'=>'third@example.com','code'=>$code],'400:code_expired');
$db->exec("UPDATE tj_tokens SET expires_at='2027-01-01' WHERE purpose='change_email'");
$db->exec("UPDATE tj_users SET email='third@example.com' WHERE id=2");
reject_email('tj_change_email_confirm',['email'=>'third@example.com','code'=>$code],'409:email_taken');
if ($db->query('SELECT email FROM tj_users WHERE id=1')->fetchColumn()!=='new@example.com') throw new RuntimeException('Collision changed owner');
echo "Email changes: PASS\n";
