<?php
declare(strict_types=1);

// New group splits record both sides immediately; old pending shares keep their own decision flow.
function tj_group_split_row(array $row, int $viewer): array {
    $q = tj_db()->prepare('SELECT s.*,u.public_id FROM tj_group_split_shares s JOIN tj_users u ON u.id=s.recipient_id WHERE s.split_id=? ORDER BY u.public_id');
    $q->execute([$row['id']]);
    $shares = [];
    foreach ($q as $s) $shares[] = ['id'=>$s['id'],'recipientId'=>$s['public_id'],'name'=>$s['name'],
        'amount'=>(int)$s['amount'],'status'=>$s['status'],'me'=>(int)$s['recipient_id']===$viewer];
    $q = tj_db()->prepare('SELECT public_id FROM tj_users WHERE id=?'); $q->execute([$row['sender_id']]);
    return ['id'=>$row['id'],'groupId'=>$row['group_public'],'clientId'=>$row['client_id'],'senderId'=>$q->fetchColumn(),
        'title'=>$row['title'],'amount'=>(int)$row['amount'],'createdAt'=>str_replace(' ','T',$row['created_at']).'Z','shares'=>$shares];
}

function tj_group_splits_list(string $gid): void {
    $me=tj_require_user(); $g=tj_group_mine($me,$gid);
    $q=tj_db()->prepare('SELECT * FROM tj_group_splits WHERE group_id=? ORDER BY created_at DESC,id DESC'); $q->execute([$g['id']]);
    $rows=[]; foreach($q->fetchAll() as $r){$r['group_public']=$gid;$rows[]=tj_group_split_row($r,(int)$me['id']);}
    tj_json($rows);
}

function tj_group_split_create(string $gid): void {
    $me=tj_require_user(); $b=tj_body(); $members=$b['members']??null;
    if(!is_string($b['clientId']??null)||!preg_match('/^[A-Za-z0-9_-]{1,80}$/D',$b['clientId'])
        ||!is_string($b['title']??null)||!trim($b['title'])||mb_strlen(trim($b['title']))>160
        ||!is_int($b['amount']??null)||$b['amount']<2||$b['amount']>TJ_FINANCE_MAX_TOMAN
        ||!is_array($members)||count($members)<2||count($members)>30)tj_fail(400,'validation_error');
    foreach($members as $id)if(!is_string($id)||!preg_match('/^[a-f0-9]{32}$/D',$id))tj_fail(400,'validation_error');
    if(count(array_unique($members))!==count($members)||!in_array($me['public_id'],$members,true)||$b['amount']<count($members))tj_fail(400,'validation_error');
    sort($members,SORT_STRING); $title=trim($b['title']);$db=tj_db();tj_tx_begin($db);
    try{
        $g=tj_group_mine($me,$gid,true);
        // Lock the common group row so concurrent member proposals share the cap.
        $lock=tj_driver()==='mysql'?' FOR UPDATE':'';
        $q=$db->prepare('SELECT id FROM tj_groups WHERE id=?'.$lock);$q->execute([$g['id']]);$q->fetch();
        $q=$db->prepare('SELECT * FROM tj_group_splits WHERE group_id=? AND sender_id=? AND client_id=?');
        $q->execute([$g['id'],$me['id'],$b['clientId']]);$row=$q->fetch();$created=!$row;
        if($row){
            $row['group_public']=$gid;$old=tj_group_split_row($row,(int)$me['id']);
            if($row['title']!==$title||(int)$row['amount']!==$b['amount']||array_column($old['shares'],'recipientId')!==$members){tj_tx_rollback($db);tj_fail(409,'idempotency_conflict');}
        }else{
            if(!tj_group_can_add($g,$me)){tj_tx_rollback($db);tj_fail(403,'not_admin');}
            $q=$db->prepare('SELECT COUNT(*) FROM tj_group_splits WHERE group_id=?');$q->execute([$g['id']]);
            if((int)$q->fetchColumn()>=500){tj_tx_rollback($db);tj_fail(400,'too_many_items');}
            $q=$db->prepare("SELECT u.id,u.public_id,u.username,u.display_id FROM tj_group_members m JOIN tj_users u ON u.id=m.user_id WHERE m.group_id=? AND u.status='active'");$q->execute([$g['id']]);
            $people=[];foreach($q->fetchAll() as $u)$people[$u['public_id']]=$u;
            foreach($members as $id)if(!isset($people[$id])){tj_tx_rollback($db);tj_fail(404,'not_found');}
            $row=['id'=>tj_new_public_id(),'group_public'=>$gid,'client_id'=>$b['clientId'],'sender_id'=>$me['id'],'title'=>$title,'amount'=>$b['amount'],'created_at'=>tj_now()];
            $db->prepare('INSERT INTO tj_group_splits(id,group_id,sender_id,client_id,title,amount,created_at) VALUES(?,?,?,?,?,?,?)')
                ->execute([$row['id'],$g['id'],$me['id'],$b['clientId'],$title,$b['amount'],$row['created_at']]);
            $base=intdiv($b['amount'],count($members));$remainder=$b['amount']%count($members);
            $insert=$db->prepare('INSERT INTO tj_group_split_shares(id,split_id,recipient_id,name,amount,status) VALUES(?,?,?,?,?,?)');
            foreach($members as $i=>$id){
                $u=$people[$id];$shareId=tj_new_public_id();$amount=$base+($i<$remainder?1:0);$payer=$id===$me['public_id'];
                $insert->execute([$shareId,$row['id'],$u['id'],$u['username']?'@'.$u['username']:'TJ-'.$u['display_id'],$amount,$payer?'payer':'accepted']);
                if(!$payer)tj_finance_accept_friend_debt($db,['id'=>$shareId,'sender_id'=>$me['id'],'title'=>$title,'amount'=>$amount,'activity_date'=>null,'debt_direction'=>'recipient'],(int)$u['id']);
            }
        }
        tj_tx_commit($db);
    }catch(Throwable $e){tj_tx_rollback($db);throw $e;}
    tj_json(tj_group_split_row($row,(int)$me['id']),$created?201:200);
}

function tj_group_split_decide(string $gid,string $sid): void {
    $me=tj_require_user();$b=tj_body();$db=tj_db();
    if(array_keys($b)!==['decision']||!in_array($b['decision'],['accept','reject'],true))tj_fail(400,'validation_error');
    tj_tx_begin($db);
    try{
        $g=tj_group_mine($me,$gid,true);$lock=tj_driver()==='mysql'?' FOR UPDATE':'';
        $q=$db->prepare('SELECT s.*,b.sender_id,b.title,b.group_id FROM tj_group_split_shares s JOIN tj_group_splits b ON b.id=s.split_id WHERE s.id=? AND b.group_id=? AND s.recipient_id=?'.$lock);
        $q->execute([$sid,$g['id'],$me['id']]);$s=$q->fetch();
        if(!$s||(int)$s['sender_id']===(int)$me['id']){tj_tx_rollback($db);tj_fail(404,'not_found');}
        $desired=$b['decision']==='accept'?'accepted':'rejected';
        if(!in_array($s['status'],['pending',$desired],true)){tj_tx_rollback($db);tj_fail(409,'decision_conflict');}
        if($s['status']==='pending'){
            if($desired==='accepted')tj_finance_accept_friend_debt($db,['id'=>$s['id'],'sender_id'=>$s['sender_id'],'title'=>$s['title'],'amount'=>(int)$s['amount'],'activity_date'=>null,'debt_direction'=>'recipient'],(int)$me['id']);
            $db->prepare('UPDATE tj_group_split_shares SET status=? WHERE id=?')->execute([$desired,$sid]);
        }
        tj_tx_commit($db);
    }catch(Throwable $e){tj_tx_rollback($db);throw $e;}
    $q=$db->prepare('SELECT * FROM tj_group_splits WHERE id=?');$q->execute([$s['split_id']]);$row=$q->fetch();$row['group_public']=$gid;
    tj_json(tj_group_split_row($row,(int)$me['id']));
}
