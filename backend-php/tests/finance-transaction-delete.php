<?php
declare(strict_types=1);
class DeleteResult extends RuntimeException { function __construct(public array $body){parent::__construct();} }
function tj_json(array $body,int $status=200):void {throw new DeleteResult($body);}
function tj_fail(int $status,string $code,array $extra=[]):void {throw new RuntimeException("$status:$code");}
function tj_require_user():array {return ['id'=>$GLOBALS['uid']];}
function tj_body():array {return $GLOBALS['body'];}
function tj_db():PDO {return $GLOBALS['db'];}
function tj_driver():string {return 'sqlite';}
function tj_tx_begin(PDO $db):void {$db->beginTransaction();}
function tj_tx_commit(PDO $db):void {$db->commit();}
function tj_tx_rollback(PDO $db):void {$db->rollBack();}
function check(bool $value,string $message):void {if(!$value)throw new RuntimeException($message);}
$uid=17;$body=[];$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec('PRAGMA foreign_keys=ON');
$db->exec('CREATE TABLE tj_finance_transactions(id INTEGER PRIMARY KEY,user_id INT,request_id TEXT)');
$db->exec('CREATE TABLE tj_finance_entries(id INTEGER PRIMARY KEY,user_id INT,transaction_id INT REFERENCES tj_finance_transactions(id),account_id INT,amount_toman INT)');
foreach(['debt_settlements','recurrence_occurrences','installment_payments'] as $name){$db->exec('CREATE TABLE tj_finance_'.$name.'(transaction_id INT REFERENCES tj_finance_transactions(id) ON DELETE CASCADE)');}
$db->exec("INSERT INTO tj_finance_transactions VALUES(1,17,'fund'),(2,17,'move'),(3,22,'foreign')");
$db->exec('INSERT INTO tj_finance_entries VALUES(1,17,1,1,1000),(2,17,2,1,-200),(3,17,2,2,200),(4,22,3,9,55)');
foreach(['debt_settlements','recurrence_occurrences','installment_payments'] as $name){$db->exec('INSERT INTO tj_finance_'.$name.' VALUES(2)');}
require __DIR__.'/../lib/finance.php';
function remove_tx(string $request):array {$GLOBALS['body']=['request_id'=>$request];try{tj_finance_transaction_delete();}catch(DeleteResult $r){return $r->body;}throw new RuntimeException('no response');}
check(remove_tx('foreign')['ok'],'foreign delete response');check(tj_finance_balance($db,22,9)===55,'foreign money changed');
try{remove_tx('fund');throw new RuntimeException('spent funds deleted');}catch(RuntimeException $e){check($e->getMessage()==='400:financeInsufficientFunds','unexpected guard');}
check(tj_finance_balance($db,17,1)===800,'failed delete changed money');
check(remove_tx('move')['ok'],'delete failed');check(remove_tx('move')['ok'],'duplicate delete failed');
check(tj_finance_balance($db,17,1)===1000&&tj_finance_balance($db,17,2)===0,'transfer did not reverse once');
foreach(['debt_settlements','recurrence_occurrences','installment_payments'] as $name){check((int)$db->query('SELECT COUNT(*) FROM tj_finance_'.$name)->fetchColumn()===0,'linked payment remains');}
echo "PASS PHP transaction deletion: owner isolation, retry, balance guard and linked payments\n";
