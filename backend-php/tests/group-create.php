<?php
declare(strict_types=1);
// Executes the real group-create endpoint with SQLite and minimal transport/helper doubles.
class GroupResponse extends RuntimeException { function __construct(public array $body, public int $status) { parent::__construct(); } }
function tj_json(array $body,int $status=200): void { throw new GroupResponse($body,$status); }
function tj_fail(int $status,string $code,array $extra=[]): void { throw new RuntimeException("$status:$code"); }
function check(bool $value,string $message): void { if(!$value)throw new RuntimeException($message); }
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec('CREATE TABLE tj_users(id INTEGER PRIMARY KEY)');$db->exec('INSERT INTO tj_users VALUES(1),(2)');
$db->exec('CREATE TABLE tj_groups(id INTEGER PRIMARY KEY AUTOINCREMENT,public_id TEXT UNIQUE,name TEXT,owner_id INT,invite_token TEXT,created_at TEXT,updated_at TEXT,creation_client_id TEXT NULL,creation_hash TEXT NOT NULL DEFAULT "",UNIQUE(owner_id,creation_client_id))');
$db->exec('CREATE TABLE tj_group_members(group_id INT,user_id INT,color TEXT,UNIQUE(group_id,user_id))');
$db->exec('CREATE TABLE tj_supergroups(group_id INT)');
const TJ_GROUP_MEMBERS_MAX=50;const TJ_GROUPS_MAX=50;
$actor=1;$incoming=[];
function tj_require_user(): array{return ['id'=>$GLOBALS['actor']];}
function tj_throttle(...$args): void{}
function tj_body(): array{return $GLOBALS['incoming'];}
function tj_str(array $b,string $key,int $max): string{return trim($b[$key]??'');}
function tj_group_color($value): ?string{return is_string($value)&&preg_match('/^#[a-fA-F0-9]{6}$/D',$value)?strtoupper($value):null;}
function tj_db(): PDO{return $GLOBALS['db'];}
function tj_driver(): string{return 'sqlite';}
function tj_tx_begin(PDO $db): void{$db->beginTransaction();}
function tj_tx_commit(PDO $db): void{$db->commit();}
function tj_tx_rollback(PDO $db): void{if($db->inTransaction())$db->rollBack();}
function tj_group_friend_ids(array $me,array $ids): array{return array_map('intval',$ids);}
function tj_group_count_for(int $id): int{$q=tj_db()->prepare('SELECT count(*) FROM tj_group_members WHERE user_id=?');$q->execute([$id]);return (int)$q->fetchColumn();}
function tj_new_public_id(): string{return bin2hex(random_bytes(16));}
function tj_group_new_token(): string{return bin2hex(random_bytes(10));}
function tj_now(): string{return gmdate('Y-m-d H:i:s');}
function tj_group_add_member(int $gid,int $id,string $color): void{tj_db()->prepare('INSERT INTO tj_group_members VALUES(?,?,?)')->execute([$gid,$id,$color]);}
function tj_group_set_admins(int $gid,array $ids): void{}
function tj_groups_payload(array $me): array{$q=tj_db()->prepare('SELECT public_id,name FROM tj_groups WHERE owner_id=?');$q->execute([$me['id']]);return ['groups'=>$q->fetchAll()];}
$source=file_get_contents(__DIR__.'/../lib/groups.php');preg_match('/function tj_group_create\(\): void \{.*?\n\}/s',$source,$match);check(isset($match[0]),'endpoint not found');eval($match[0]);
function create(array $body): GroupResponse{$GLOBALS['incoming']=$body;try{tj_group_create();}catch(GroupResponse $response){return $response;}throw new RuntimeException('missing response');}
$body=['name'=>'Study','color'=>'#3E63DD','members'=>['2'],'admins'=>[],'clientId'=>'group-retry-1'];
$first=create($body);$retry=create($body);check($first->status===201&&$retry->status===200,'creation/replay status');check($first->body['created']===$retry->body['created'],'duplicate group created');
try{create(array_merge($body,['name'=>'Changed']));throw new RuntimeException('conflict missing');}catch(RuntimeException $e){check($e->getMessage()==='409:idempotency_conflict','wrong conflict');}
$db->prepare('UPDATE tj_groups SET name=? WHERE public_id=?')->execute(['Renamed',$first->body['created']]);check(create($body)->body['groups'][0]['name']==='Renamed','replay overwrote later edit');
$actor=2;$peer=create(array_merge($body,['members'=>['1']]));check($peer->status===201&&$peer->body['created']!==$first->body['created'],'owner isolation');
check((int)$db->query('SELECT count(*) FROM tj_groups')->fetchColumn()===2,'unexpected groups');
try{create(array_merge($body,['clientId'=>[]]));throw new RuntimeException('invalid ID accepted');}catch(RuntimeException $e){check($e->getMessage()==='400:validation_error','wrong invalid ID status');}
echo "PASS group create replay, payload conflict, owner isolation, edit preservation and validation\n";
