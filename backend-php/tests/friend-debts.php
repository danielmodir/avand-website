<?php
declare(strict_types=1);
// php backend-php/tests/friend-debts.php (PDO SQLite and mbstring required).
if (!in_array('sqlite', PDO::getAvailableDrivers(), true)) { echo "SKIP: PDO SQLite unavailable\n"; exit; }
class DebtResponse extends RuntimeException { public array $body; function __construct(array $body) { $this->body=$body; } }
function tj_json(array $body, int $status=200): void { throw new DebtResponse($body); }
function tj_fail(int $status,string $code): void { throw new RuntimeException("$status:$code"); }
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec('CREATE TABLE tj_users(id INTEGER PRIMARY KEY,public_id TEXT,username TEXT,display_id TEXT,status TEXT)');
$db->exec("INSERT INTO tj_users VALUES(1,'alice-public','alice','ALICE','active'),(2,'bob-public','bob','BOB','active'),(3,'outsider','eve','EVE','active')");
$db->exec('CREATE TABLE tj_connections(id INTEGER PRIMARY KEY,requester_id INT,addressee_id INT,status TEXT)');
$db->exec("INSERT INTO tj_connections VALUES(1,1,2,'accepted')");
$db->exec("CREATE TABLE tj_friend_activities(id TEXT PRIMARY KEY,connection_id INT,sender_id INT,client_id TEXT,kind TEXT,title TEXT,completed_dates TEXT,activity_date TEXT,amount INT,done INT DEFAULT 0,created_at TEXT,debt_status TEXT DEFAULT 'pending',debt_direction TEXT DEFAULT 'recipient')");
$db->exec('CREATE TABLE tj_finance_debts(id INTEGER PRIMARY KEY,user_id INT,client_id TEXT,kind TEXT,person TEXT,subject TEXT,principal_toman INT,due_date TEXT,remind INT,friend_id TEXT,UNIQUE(user_id,client_id))');
$db->exec('CREATE TABLE tj_finance_entries(id INTEGER PRIMARY KEY,amount_toman INT)');
$db->exec('CREATE TABLE tj_finance_transactions(id INTEGER PRIMARY KEY,amount_toman INT)');
$db->exec('INSERT INTO tj_finance_entries VALUES(1,1000)');
$actor=1;$incoming=[];
function tj_db(): PDO { return $GLOBALS['db']; }
function tj_driver(): string { return 'sqlite'; }
function tj_tx_begin(PDO $db): void { $db->beginTransaction(); }
function tj_tx_commit(PDO $db): void { $db->commit(); }
function tj_tx_rollback(PDO $db): void { if ($db->inTransaction()) $db->rollBack(); }
function tj_body(): array { return $GLOBALS['incoming']; }
function tj_require_user(): array { $q=tj_db()->prepare('SELECT * FROM tj_users WHERE id=?');$q->execute([$GLOBALS['actor']]);return $q->fetch(); }
function tj_social_other(array $me,string $key): array { $q=tj_db()->prepare("SELECT * FROM tj_users WHERE public_id=? AND status='active'");$q->execute([$key]);return $q->fetch(); }
function tj_now(): string { return '2026-12-11 00:00:00'; }
function tj_new_public_id(): string { return bin2hex(random_bytes(16)); }
require __DIR__.'/../lib/finance.php';
require __DIR__.'/../lib/account-activity.php';
require __DIR__.'/../lib/friend-activities.php';
function invoke_debt(array $body,?string $key=null): array {
    $GLOBALS['incoming']=$body;
    try { if ($key===null) tj_friend_activity_create(); else tj_friend_activity_update($key); }
    catch (DebtResponse $e) { return $e->body; }
    throw new RuntimeException('Missing response');
}
function expect_debt_error(array $body,string $key,string $error): void {
    try { invoke_debt($body,$key); } catch (RuntimeException $e) { if ($e->getMessage()===$error)return;throw $e; }
    throw new RuntimeException('Expected '.$error);
}
function check_debt(bool $ok): void { if (!$ok) throw new RuntimeException('Debt assertion failed'); }
$request=['friendId'=>'bob-public','kind'=>'debt','title'=>'Lunch','amount'=>500,'date'=>'2026-12-12','clientId'=>'request-1','debtStatus'=>'pending'];
$row=invoke_debt($request);$key=$row['id'];
check_debt($row['debtStatus']==='pending' && !$row['done'] && $row['debtDirection']==='recipient');
check_debt((int)$db->query('SELECT COUNT(*) FROM tj_finance_debts')->fetchColumn()===0);
expect_debt_error(['decision'=>'accept'],$key,'403:forbidden');
$actor=3;expect_debt_error(['decision'=>'accept'],$key,'404:not_found');
$actor=2;expect_debt_error(['done'=>true],$key,'400:validation_error');
expect_debt_error(['decision'=>'accept','amount'=>800],$key,'400:validation_error');
$accepted=invoke_debt(['decision'=>'accept'],$key);
check_debt($accepted['debtStatus']==='accepted');
invoke_debt(['decision'=>'accept'],$key);
expect_debt_error(['decision'=>'reject'],$key,'409:decision_conflict');
$debts=$db->query('SELECT * FROM tj_finance_debts ORDER BY user_id')->fetchAll();
check_debt(count($debts)===2 && $debts[0]['kind']==='receivable' && $debts[1]['kind']==='debt');
check_debt($debts[0]['friend_id']==='bob-public' && $debts[1]['friend_id']==='alice-public');
foreach ($debts as $debt) check_debt((int)$debt['principal_toman']===500 && $debt['subject']==='Lunch' && $debt['due_date']==='2026-12-12' && !(bool)$debt['remind'] && $debt['client_id']==='peer-'.$key);
$actor=1;$request['clientId']='request-2';$request['date']='';$rejected=invoke_debt($request);check_debt($rejected['date']===null);
$actor=2;invoke_debt(['decision'=>'reject'],$rejected['id']);invoke_debt(['decision'=>'reject'],$rejected['id']);
expect_debt_error(['decision'=>'accept'],$rejected['id'],'409:decision_conflict');
check_debt((int)$db->query('SELECT COUNT(*) FROM tj_finance_debts')->fetchColumn()===2);
$actor=1;$request['clientId']='request-3';$request['debtDirection']='sender';$reverse=invoke_debt($request);
check_debt($reverse['debtDirection']==='sender');
$actor=2;invoke_debt(['decision'=>'accept'],$reverse['id']);
$reverseRows=$db->query('SELECT user_id,kind,due_date FROM tj_finance_debts ORDER BY id DESC LIMIT 2')->fetchAll();
check_debt($reverseRows[0]['kind']==='receivable' && $reverseRows[1]['kind']==='debt' && $reverseRows[0]['due_date']===null);
check_debt((int)$db->query('SELECT SUM(amount_toman) FROM tj_finance_entries')->fetchColumn()===1000);
check_debt((int)$db->query('SELECT COUNT(*) FROM tj_finance_transactions')->fetchColumn()===0);
echo "Bilateral friend debts: PASS\n";
