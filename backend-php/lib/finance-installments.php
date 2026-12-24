<?php
declare(strict_types=1);

function tj_installment_schedule(int $total,int $count,string $first): array {
    if ($total<1 || $total>TJ_FINANCE_MAX_TOMAN || $count<1 || $count>360 || $count>$total || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D',$first,$m) || !checkdate((int)$m[2],(int)$m[3],(int)$m[1]) || (int)$m[1]<1000 || (int)$m[1]>9968) tj_fail(400,'validation_error');
    $rows=[]; $base=((int)$m[1])*12+(int)$m[2]-1;
    for($i=0;$i<$count;$i++){
        $year=intdiv($base+$i,12);$month=($base+$i)%12+1;
        $last=(int)(new DateTimeImmutable(sprintf('%04d-%02d-01',$year,$month)))->format('t');
        $rows[]=['index'=>$i,'due_date'=>sprintf('%04d-%02d-%02d',$year,$month,min((int)$m[3],$last)),'amount_toman'=>intdiv($total,$count)+($i<$total%$count?1:0)];
    }
    return $rows;
}
function tj_installment_plan(array $row): array {
    return ['client_id'=>$row['client_id'],'name'=>$row['name'],'total_toman'=>(int)$row['total_toman'],'count'=>(int)$row['installment_count'],'first_due_date'=>$row['first_due_date'],'archived'=>(bool)$row['archived'],'hidden'=>(bool)$row['hidden'],'revision'=>(int)$row['revision']];
}
function tj_installment_list(): void {
    $uid=(int)tj_require_user()['id'];$db=tj_db();
    $q=$db->prepare('SELECT * FROM tj_finance_installments WHERE user_id=?');$q->execute([$uid]);$plans=array_map('tj_installment_plan',$q->fetchAll());
    $q=$db->prepare('SELECT p.client_id,x.installment_index,x.account_id,t.occurred_at FROM tj_finance_installment_payments x JOIN tj_finance_installments p ON p.id=x.plan_id LEFT JOIN tj_finance_transactions t ON t.id=x.transaction_id AND t.user_id=p.user_id WHERE p.user_id=?');$q->execute([$uid]);
    $payments=array_map(fn($r)=>['client_id'=>$r['client_id'],'index'=>(int)$r['installment_index'],'account_id'=>(int)$r['account_id'],'paid_at'=>$r['occurred_at'] ? str_replace(' ','T',$r['occurred_at']).'Z' : null],$q->fetchAll());
    tj_json(['plans'=>$plans,'payments'=>$payments]);
}
function tj_installment_create(): void {
    $uid=(int)tj_require_user()['id'];$b=tj_body();$db=tj_db();
    $client=tj_finance_text($b['client_id']??null,80,true);$name=tj_finance_text($b['name']??null,100,true);
    if(!is_int($b['total_toman']??null)||!is_int($b['count']??null)||!is_string($b['first_due_date']??null))tj_fail(400,'validation_error');
    tj_installment_schedule($b['total_toman'],$b['count'],$b['first_due_date']);
    tj_tx_begin($db);tj_finance_lock_user($db,$uid);
    $q=$db->prepare('SELECT * FROM tj_finance_installments WHERE user_id=? AND client_id=?');$q->execute([$uid,$client]);$row=$q->fetch();
    if($row){if([$row['name'],(int)$row['total_toman'],(int)$row['installment_count'],$row['first_due_date']]!==[$name,$b['total_toman'],$b['count'],$b['first_due_date']]){tj_tx_rollback($db);tj_fail(409,'request_conflict');}}
    else{$db->prepare('INSERT INTO tj_finance_installments(user_id,client_id,name,total_toman,installment_count,first_due_date,archived,revision) VALUES(?,?,?,?,?,?,0,0)')->execute([$uid,$client,$name,$b['total_toman'],$b['count'],$b['first_due_date']]);$q->execute([$uid,$client]);$row=$q->fetch();}
    tj_tx_commit($db);tj_json(tj_installment_plan($row));
}
function tj_installment_update(): void {
    $uid=(int)tj_require_user()['id'];$b=tj_body();$db=tj_db();$client=tj_finance_text($b['client_id']??null,80,true);
    if(!is_int($b['revision']??null)||$b['revision']<0)tj_fail(400,'validation_error');
    $values=[];$scheduleChanged=false;
    if(array_key_exists('hidden',$b)||array_key_exists('archived',$b)){
        $field=array_key_exists('hidden',$b)?'hidden':'archived';
        if(!is_bool($b[$field]))tj_fail(400,'validation_error');
        $values[$field]=(int)$b[$field];
    }else{
        $values['name']=tj_finance_text($b['name']??null,100,true);
        $scheduleChanged=count(array_intersect(['total_toman','count','first_due_date'],array_keys($b)))>0;
        if($scheduleChanged){
            if(!is_int($b['total_toman']??null)||!is_int($b['count']??null)||!is_string($b['first_due_date']??null))tj_fail(400,'validation_error');
            tj_installment_schedule($b['total_toman'],$b['count'],$b['first_due_date']);
            $values+=['total_toman'=>$b['total_toman'],'installment_count'=>$b['count'],'first_due_date'=>$b['first_due_date']];
        }
    }
    tj_tx_begin($db);tj_finance_lock_user($db,$uid);$q=$db->prepare('SELECT * FROM tj_finance_installments WHERE user_id=? AND client_id=?');$q->execute([$uid,$client]);$row=$q->fetch();
    if(!$row){tj_tx_rollback($db);tj_fail(404,'not_found');}
    $matches=true;
    foreach($values as $key=>$value)if((is_int($value)?(int)$row[$key]:$row[$key])!==$value)$matches=false;
    if((int)$row['revision']===$b['revision']+1&&$matches){tj_tx_commit($db);tj_json(tj_installment_plan($row));}
    if((int)$row['revision']!==$b['revision']){tj_tx_rollback($db);tj_fail(409,'request_conflict');}
    if($scheduleChanged){
        $q=$db->prepare('SELECT COUNT(*) FROM tj_finance_installment_payments WHERE plan_id=?');$q->execute([$row['id']]);
        $paid=(int)$q->fetchColumn();
        if($paid>0){
            tj_tx_rollback($db);tj_fail(409,'request_conflict');
        }
    }
    $fields=implode(',',array_map(fn($key)=>$key.'=?',array_keys($values)));
    $db->prepare("UPDATE tj_finance_installments SET $fields,revision=revision+1 WHERE id=?")->execute([...array_values($values),$row['id']]);
    $row=array_replace($row,$values);$row['revision']++;tj_tx_commit($db);tj_json(tj_installment_plan($row));
}
function tj_installment_pay(): void {
    $uid=(int)tj_require_user()['id'];$b=tj_body();$db=tj_db();$client=tj_finance_text($b['client_id']??null,80,true);$account=tj_finance_id($b['account_id']??null);$index=$b['index']??null;
    tj_tx_begin($db);tj_finance_lock_user($db,$uid);$q=$db->prepare('SELECT * FROM tj_finance_installments WHERE user_id=? AND client_id=?');$q->execute([$uid,$client]);$plan=$q->fetch();
    if(!$plan){tj_tx_rollback($db);tj_fail(404,'not_found');}
    if(!is_int($index)||$index<0||$index>=(int)$plan['installment_count']){tj_tx_rollback($db);tj_fail(400,'validation_error');}
    $row=tj_installment_schedule((int)$plan['total_toman'],(int)$plan['installment_count'],$plan['first_due_date'])[$index];
    if((array_key_exists('expected_amount_toman',$b)&&$b['expected_amount_toman']!==$row['amount_toman'])
        ||(array_key_exists('expected_due_date',$b)&&$b['expected_due_date']!==$row['due_date'])){
        tj_tx_rollback($db);tj_fail(409,'request_conflict');
    }
    $q=$db->prepare('SELECT * FROM tj_finance_installment_payments WHERE plan_id=? AND installment_index=?');$q->execute([$plan['id'],$index]);$old=$q->fetch();
    if($old){if((int)$old['account_id']!==$account){tj_tx_rollback($db);tj_fail(409,'request_conflict');}tj_tx_commit($db);tj_json(['client_id'=>$client,'index'=>$index,'account_id'=>$account]);}
    if($plan['archived'] || $plan['hidden']){tj_tx_rollback($db);tj_fail(409,'request_conflict');}
    $stable='installment-'.$plan['id'].'-'.$index;
    [$tx,$created]=tj_finance_post($db,$uid,$stable,'expense',$row['amount_toman'],$account,null,null,'[Installment payment] '.$plan['name'],'installment:'.$client.':'.$index,null);
    $db->prepare('INSERT INTO tj_finance_installment_payments(plan_id,installment_index,account_id,transaction_id) VALUES(?,?,?,?)')->execute([$plan['id'],$index,$account,$tx]);
    $q=$db->prepare('SELECT COUNT(*) FROM tj_finance_installment_payments WHERE plan_id=?');
    $q->execute([$plan['id']]);
    if((int)$q->fetchColumn()===(int)$plan['installment_count']){
        $db->prepare('UPDATE tj_finance_installments SET archived=1,revision=revision+1 WHERE id=?')->execute([$plan['id']]);
    }
    tj_tx_commit($db);tj_json(['client_id'=>$client,'index'=>$index,'account_id'=>$account]);
}
