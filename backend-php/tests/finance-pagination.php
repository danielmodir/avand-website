<?php
declare(strict_types=1);
class ReadResult extends RuntimeException{function __construct(public array $body){parent::__construct();}}
class CountStatement extends PDOStatement{protected function __construct(){}public function execute(?array $params=null):bool{$GLOBALS['queryCount']++;return parent::execute($params);}}
function tj_json(array $body,int $status=200):void{throw new ReadResult($body);}
function tj_fail(int $status,string $code,array $extra=[]):void{throw new RuntimeException("$status:$code");}
function tj_require_user():array{return ['id'=>17];}
function tj_db():PDO{return $GLOBALS['db'];}
function check(bool $value,string $message):void{if(!$value)throw new RuntimeException($message);}
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);$db->setAttribute(PDO::ATTR_STATEMENT_CLASS,[CountStatement::class,[]]);$queryCount=0;
$db->exec('CREATE TABLE tj_finance_accounts(id INTEGER PRIMARY KEY,user_id INT,client_id TEXT,name TEXT,kind TEXT,color TEXT,icon TEXT,archived_at TEXT)');
$db->exec('CREATE TABLE tj_finance_categories(id INTEGER PRIMARY KEY,user_id INT,client_id TEXT,name TEXT,kind TEXT,parent_id INT,color TEXT,icon TEXT,archived_at TEXT)');
$db->exec('CREATE TABLE tj_finance_transactions(id INTEGER PRIMARY KEY,user_id INT,request_id TEXT,kind TEXT,amount_toman INT,occurred_at TEXT,category_id INT,note TEXT,source_id TEXT)');
$db->exec('CREATE TABLE tj_finance_entries(id INTEGER PRIMARY KEY,user_id INT,transaction_id INT,account_id INT,amount_toman INT)');
$db->exec("INSERT INTO tj_finance_accounts VALUES(1,17,'cash','Cash','cash','','',NULL)");
for($i=1;$i<=20;$i++){$db->prepare('INSERT INTO tj_finance_transactions VALUES(?,17,?,\'income\',1,\'2026-12-14 09:00:00\',NULL,\'\',\'\')')->execute([$i,'request-'.$i]);$db->prepare('INSERT INTO tj_finance_entries VALUES(?,17,?,1,1)')->execute([$i,$i]);}
$db->exec("INSERT INTO tj_finance_transactions VALUES(99,22,'foreign','income',999,'2026-12-14 09:00:00',NULL,'','')");
require __DIR__.'/../lib/finance.php';
function read_state(array $params):array{$_GET=$params;$GLOBALS['queryCount']=0;try{tj_finance_state();}catch(ReadResult $result){return $result->body;}throw new RuntimeException('no response');}
$all=read_state([]);check(count($all['transactions'])===20,'transactions missing');check($queryCount===5,'queries grow with accounts/transactions');check($all['wallet_balance_toman']===20,'balance changed');
$ids=[];$before=null;do{$params=['limit'=>'7'];if($before!==null)$params['before_id']=(string)$before;$page=read_state($params);check($queryCount<=6,'page queries not batched');check($page['wallet_balance_toman']===20,'balance limited to page');foreach($page['transactions'] as $row){$ids[]=$row['id'];check(count($row['entries'])===1,'entries missing');}$before=$page['transaction_page']['next_before_id'];}while($page['transaction_page']['has_more']);
check(count($ids)===20&&count(array_unique($ids))===20,'cursor lost or repeated rows');check($ids===range(20,1),'stable timestamp ordering');
foreach([['limit'=>'0'],['before_id'=>'bad'],['before_id'=>'99']] as $invalid){try{read_state($invalid);throw new RuntimeException('invalid page accepted');}catch(RuntimeException $e){check(in_array($e->getMessage(),['400:validation_error','404:not_found'],true),'unexpected cursor error');}}
echo "PASS PHP batched finance queries, page ordering, balances and owner isolation\n";

function tj_body(): array { return $GLOBALS['correction']; }
function tj_driver(): string { return 'sqlite'; }
function tj_tx_begin(PDO $db): void { $db->beginTransaction(); }
function tj_tx_commit(PDO $db): void { $db->commit(); }
function tj_tx_rollback(PDO $db): void { $db->rollBack(); }
function correct_transaction(array $payload): array {
    $GLOBALS['correction'] = $payload;
    try { tj_finance_transaction_correct(); }
    catch (ReadResult $result) { return $result->body; }
    throw new RuntimeException('no correction response');
}
$db->exec('CREATE TABLE tj_finance_transaction_changes(
    user_id INT, client_id TEXT, transaction_id INT, previous_values TEXT, replacement_values TEXT,
    PRIMARY KEY (user_id,client_id))');
$edit = ['request_id'=>'request-20','correction_id'=>'edit','expected_amount_toman'=>1,'expected_note'=>'',
    'amount_toman'=>4,'note'=>'Updated','remove'=>false];
check(correct_transaction($edit)['id']===20, 'correction not saved');
check(correct_transaction($edit)['id']===20, 'correction retry changed');
$updated = read_state([]);
check($updated['wallet_balance_toman']===23 && $updated['transactions'][0]['note']==='Updated', 'correction balance or note lost');
$remove = ['request_id'=>'request-20','correction_id'=>'delete','expected_amount_toman'=>4,'expected_note'=>'Updated','remove'=>true];
check(correct_transaction($remove)['id']===20, 'deletion not saved');
check(correct_transaction($remove)['id']===20, 'deletion retry changed');
$updated = read_state([]);
check($updated['wallet_balance_toman']===19 && count($updated['transactions'])===19, 'voided transaction still visible or counted');
check($updated['transactions'][0]['id']===19, 'voided transaction in history');
echo "PASS PHP transaction corrections, idempotent deletion and balance projection\n";

function tj_now(): string { return '2026-12-18 00:00:00'; }
$db->exec("ALTER TABLE tj_finance_transactions ADD COLUMN payload_hash TEXT NOT NULL DEFAULT ''");
$db->exec("ALTER TABLE tj_finance_transactions ADD COLUMN created_at TEXT NOT NULL DEFAULT ''");
$db->exec('CREATE TABLE tj_finance_installments(
    id INTEGER PRIMARY KEY, user_id INT, client_id TEXT, name TEXT, total_toman INT,
    installment_count INT, first_due_date TEXT, archived INT, revision INT, hidden INT DEFAULT 0)');
$db->exec('CREATE TABLE tj_finance_installment_payments(
    plan_id INT, installment_index INT, account_id INT, transaction_id INT,
    PRIMARY KEY (plan_id,installment_index))');
$db->exec("INSERT INTO tj_finance_installments(id,user_id,client_id,name,total_toman,installment_count,first_due_date,archived,revision) VALUES(1,17,'plan','Plan',4,1,'2027-01-31',0,0)");
require __DIR__.'/../lib/finance-installments.php';
$GLOBALS['correction'] = ['client_id'=>'plan','revision'=>0,'name'=>'Edited','total_toman'=>4,'count'=>1,'first_due_date'=>'2027-02-01'];
for($i=0;$i<2;$i++){
    try { tj_installment_update(); throw new RuntimeException('no edit response'); }
    catch (ReadResult $result) { check($result->body['revision']===1 && $result->body['name']==='Edited', 'incorrect edit'); }
}
$GLOBALS['correction'] = ['client_id'=>'plan','index'=>0,'account_id'=>1,'expected_due_date'=>'2027-01-31'];
try { tj_installment_pay(); throw new RuntimeException('old schedule was charged'); }
catch (RuntimeException $error) { check($error->getMessage()==='409:request_conflict', 'wrong stale payment error'); }
$GLOBALS['correction'] = ['client_id'=>'plan','index'=>0,'account_id'=>1];
for($i=0;$i<2;$i++){
    try { tj_installment_pay(); throw new RuntimeException('no payment response'); }
    catch (ReadResult $result) { check($result->body['index']===0, 'incorrect payment'); }
}
check((int)$db->query('SELECT archived FROM tj_finance_installments WHERE id=1')->fetchColumn()===1, 'completed plan was not archived');
check((int)$db->query('SELECT COUNT(*) FROM tj_finance_installment_payments')->fetchColumn()===1, 'payment repeated');
check(read_state([])['wallet_balance_toman']===15, 'payment balance incorrect');
$GLOBALS['correction'] = ['client_id'=>'plan','revision'=>2,'hidden'=>true];
try { tj_installment_update(); throw new RuntimeException('no archive removal response'); }
catch (ReadResult $result) { check($result->body['hidden']===true, 'paid plan remains visible'); }
check(read_state([])['wallet_balance_toman']===15, 'removing plan changed balance');
echo "PASS PHP installment editing, stale payment protection, archive removal and retry safety\n";
