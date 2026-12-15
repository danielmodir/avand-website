<?php
/* Read-only primary Google calendar. Credentials and snapshots stay outside
 * the personal sync document; a complete paginated window replaces atomically. */
declare(strict_types=1);
const TJ_GCAL_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';

function tj_gcal_uri(): string { return (string)(tj_config()['google_calendar_redirect_uri'] ?? ''); }
function tj_gcal_enabled(): bool { return tj_google_enabled() && strpos(tj_gcal_uri(), 'https://') === 0; }
function tj_gcal_seal($value, int $uid): string {
    return tj_encrypt(json_encode(['owner'=>$uid,'value'=>$value],JSON_UNESCAPED_UNICODE));
}
function tj_gcal_open(string $blob, int $uid) {
    $value=json_decode((string)tj_decrypt($blob),true);
    return is_array($value) && ($value['owner']??null)===$uid ? ($value['value']??null) : null;
}
function tj_gcal_row(int $uid): ?array {
    $q=tj_db()->prepare('SELECT * FROM tj_google_calendar WHERE user_id=?'); $q->execute([$uid]);
    return $q->fetch() ?: null;
}
function tj_gcal_state(int $uid): array {
    $r=tj_gcal_row($uid);
    return ['enabled'=>tj_gcal_enabled(), 'connected'=>!empty($r['token_enc']),
        'synced_at'=>!empty($r['synced_at'])?str_replace(' ','T',$r['synced_at']).'Z':null, 'error'=>$r['error_code']??'',
        'events'=>$r ? (tj_gcal_open($r['events_enc'],$uid) ?: []) : []];
}
function tj_gcal_get(): void { $u=tj_require_user(); tj_json(tj_gcal_state((int)$u['id'])); }
function tj_gcal_connect(): void {
    $u=tj_require_user(); if(!tj_gcal_enabled()) tj_fail(503,'google_calendar_disabled');
    tj_throttle('gcal_connect',(string)$u['id'],10,600);
    $state=tj_random_token(); $verifier=tj_random_token(); $generation=tj_hash($state);
    $db=tj_db(); tj_tx_begin($db);
    try {
        $db->prepare('DELETE FROM tj_google_calendar WHERE user_id=?')->execute([$u['id']]);
        $db->prepare('INSERT INTO tj_google_calendar (user_id,generation,token_enc,events_enc,error_code) VALUES (?,?,?,?,?)')
           ->execute([$u['id'],$generation,'',tj_gcal_seal([],(int)$u['id']),'']);
        tj_tx_commit($db);
    } catch(Throwable $e){tj_tx_rollback($db);throw $e;}
    $data=implode('|',[$u['id'],$state,$verifier,time()+600]);
    $cookie=$data.'|'.hash_hmac('sha256',$data,base64_decode(tj_secrets()['enc_key']));
    setcookie('tj_gcal_flow',$cookie,['expires'=>time()+600,'secure'=>true,'httponly'=>true,'samesite'=>'Lax','path'=>parse_url(tj_gcal_uri(),PHP_URL_PATH)]);
    $cfg=tj_config();
    tj_json(['url'=>'https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
        'client_id'=>$cfg['google_client_id'],'redirect_uri'=>tj_gcal_uri(),'response_type'=>'code',
        'scope'=>TJ_GCAL_SCOPE,'access_type'=>'offline','prompt'=>'consent select_account','state'=>$state,
        'code_challenge_method'=>'S256','code_challenge'=>rtrim(strtr(base64_encode(hash('sha256',$verifier,true)),'+/','-_'),'='),
    ])]);
}
function tj_gcal_callback(): void {
    $parts=explode('|',$_COOKIE['tj_gcal_flow']??'');
    if(count($parts)!==5) tj_fail(400,'invalid_state');
    $mac=array_pop($parts); [$uid,$state,$verifier,$expires]=$parts;
    if(!hash_equals(hash_hmac('sha256',implode('|',$parts),base64_decode(tj_secrets()['enc_key'])),$mac)
       || !is_string($_GET['state']??null) || !hash_equals($state,$_GET['state']) || (int)$expires<=time()) tj_fail(400,'invalid_state');
    setcookie('tj_gcal_flow','',['expires'=>1,'secure'=>true,'httponly'=>true,'samesite'=>'Lax','path'=>parse_url(tj_gcal_uri(),PHP_URL_PATH)]);
    $r=tj_gcal_row((int)$uid); $generation=tj_hash($state);
    if(!$r || !hash_equals($r['generation'],$generation) || !empty($r['token_enc'])) tj_fail(400,'invalid_state');
    $result='google_calendar_cancelled';
    if(!isset($_GET['error']) && is_string($_GET['code']??null)){
        try {
            $cfg=tj_config(); $tokens=tj_google_json('https://oauth2.googleapis.com/token',[
                'client_id'=>$cfg['google_client_id'],'client_secret'=>$cfg['google_client_secret'],
                'redirect_uri'=>tj_gcal_uri(),'code'=>$_GET['code'],'grant_type'=>'authorization_code','code_verifier'=>$verifier]);
            if(empty($tokens['refresh_token']) || !in_array(TJ_GCAL_SCOPE,explode(' ',$tokens['scope']??''),true)) throw new DomainException('google_calendar_permission');
            $q=tj_db()->prepare("UPDATE tj_google_calendar SET token_enc=? WHERE user_id=? AND generation=? AND token_enc='' AND EXISTS (SELECT 1 FROM tj_users WHERE id=? AND status='active')");
            $q->execute([tj_gcal_seal($tokens['refresh_token'],(int)$uid),(int)$uid,$generation,(int)$uid]);
            $result=$q->rowCount()===1?'connected':'google_calendar_failed';
        }catch(DomainException $e){$result='google_calendar_failed';}
    }
    tj_google_redirect(tj_config()['app_url'].'#google_calendar='.$result);
}
function tj_gcal_disconnect(): void {
    $u=tj_require_user(); tj_db()->prepare('DELETE FROM tj_google_calendar WHERE user_id=?')->execute([$u['id']]);
    tj_json(tj_gcal_state((int)$u['id']));
}
function tj_gcal_event(array $e): ?array {
    if(($e['status']??'')==='cancelled' || !is_string($e['id']??null)) return null;
    $start=$e['start']??[]; $end=$e['end']??[]; $all=isset($start['date']);
    try {
        $zone=new DateTimeZone('Asia/Tehran');
        $s=new DateTimeImmutable($start[$all?'date':'dateTime']??'invalid');
        $t=new DateTimeImmutable($end[$all?'date':'dateTime']??'invalid');
        if($all) $t=$t->modify('-1 day'); else {$s=$s->setTimezone($zone);$t=$t->setTimezone($zone);}
    }catch(Exception $ex){return null;}
    return ['id'=>'gcal-'.hash('sha256',$e['id']),'externalSource'=>'google',
        'title'=>mb_substr((string)($e['summary']??'Google Calendar'),0,300),'description'=>mb_substr((string)($e['description']??''),0,10000),
        'date'=>$s->format('Y-m-d'),'endDate'=>$t->format('Y-m-d'),'timeMode'=>'range',
        'startTime'=>$all?null:$s->format('H:i'),'endTime'=>$all?null:$t->format('H:i'),
        'location'=>mb_substr((string)($e['location']??''),0,500),'recurrence'=>['mode'=>null],
        'notification'=>['type'=>null],'showInPlanning'=>true,'showInOccasions'=>true];
}
function tj_gcal_fetch(string $access,array $params): array {
    $c=curl_init('https://www.googleapis.com/calendar/v3/calendars/primary/events?'.http_build_query($params));
    curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,
        CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$access]]);
    $body=curl_exec($c);$status=curl_getinfo($c,CURLINFO_HTTP_CODE);curl_close($c);
    $data=is_string($body)?json_decode($body,true):null;
    if($status!==200 || !is_array($data)) throw new DomainException('google_calendar_failed');
    return $data;
}
function tj_gcal_run(int $uid, ?callable $exchange = null, ?callable $fetch = null, bool $force = false): void {
    $r=tj_gcal_row($uid);if(!$r || !$r['token_enc'] || ($r['synced_at'] && $r['synced_at']>tj_now($force?-60:-900)))return;
    $q=tj_db()->prepare('UPDATE tj_google_calendar SET sync_until=? WHERE user_id=? AND generation=? AND (sync_until IS NULL OR sync_until<?)');
    $q->execute([tj_now(360),$uid,$r['generation'],tj_now()]); if($q->rowCount()!==1)return;
    try {
        $exchange=$exchange??'tj_google_json'; $fetch=$fetch??'tj_gcal_fetch';
        $cfg=tj_config();$tokens=$exchange('https://oauth2.googleapis.com/token',[
            'client_id'=>$cfg['google_client_id'],'client_secret'=>$cfg['google_client_secret'],
            'refresh_token'=>tj_gcal_open($r['token_enc'],$uid),'grant_type'=>'refresh_token']);
        if(empty($tokens['access_token']))throw new DomainException('google_calendar_failed');
        $params=['singleEvents'=>'true','showDeleted'=>'false','maxResults'=>2500,
            'timeMin'=>gmdate('Y-m-d\TH:i:s\Z',time()-30*86400),'timeMax'=>gmdate('Y-m-d\TH:i:s\Z',time()+365*86400)];
        $events=[];$page=0;
        do{
            if(++$page>20)throw new DomainException('google_calendar_limit');
            $data=$fetch($tokens['access_token'],$params);
            foreach($data['items']??[] as $e){$event=tj_gcal_event($e);if($event)$events[$event['id']]=$event;if(count($events)>5000)throw new DomainException('google_calendar_limit');}
            $params['pageToken']=$data['nextPageToken']??'';
        }while($params['pageToken']);
        $snapshot=json_encode(array_values($events),JSON_UNESCAPED_UNICODE);
        if(strlen($snapshot)>3*1024*1024)throw new DomainException('google_calendar_limit');
        tj_db()->prepare("UPDATE tj_google_calendar SET events_enc=?,synced_at=?,sync_until=NULL,error_code='' WHERE user_id=? AND generation=?")
            ->execute([tj_gcal_seal(array_values($events),$uid),tj_now(),$uid,$r['generation']]);
    }catch(Throwable $e){
        tj_db()->prepare("UPDATE tj_google_calendar SET sync_until=?,error_code='google_calendar_failed' WHERE user_id=? AND generation=?")
            ->execute([tj_now(300),$uid,$r['generation']]);
    }
}
function tj_gcal_sync(): void {$u=tj_require_user();tj_gcal_run((int)$u['id'],null,null,true);tj_json(tj_gcal_state((int)$u['id']));}
