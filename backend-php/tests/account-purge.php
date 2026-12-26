<?php
declare(strict_types=1);

$root = sys_get_temp_dir() . '/tj-purge-' . bin2hex(random_bytes(6));
mkdir($root, 0700);
putenv('TJ_DATA_DIR=' . $root);
putenv('TJ_CONFIG=' . $root . '/config.php');
putenv('TJ_SECRETS=' . $root . '/secrets.php');
require __DIR__ . '/../lib/bootstrap.php';
require __DIR__ . '/../lib/auth.php';

$db = tj_db();
$insert = $db->prepare('INSERT INTO tj_users(email,password_hash,created_at,updated_at,public_id,display_id) VALUES (?,?,?,?,?,?)');
$insert->execute(['purge@example.test', 'fixture', tj_now(), tj_now(), str_repeat('b',32), 'ACCOUNT1']);
$ownerId = (int)$db->lastInsertId();
$insert->execute(['peer@example.test', 'fixture', tj_now(), tj_now(), str_repeat('c',32), 'ACCOUNT2']);
$peerId = (int)$db->lastInsertId();
$db->prepare('INSERT INTO tj_groups(public_id,name,owner_id,invite_token,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    ->execute([str_repeat('a',32), 'Shared', $peerId, 'test-invite', tj_now(), tj_now()]);
$groupId = (int)$db->lastInsertId();
$insert = $db->prepare('INSERT INTO tj_group_items(group_id,item_id,kind,data,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?)');
$insert->execute([$groupId, 'owned', 'task', '{}', $ownerId, tj_now(), tj_now()]);
$insert->execute([$groupId, 'peer', 'task', '{}', $peerId, tj_now(), tj_now()]);
$query = $db->prepare('SELECT * FROM tj_users WHERE id = ?');
$query->execute([$ownerId]);
$owner = $query->fetch();
$db->prepare('INSERT INTO tj_finance_debts(user_id,client_id,kind,person,subject,principal_toman,remind,friend_id) VALUES (?,?,?,?,?,?,?,?)')
    ->execute([$peerId, 'peer-test', 'debt', 'Deleting user', 'Shared obligation', 10, 0, $owner['public_id']]);

tj_purge_user($owner);
$query->execute([$ownerId]);
if ($query->fetch() || $db->query('SELECT item_id FROM tj_group_items')->fetchAll(PDO::FETCH_COLUMN) !== ['peer']
    || (int)$db->query("SELECT COUNT(*) FROM tj_finance_debts WHERE client_id='peer-test'")->fetchColumn() !== 0) {
    throw new RuntimeException('Unexpected account purge result');
}
echo "Account purge passed\n";
