<?php
declare(strict_types=1);
/* Real SQLite schema/handlers, provider transport doubles; no Google request. */
$root=sys_get_temp_dir().'/tj-gcal-'.bin2hex(random_bytes(6));
mkdir($root,0700,true);
putenv('TJ_DATA_DIR='.$root);
putenv('TJ_CONFIG='.$root.'/config.php');
putenv('TJ_SECRETS='.$root.'/secrets.php');
file_put_contents($root.'/config.php', '<?php return '.var_export([
    'db_dsn'=>'sqlite:'.$root.'/test.sqlite', 'app_url'=>'https://test.example/demo/',
    'google_client_id'=>'test','google_client_secret'=>'test',
    'google_redirect_uri'=>'https://test.example/api/v1/auth/google/callback',
    'google_calendar_redirect_uri'=>'https://test.example/api/v1/integrations/google-calendar/callback',
],true).';');
require __DIR__.'/../lib/bootstrap.php';
require __DIR__.'/../lib/google_oauth.php';
require __DIR__.'/../lib/google-calendar.php';
function check(bool $value,string $message): void {if(!$value)throw new RuntimeException($message);}
$db=tj_db();
check((int)$db->query('SELECT MAX(version) FROM tj_schema')->fetchColumn()===42,'schema42');
$db->prepare('INSERT INTO tj_users(email,password_hash,created_at,updated_at) VALUES (?,?,?,?)')->execute(['calendar@example.com','!',tj_now(),tj_now()]);
$uid=(int)$db->lastInsertId();
$token=tj_gcal_seal('private-refresh',$uid);
check(strpos($token,'private-refresh')===false,'encrypted credential');
check(tj_gcal_open($token,$uid)==='private-refresh','credential roundtrip');
check(tj_gcal_open($token,$uid+1)===null,'owner binding');
$db->prepare('INSERT INTO tj_google_calendar(user_id,generation,token_enc,events_enc,error_code) VALUES (?,?,?,?,?)')->execute([$uid,'generation',$token,tj_gcal_seal([],$uid),'']);
$exchange=static function(string $url,array $data) use($uid): array {
    check($data['refresh_token']==='private-refresh','private token used server-side');
    return ['access_token'=>'access'];
};
$event=['id'=>'recurring-instance','summary'=>'First','start'=>['date'=>'2026-12-15'],'end'=>['date'=>'2026-12-17']];
$calls=0;
tj_gcal_run($uid,$exchange,static function($access,$params) use(&$calls,$event): array {
    $calls++;check($access==='access','access header');
    return $calls===1?['items'=>[$event],'nextPageToken'=>'page2']:['items'=>[$event,array_merge($event,['id'=>'cancelled','status'=>'cancelled'])]];
});
$state=tj_gcal_state($uid);
check($calls===2,'all pages');
check(count($state['events'])===1,'deduplicate and skip cancellation');
check($state['events'][0]['endDate']==='2026-12-16','exclusive all-day end');
check(!array_key_exists('token_enc',$state),'no tokens in response');
check(substr($state['synced_at'],-1)==='Z','UTC timestamp is explicit');
$db->prepare('UPDATE tj_google_calendar SET synced_at=? WHERE user_id=?')->execute([tj_now(-120),$uid]);
$manualCalls=0;
$manualFetch=static function()use(&$manualCalls,$event):array{$manualCalls++;return ['items'=>[$event]];};
tj_gcal_run($uid,$exchange,$manualFetch);
check($manualCalls===0,'automatic refresh interval');
tj_gcal_run($uid,$exchange,$manualFetch,true);
check($manualCalls===1,'manual refresh can update recent data');
tj_gcal_run($uid,$exchange,$manualFetch,true);
check($manualCalls===1,'manual refresh remains bounded');
$db->prepare('UPDATE tj_google_calendar SET synced_at=? WHERE user_id=?')->execute([tj_now(-3600),$uid]);
$calls=0;
tj_gcal_run($uid,$exchange,static function($access,$params) use(&$calls,$event): array {
    if(++$calls===2)throw new DomainException('temporary failure');
    return ['items'=>[array_merge($event,['summary'=>'Changed'])],'nextPageToken'=>'page2'];
});
check(tj_gcal_state($uid)['events'][0]['title']==='First','partial failure preserves snapshot');
$db->prepare('UPDATE tj_google_calendar SET sync_until=NULL WHERE user_id=?')->execute([$uid]);
tj_gcal_run($uid,$exchange,static fn()=>['items'=>[]]);
check(tj_gcal_state($uid)['events']===[],'removed events disappear');
$db->prepare('UPDATE tj_google_calendar SET synced_at=? WHERE user_id=?')->execute([tj_now(-3600),$uid]);
tj_gcal_run($uid,static function()use($db,$uid):array{$db->prepare('DELETE FROM tj_google_calendar WHERE user_id=?')->execute([$uid]);return ['access_token'=>'access'];},static fn()=>['items'=>[]]);
check(tj_gcal_row($uid)===null,'disconnect during sync cannot recreate row');
$timed=tj_gcal_event(['id'=>'time','start'=>['dateTime'=>'2026-12-15T22:00:00Z'],'end'=>['dateTime'=>'2026-12-15T23:00:00Z']]);
check($timed['date']==='2026-12-16' && $timed['startTime']==='01:30','Tehran conversion');
check(tj_gcal_event(['id'=>'bad','start'=>[],'end'=>[]])===null,'invalid dates excluded');
echo "Google Calendar PHP schema/encryption/paging/atomic replacement/ownership checks passed\n";
