<?php
declare(strict_types=1);

$config = tempnam(sys_get_temp_dir(), 'tj-activity-');
file_put_contents($config, "<?php return ['db_dsn' => 'sqlite::memory:'];");
putenv('TJ_CONFIG=' . $config);
require __DIR__ . '/../lib/bootstrap.php';
require __DIR__ . '/../lib/account-activity.php';
require __DIR__ . '/../lib/admin_users.php';

function expect_activity($actual, $expected): void {
    if ($actual !== $expected) throw new RuntimeException(json_encode(['expected'=>$expected, 'actual'=>$actual]));
}

$db = tj_db();
unlink($config);
$insert = $db->prepare('INSERT INTO tj_users(email,password_hash,created_at,updated_at,public_id,display_id,status) VALUES (?,?,?,?,?,?,?)');
$old = tj_now(-60 * 86400);
$new = tj_now(-2 * 86400);
$coverage = tj_now(-10 * 86400);
$db->prepare('UPDATE tj_activity_window SET started_at = ? WHERE id = 1')->execute([$coverage]);
foreach ([[$old,'active'], [$new,'active'], [$old,'active'], [$old,'suspended']] as $i => [$created,$status]) {
    $insert->execute(["fixture-$i@example.test",'fixture',$created,$created,str_pad((string)$i,32,'0'),"ACCOUNT$i",$status]);
}

$saved = $db->prepare('INSERT INTO tj_user_data(user_id,data,updated_at) VALUES (?,?,?)');
$saved->execute([1, '{"settings":{"prefs":{"setupReferral":"friends"}}}', $new]);
$saved->execute([2, '{"settings":{"prefs":{"setupReferral":"unknown"}}}', $new]);
$saved->execute([3, '{invalid', $new]);
expect_activity(tj_admin_user_referrals($db, []), []);
expect_activity(tj_admin_user_referrals($db, [1,2,3,4]), [1=>'friends']);
expect_activity(tj_admin_user_referrals($db, [4]), []);
expect_activity(tj_admin_referral_counts($db), [
    'telegram'=>0, 'instagram'=>0, 'friends'=>1, 'sms'=>0, 'google'=>0, 'other'=>0, 'unanswered'=>3,
]);

$db->prepare('UPDATE tj_user_data SET data = ? WHERE user_id = 2')
    ->execute(['{"settings":{"prefs":{"setupReferral":"friends"}}}']);
expect_activity(tj_admin_referral_counts($db)['friends'], 2);

expect_activity(tj_activity_changed_kinds(['tasks'=>[],'settings'=>['theme'=>'dark']], ['tasks'=>[], 'settings'=>['theme'=>'light']]), []);
expect_activity(tj_activity_changed_kinds(['habits'=>[['done'=>false]]], ['habits'=>[['done'=>true]],'events'=>[['id'=>'fixture']]]), ['habit','event']);
tj_record_activity($db, 1, ['task','habit']);
tj_record_activity($db, 1, ['task']);
tj_record_activity($db, 2, ['message','debt']);
tj_record_activity($db, 4, ['event']);
$db->prepare('INSERT INTO tj_account_activity(user_id, activity_day, last_at, event_writes) VALUES (?, ?, ?, 1)')
    ->execute([2, tj_activity_since(91), tj_now(-90 * 86400)]);
$db->exec('UPDATE tj_activity_window SET pruned_day = NULL');
tj_record_activity($db, 1, ['event']);

$recent = tj_activity_recent_users($db, [1,2,3,4]);
expect_activity(array_keys($recent), [1,4]);
foreach ($db->query('SELECT * FROM tj_users ORDER BY id')->fetchAll() as $i => $user) {
    expect_activity(tj_activity_status($user, isset($recent[$user['id']]), $coverage), ['active','inactive','unknown','excluded'][$i]);
}
$counts = tj_activity_overview($db, 7);
expect_activity([$counts['eligible'],$counts['active'],$counts['inactive'],$counts['unknown']], [3,1,1,1]);
expect_activity(count($counts['daily']), 1);
expect_activity([(int)$counts['daily'][0]['users'],(int)$counts['daily'][0]['tasks'],(int)$counts['daily'][0]['events']], [1,2,1]);
$detail = tj_activity_account($db, 1);
expect_activity($detail['totals'], ['tasks'=>2,'habits'=>1,'events'=>1]);
expect_activity($detail['active_days'], 1);
expect_activity((int)$db->query('SELECT COUNT(*) FROM tj_account_activity WHERE user_id = 2')->fetchColumn(), 0);

foreach (['engaged'=>1,'unengaged'=>2,'unknown'=>3] as $filter=>$id) {
    [$where,$params] = tj_admin_user_where(['filter'=>$filter], false);
    $query = $db->prepare('SELECT id FROM tj_users'.$where);
    $query->execute($params);
    expect_activity(array_map('intval',$query->fetchAll(PDO::FETCH_COLUMN)), [$id]);
}
$db->exec('DELETE FROM tj_users WHERE id = 1');
expect_activity((int)$db->query('SELECT COUNT(*) FROM tj_account_activity WHERE user_id = 1')->fetchColumn(), 0);
echo "Account activity: PASS\n";
