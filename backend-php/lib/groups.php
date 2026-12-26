<?php
/* Group planning: a group has a name, an owner and members (friends the
 * owner ticked, or anyone who opened its link). Members share the group's
 * tasks, habits and events; each item is ticked either by each person on
 * their own ("each") or once for everybody ("shared"). Admins (members
 * the owner marked) and the owner add items; everyone ticks. Every member picks
 * the group's color for themselves; nobody else sees it. Only the owner
 * deletes the group (or edits its name and members); the others can leave.
 * Same paths and shapes as the Django API's social module. */
declare(strict_types=1);
require_once __DIR__ . '/item-decoration.php';

const TJ_GROUPS_MAX = 20;          // groups one person can be in
const TJ_GROUP_MEMBERS_MAX = 30;
const TJ_GROUP_ITEMS_MAX = 500;
const TJ_GROUP_ITEM_BYTES = 400000; // one item's JSON (photos are data URLs)
const TJ_GROUP_KINDS = ['task', 'habit', 'event'];

function tj_group_color($c): ?string {
    return is_string($c) && preg_match('/^#[0-9A-Fa-f]{6}$/', $c) ? strtoupper($c) : null;
}

/* The group by public id, with my membership row; 404 if I'm not in it. */
function tj_group_mine(array $me, string $publicId, bool $lock = false): array {
    if (!preg_match('/^[a-f0-9]{32}$/', $publicId)) tj_fail(404, 'not_found');
    $lockSql = $lock && tj_driver() !== 'sqlite' ? ' FOR UPDATE' : '';
    $q = tj_db()->prepare('SELECT g.*, s.group_id AS supergroup, m.color AS my_color, m.role AS my_role FROM tj_groups g JOIN tj_group_members m ON m.group_id = g.id LEFT JOIN tj_supergroups s ON s.group_id = g.id WHERE m.user_id = ? AND g.public_id = ?' . $lockSql);
    $q->execute([$me['id'], $publicId]);
    $g = $q->fetch();
    if (!$g) tj_fail(404, 'not_found');
    return $g;
}

function tj_group_is_owner(array $g, array $me): bool { return (int)$g['owner_id'] === (int)$me['id']; }
function tj_group_can_manage_items(array $g, array $me): bool { return tj_group_is_owner($g, $me) || ($g['my_role'] ?? '') === 'admin'; }
function tj_group_can_add(array $g, array $me): bool { return tj_group_can_manage_items($g,$me) || ($g['my_role'] ?? '') === 'editor'; }
function tj_group_can_edit(array $g, array $me, array $item): bool {
    return tj_group_can_manage_items($g,$me) || (($g['my_role'] ?? '') === 'editor' && (int)$item['created_by'] === (int)$me['id']);
}

function tj_group_role_ids($ids): array {
    if (!is_array($ids) || count($ids)>TJ_GROUP_MEMBERS_MAX) tj_fail(400, 'validation_error');
    foreach($ids as $id) if(!is_string($id)) tj_fail(400,'validation_error');
    $ids=array_values(array_unique($ids));sort($ids,SORT_STRING);return $ids;
}
function tj_group_set_roles(int $groupId, ?array $admins, ?array $editors): void {
    if(array_intersect($admins??[],$editors??[]))tj_fail(400,'validation_error');
    $db = tj_db();
    $rules=[];$args=[];$reset=[];
    foreach(['admin'=>$admins,'editor'=>$editors] as $role=>$ids){
        if($ids===null)continue;
        $reset[]=$role;
        if(!$ids)continue;
        $in=implode(',',array_fill(0,count($ids),'?'));
        $rules[]="WHEN user_id IN (SELECT id FROM tj_users WHERE public_id IN ($in)) THEN ?";
        array_push($args,...array_merge($ids,[$role]));
    }
    if(!$reset)return;
    $in=implode(',',array_fill(0,count($reset),'?'));
    $cases=implode(' ',$rules);
    $db->prepare("UPDATE tj_group_members SET role=CASE $cases WHEN role IN ($in) THEN 'member' ELSE role END
        WHERE group_id=? AND user_id<>(SELECT owner_id FROM tj_groups WHERE id=?)")->execute(array_merge($args,$reset,[$groupId,$groupId]));
}

function tj_group_count_for(int $userId): int {
    $q = tj_db()->prepare('SELECT COUNT(*) AS n FROM tj_group_members WHERE user_id = ?');
    $q->execute([$userId]);
    return (int)$q->fetch()['n'];
}

function tj_group_new_token(): string {
    $q = tj_db()->prepare('SELECT 1 FROM tj_groups WHERE invite_token = ?');
    do { $tok = tj_random_code(20); $q->execute([$tok]); } while ($q->fetch());
    return $tok;
}

/* Friends' public ids -> numeric ids; every one must be an accepted friend. */
function tj_group_friend_ids(array $me, $ids): array {
    if (!is_array($ids)) tj_fail(400, 'validation_error', ['fields' => ['members' => ['invalid']]]);
    $out = [];
    $q = tj_db()->prepare("SELECT id FROM tj_users WHERE public_id = ? AND status = 'active'");
    foreach (array_unique($ids) as $pid) {
        if (!is_string($pid) || !preg_match('/^[a-f0-9]{32}$/', $pid)) tj_fail(400, 'validation_error', ['fields' => ['members' => ['invalid']]]);
        $q->execute([$pid]);
        $id = (int)($q->fetch()['id'] ?? 0);
        if (!$id || !tj_social_are_friends((int)$me['id'], $id)) tj_fail(400, 'not_a_friend');
        $out[] = $id;
    }
    return $out;
}

function tj_group_add_member(int $groupId, int $userId, string $color): void {
    $q = tj_db()->prepare('SELECT 1 FROM tj_group_members WHERE group_id = ? AND user_id = ?');
    $q->execute([$groupId, $userId]);
    if ($q->fetch()) return;
    tj_db()->prepare('INSERT INTO tj_group_members (group_id, user_id, color, joined_at) VALUES (?, ?, ?, ?)')->execute([$groupId, $userId, $color, tj_now()]);
}

/* GET /groups — my groups, their members, items and ticks. */
function tj_groups_payload(array $me): array {
    $db = tj_db();
    $uid = (int)$me['id'];
    $q = $db->prepare('SELECT g.*, s.group_id AS supergroup, m.color AS my_color, m.role AS my_role FROM tj_groups g JOIN tj_group_members m ON m.group_id = g.id LEFT JOIN tj_supergroups s ON s.group_id = g.id WHERE m.user_id = ? ORDER BY m.joined_at');
    $q->execute([$uid]);
    $groups = [];
    $byId = [];
    foreach ($q->fetchAll() as $g) {
        $owner = (int)$g['owner_id'] === $uid;
        $byId[(int)$g['id']] = $g['public_id'];
        $groups[(int)$g['id']] = [
            'id' => $g['public_id'], 'name' => $g['name'], 'photo' => $g['photo'] ?? '', 'color' => $g['my_color'],
            'group_type' => $g['supergroup'] ? 'supergroup' : 'ordinary',
            'owner' => $owner, 'admin' => $g['my_role'] === 'admin', 'role' => $owner?'owner':$g['my_role'], 'token' => $g['invite_token'], 'members' => [],
        ];
    }
    if (!$groups) return ['groups' => [], 'items' => []];
    $in = implode(',', array_keys($groups));
    $mq = $db->query("SELECT m.group_id, m.role, u.id, u.public_id, u.display_id, u.username FROM tj_group_members m JOIN tj_users u ON u.id = m.user_id
                      WHERE m.group_id IN ($in) AND u.status = 'active' ORDER BY m.joined_at");
    $owners = [];
    foreach ($groups as $gid => $g) $owners[$gid] = null;
    $ownerQ = $db->query("SELECT id, owner_id FROM tj_groups WHERE id IN ($in)");
    foreach ($ownerQ->fetchAll() as $r) $owners[(int)$r['id']] = (int)$r['owner_id'];
    foreach ($mq->fetchAll() as $m) {
        $owner=(int)$m['id'] === $owners[(int)$m['group_id']];
        $groups[(int)$m['group_id']]['members'][] = tj_social_card($m, 'member') + [
            'owner' => $owner, 'admin' => $m['role'] === 'admin', 'role' => $owner?'owner':$m['role'], 'me' => (int)$m['id'] === $uid,
        ];
    }
    $items = [];
    $iq = $db->query("SELECT i.*, u.public_id AS by_public, a.public_id AS assignee, w.progress FROM tj_group_items i LEFT JOIN tj_users u ON u.id = i.created_by LEFT JOIN tj_group_task_workflows w ON w.item_id = i.id LEFT JOIN tj_users a ON a.id = w.assignee_id WHERE i.group_id IN ($in) ORDER BY i.id");
    $rows = $iq->fetchAll();
    $marks = [];
    if ($rows) {
        $ids = implode(',', array_map(function ($r) { return (int)$r['id']; }, $rows));
        $kq = $db->query("SELECT k.item_id, k.mark_key, k.status, u.public_id, u.display_id, u.username, u.id AS uid FROM tj_group_marks k JOIN tj_users u ON u.id = k.user_id WHERE k.item_id IN ($ids)");
        foreach ($kq->fetchAll() as $k) {
            $marks[(int)$k['item_id']][] = [
                'key' => $k['mark_key'], 'status' => $k['status'], 'user' => $k['public_id'],
                'name' => $k['username'] ? '@' . $k['username'] : 'TJ-' . $k['display_id'], 'me' => (int)$k['uid'] === $uid,
            ];
        }
    }
    foreach ($rows as $r) {
        $items[] = [
            'id' => $r['item_id'], 'group' => $byId[(int)$r['group_id']], 'kind' => $r['kind'],
            'data' => json_decode((string)$r['data'], true) ?: new stdClass(), 'done_mode' => $r['done_mode'],
            'assignee' => $r['assignee'], 'progress' => $r['progress'],
            'by' => $r['by_public'], 'mine' => (int)$r['created_by'] === $uid,
            'marks' => $marks[(int)$r['id']] ?? [],
        ];
    }
    return ['groups' => array_values($groups), 'items' => $items];
}

function tj_groups_list(): void {
    tj_json(tj_groups_payload(tj_require_user()));
}

/* POST /groups {name, color, members: [friend public ids], admins: [some of them]} */
function tj_group_create(): void {
    $me = tj_require_user();
    tj_throttle('group_create', (string)$me['id'], 20, 3600);
    $b = tj_body();
    $name = tj_str($b, 'name', 60);
    if ($name === '') tj_fail(400, 'validation_error', ['fields' => ['name' => ['required']]]);
    $color = tj_group_color($b['color'] ?? null);
    if (!$color) tj_fail(400, 'validation_error', ['fields' => ['color' => ['invalid']]]);
    $groupType = $b['group_type'] ?? 'ordinary';
    if (!in_array($groupType, ['ordinary', 'supergroup'], true)) tj_fail(400, 'validation_error');
    $clientId = $b['clientId'] ?? null;
    if ($clientId !== null && (!is_string($clientId) || !preg_match('/^[A-Za-z0-9_-]{1,80}$/D', $clientId))) tj_fail(400, 'validation_error');
    $members=tj_group_role_ids($b['members']??[]);
    $admins=tj_group_role_ids($b['admins']??[]);
    $editors=tj_group_role_ids($b['editors']??[]);
    if(array_intersect($admins,$editors))tj_fail(400,'validation_error');
    $identity=[$name,$color,$groupType,$members,$admins];
    if($editors)$identity[]=$editors;
    $fingerprint=hash('sha256',json_encode($identity,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR));
    $db = tj_db();
    tj_tx_begin($db);
    try {
        // Serialize creates per owner before replay/cap checks; unique index is the final guard.
        $lock=tj_driver()==='mysql'?' FOR UPDATE':'';
        $q=$db->prepare('SELECT id FROM tj_users WHERE id=?'.$lock);$q->execute([$me['id']]);$q->fetch();
        if($clientId!==null){
            $q=$db->prepare('SELECT public_id,creation_hash FROM tj_groups WHERE owner_id=? AND creation_client_id=?');$q->execute([$me['id'],$clientId]);
            if($previous=$q->fetch()){
                if(!hash_equals($previous['creation_hash'],$fingerprint)){tj_tx_rollback($db);tj_fail(409,'idempotency_conflict');}
                tj_tx_commit($db);tj_json(tj_groups_payload($me)+['created'=>$previous['public_id']],200);
            }
        }
        $friends = tj_group_friend_ids($me, $b['members'] ?? []);
        if (count($friends) + 1 > TJ_GROUP_MEMBERS_MAX) tj_fail(400, 'too_many', ['max' => TJ_GROUP_MEMBERS_MAX]);
        if (tj_group_count_for((int)$me['id']) >= TJ_GROUPS_MAX) tj_fail(429, 'too_many_groups', ['max' => TJ_GROUPS_MAX]);
        $pid = tj_new_public_id();
        $db->prepare('INSERT INTO tj_groups (public_id, name, owner_id, invite_token, created_at, updated_at, creation_client_id, creation_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([$pid, $name, $me['id'], tj_group_new_token(), tj_now(), tj_now(), $clientId, $fingerprint]);
        $gid = (int)$db->lastInsertId();
        if ($groupType === 'supergroup') {
            $db->prepare('INSERT INTO tj_supergroups (group_id) VALUES (?)')->execute([$gid]);
        }
        tj_group_add_member($gid, (int)$me['id'], $color);
        // Friends start with the same color; each can change their own.
        foreach ($friends as $f) if (tj_group_count_for($f) < TJ_GROUPS_MAX) tj_group_add_member($gid, $f, $color);
        tj_group_set_roles($gid,$admins,$editors);
        tj_tx_commit($db);
    } catch (Throwable $e) {
        tj_tx_rollback($db);
        throw $e;
    }
    tj_json(tj_groups_payload($me) + ['created' => $pid], 201);
}

/* PATCH /groups/<id> {color} anyone (their own color); {name, members, admins} owner only. */
function tj_group_update(string $publicId): void {
    $me = tj_require_user();
    $g = tj_group_mine($me, $publicId);
    $b = tj_body();
    $db = tj_db();
    $profileFields = array_intersect(['name', 'members', 'admins', 'editors', 'photo'], array_keys($b));
    if ($profileFields && !tj_group_is_owner($g, $me)) tj_fail(403, 'not_owner');
    $admins=array_key_exists('admins',$b)?tj_group_role_ids($b['admins']):null;
    $editors=array_key_exists('editors',$b)?tj_group_role_ids($b['editors']):null;
    if(array_intersect($admins??[],$editors??[]))tj_fail(400,'validation_error');
    if (array_key_exists('photo', $b)) {
        $photo = $b['photo'];
        if (!is_string($photo) || strlen($photo) > 180000 || ($photo !== '' && !preg_match('~^data:image/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$~D', $photo))) {
            tj_fail(400, 'validation_error', ['fields' => ['photo' => ['invalid']]]);
        }
    }
    if (array_key_exists('color', $b)) {
        $color = tj_group_color($b['color']);
        if (!$color) tj_fail(400, 'validation_error', ['fields' => ['color' => ['invalid']]]);
        $db->prepare('UPDATE tj_group_members SET color = ? WHERE group_id = ? AND user_id = ?')->execute([$color, $g['id'], $me['id']]);
    }
    if (array_key_exists('name', $b) || array_key_exists('members', $b) || $admins!==null || $editors!==null) {
        if (!tj_group_is_owner($g, $me)) tj_fail(403, 'not_owner');
        if (array_key_exists('name', $b)) {
            $name = tj_str($b, 'name', 60);
            if ($name === '') tj_fail(400, 'validation_error', ['fields' => ['name' => ['required']]]);
            $db->prepare('UPDATE tj_groups SET name = ?, updated_at = ? WHERE id = ?')->execute([$name, tj_now(), $g['id']]);
        }
        if (array_key_exists('members', $b)) {
            // The whole list of other members: friends to add; anyone left
            // out (friend or link-joiner) is removed. The owner always stays.
            $ids = $b['members'];
            if (!is_array($ids)) tj_fail(400, 'validation_error', ['fields' => ['members' => ['invalid']]]);
            $keep = []; $add = [];
            $cur = $db->prepare('SELECT u.id, u.public_id FROM tj_group_members m JOIN tj_users u ON u.id = m.user_id WHERE m.group_id = ?');
            $cur->execute([$g['id']]);
            $current = [];
            foreach ($cur->fetchAll() as $r) $current[$r['public_id']] = (int)$r['id'];
            $newFriends = [];
            foreach (array_unique($ids) as $pid) {
                if (!is_string($pid)) tj_fail(400, 'validation_error', ['fields' => ['members' => ['invalid']]]);
                if (isset($current[$pid])) $keep[] = $current[$pid]; else $newFriends[] = $pid;
            }
            $add = tj_group_friend_ids($me, $newFriends);
            if (count($keep) + count($add) + 1 > TJ_GROUP_MEMBERS_MAX) tj_fail(400, 'too_many', ['max' => TJ_GROUP_MEMBERS_MAX]);
            tj_tx_begin($db);
            try {
                foreach ($current as $uid) {
                    if ($uid === (int)$me['id'] || in_array($uid, $keep, true)) continue;
                    tj_group_drop_member((int)$g['id'], $uid);
                }
                foreach ($add as $f) if (tj_group_count_for($f) < TJ_GROUPS_MAX) tj_group_add_member((int)$g['id'], $f, $g['my_color']);
                tj_tx_commit($db);
            } catch (Throwable $e) {
                tj_tx_rollback($db);
                throw $e;
            }
        }
        tj_group_set_roles((int)$g['id'],$admins,$editors);
    }
    if (isset($photo)) {
        $db->prepare('UPDATE tj_groups SET photo = ?, updated_at = ? WHERE id = ?')->execute([$photo, tj_now(), $g['id']]);
    }
    tj_json(tj_groups_payload($me));
}

/* A member leaves: their own ticks go with them; items they made stay. */
function tj_group_drop_member(int $groupId, int $userId): void {
    $db = tj_db();
    $db->prepare('DELETE FROM tj_group_marks WHERE user_id = ? AND item_id IN (SELECT id FROM tj_group_items WHERE group_id = ?)')->execute([$userId, $groupId]);
    $db->prepare('DELETE FROM tj_group_members WHERE group_id = ? AND user_id = ?')->execute([$groupId, $userId]);
    $db->prepare('UPDATE tj_group_task_workflows SET assignee_id = NULL WHERE assignee_id = ? AND item_id IN (SELECT id FROM tj_group_items WHERE group_id = ?)')->execute([$userId, $groupId]);
}

/* DELETE /groups/<id> — owner only; everything in it goes. */
function tj_group_delete(string $publicId): void {
    $me = tj_require_user();
    $g = tj_group_mine($me, $publicId);
    if (!tj_group_is_owner($g, $me)) tj_fail(403, 'not_owner');
    $db = tj_db();
    tj_tx_begin($db);
    try {
        $db->prepare('DELETE FROM tj_group_marks WHERE item_id IN (SELECT id FROM tj_group_items WHERE group_id = ?)')->execute([$g['id']]);
        $db->prepare('DELETE FROM tj_group_items WHERE group_id = ?')->execute([$g['id']]);
        $db->prepare('DELETE FROM tj_group_members WHERE group_id = ?')->execute([$g['id']]);
        $db->prepare('DELETE FROM tj_groups WHERE id = ?')->execute([$g['id']]);
        tj_tx_commit($db);
    } catch (Throwable $e) {
        tj_tx_rollback($db);
        throw $e;
    }
    tj_json(tj_groups_payload($me));
}

/* POST /groups/<id>/leave — not the owner (the owner deletes instead). */
function tj_group_leave(string $publicId): void {
    $me = tj_require_user();
    $g = tj_group_mine($me, $publicId);
    if (tj_group_is_owner($g, $me)) tj_fail(400, 'owner_cannot_leave');
    $db = tj_db();
    tj_tx_begin($db);
    tj_group_drop_member((int)$g['id'], (int)$me['id']);
    tj_tx_commit($db);
    tj_json(tj_groups_payload($me));
}

/* POST /groups/<id>/invite/reset — owner: a new link, the old one stops working. */
function tj_group_invite_reset(string $publicId): void {
    $me = tj_require_user();
    $g = tj_group_mine($me, $publicId);
    if (!tj_group_is_owner($g, $me)) tj_fail(403, 'not_owner');
    tj_throttle('group_invite_reset', (string)$me['id'], 20, 3600);
    tj_db()->prepare('UPDATE tj_groups SET invite_token = ?, updated_at = ? WHERE id = ?')->execute([tj_group_new_token(), tj_now(), $g['id']]);
    tj_json(tj_groups_payload($me));
}

/* POST /groups/join {token} — opened a group's link: in, straight away. */
function tj_group_join(): void {
    $me = tj_require_user();
    tj_throttle('group_join', (string)$me['id'], 30, 3600);
    $tok = strtoupper(trim((string)(tj_body()['token'] ?? '')));
    if (!preg_match('/^[0-9A-HJKMNP-TV-Z]{20}$/', $tok)) tj_fail(404, 'group_not_found');
    $q = tj_db()->prepare('SELECT g.*, m.color AS owner_color FROM tj_groups g JOIN tj_group_members m ON m.group_id = g.id AND m.user_id = g.owner_id WHERE g.invite_token = ?');
    $q->execute([$tok]);
    $g = $q->fetch();
    if (!$g) tj_fail(404, 'group_not_found');
    $c = tj_db()->prepare('SELECT COUNT(*) AS n FROM tj_group_members WHERE group_id = ?');
    $c->execute([$g['id']]);
    $already = tj_db()->prepare('SELECT 1 FROM tj_group_members WHERE group_id = ? AND user_id = ?');
    $already->execute([$g['id'], $me['id']]);
    if (!$already->fetch()) {
        if (tj_social_blocked((int)$g['owner_id'], (int)$me['id'])) tj_fail(404, 'group_not_found');
        if ((int)$c->fetch()['n'] >= TJ_GROUP_MEMBERS_MAX) tj_fail(400, 'group_full', ['max' => TJ_GROUP_MEMBERS_MAX]);
        if (tj_group_count_for((int)$me['id']) >= TJ_GROUPS_MAX) tj_fail(429, 'too_many_groups', ['max' => TJ_GROUPS_MAX]);
        tj_group_add_member((int)$g['id'], (int)$me['id'], (string)$g['owner_color']);
    }
    tj_json(tj_groups_payload($me) + ['joined' => $g['public_id'], 'name' => $g['name']]);
}

/* The item row in this group by the app's id, or null. */
function tj_group_item(array $g, string $itemId): ?array {
    $q = tj_db()->prepare('SELECT * FROM tj_group_items WHERE group_id = ? AND item_id = ?');
    $q->execute([$g['id'], $itemId]);
    return $q->fetch() ?: null;
}

function tj_group_item_id(string $itemId): string {
    if (!preg_match('/^[A-Za-z0-9-]{8,64}$/', $itemId)) tj_fail(404, 'not_found');
    return $itemId;
}

/* PUT /groups/<id>/items/<item id> {kind, data, done_mode} — any member
 * adds; the one who made it (or the owner) edits. */
function tj_group_item_put(string $publicId, string $itemId): void {
    $me = tj_require_user();
    $db = tj_db();
    tj_tx_begin($db);
    $g = tj_group_mine($me, $publicId, true);
    $itemId = tj_group_item_id($itemId);
    $b = tj_body();
    $kind = (string)($b['kind'] ?? '');
    if (!in_array($kind, TJ_GROUP_KINDS, true)) tj_fail(400, 'validation_error', ['fields' => ['kind' => ['invalid']]]);
    $data = $b['data'] ?? null;
    if (!is_array($data) || $data === array_values($data) && $data !== []) tj_fail(400, 'validation_error', ['fields' => ['data' => ['invalid']]]);
    $mode = ($b['done_mode'] ?? 'each') === 'shared' ? 'shared' : 'each';
    tj_validate_item_decoration($data);
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (strlen($json) > TJ_GROUP_ITEM_BYTES) tj_fail(413, 'too_large');
    $row = tj_group_item($g, $itemId);
    $workflow = $g['supergroup'] && $kind === 'task';
    if (array_key_exists('progress', $b) || (!$workflow && array_key_exists('assignee', $b))) tj_fail(400, 'validation_error');
    if ($row ? !tj_group_can_edit($g,$me,$row) : !tj_group_can_add($g,$me)) tj_fail(403,$row?'not_yours':'not_admin');
    $setAssignee = $workflow && (!$row || array_key_exists('assignee', $b));
    if ($setAssignee) {
        $pid = $b['assignee'] ?? null;
        if (!is_string($pid)) tj_fail(400, 'invalid_assignee');
        $lock = tj_driver() !== 'sqlite' ? ' FOR UPDATE' : '';
        $q = $db->prepare('SELECT m.user_id FROM tj_group_members m JOIN tj_users u ON u.id = m.user_id WHERE m.group_id = ? AND u.public_id = ?' . $lock);
        $q->execute([$g['id'], $pid]);
        $assignee = $q->fetchColumn();
        if (!$assignee) tj_fail(400, 'invalid_assignee');
    }
    if ($row) {
        if ($row['kind'] !== $kind) tj_fail(400, 'validation_error', ['fields' => ['kind' => ['invalid']]]);
        $db->prepare('UPDATE tj_group_items SET data = ?, done_mode = ?, updated_at = ? WHERE id = ?')->execute([$json, $mode, tj_now(), $row['id']]);
    } else {
        $other = $db->prepare('SELECT 1 FROM tj_group_items WHERE item_id = ?');
        $other->execute([$itemId]);
        if ($other->fetch()) tj_fail(409, 'id_taken');
        $n = $db->prepare('SELECT COUNT(*) AS n FROM tj_group_items WHERE group_id = ?');
        $n->execute([$g['id']]);
        if ((int)$n->fetch()['n'] >= TJ_GROUP_ITEMS_MAX) tj_fail(400, 'too_many', ['max' => TJ_GROUP_ITEMS_MAX]);
        $db->prepare('INSERT INTO tj_group_items (group_id, item_id, kind, data, done_mode, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([$g['id'], $itemId, $kind, $json, $mode, $me['id'], tj_now(), tj_now()]);
    }
    $changed = !$row || json_decode($row['data'], true) != $data || $row['done_mode'] !== $mode;
    if ($setAssignee) {
        if ($row) {
            $q = $db->prepare('UPDATE tj_group_task_workflows SET assignee_id = ? WHERE item_id = ? AND (assignee_id IS NULL OR assignee_id <> ?)');
            $q->execute([$assignee, $row['id'], $assignee]);
            $changed = $changed || $q->rowCount() > 0;
        }
        else $db->prepare('INSERT INTO tj_group_task_workflows (assignee_id, item_id) VALUES (?, ?)')->execute([$assignee, $db->lastInsertId()]);
    }
    if ($changed) tj_record_activity($db, (int)$me['id'], [$kind]);
    tj_tx_commit($db);
    tj_json(['ok' => true]);
}

/* DELETE /groups/<id>/items/<item id> — the one who made it, or the owner. */
function tj_group_item_delete(string $publicId, string $itemId): void {
    $me = tj_require_user();
    $db = tj_db();
    tj_tx_begin($db);
    $g = tj_group_mine($me, $publicId,true);
    $row = tj_group_item($g, tj_group_item_id($itemId));
    if ($row) {
        if(!tj_group_can_edit($g,$me,$row))tj_fail(403,'not_yours');
        $db->prepare('DELETE FROM tj_group_marks WHERE item_id = ?')->execute([$row['id']]);
        $db->prepare('DELETE FROM tj_group_items WHERE id = ?')->execute([$row['id']]);
        tj_record_activity($db, (int)$me['id'], [$row['kind']]);
    }
    tj_tx_commit($db);
    tj_json(['ok' => true]);
}

/* PUT /groups/<id>/items/<item id>/marks {key, status} — my tick for one
 * day (or one subtask): status done | not_done, or null to clear it. */
function tj_group_item_mark(string $publicId, string $itemId): void {
    $me = tj_require_user();
    $db = tj_db();
    tj_tx_begin($db);
    $g = tj_group_mine($me, $publicId, true);
    $row = tj_group_item($g, tj_group_item_id($itemId));
    if (!$row) tj_fail(404, 'not_found');
    $b = tj_body();
    if ($g['supergroup'] && $row['kind'] === 'task') tj_fail(400, 'use_task_progress');
    $key = (string)($b['key'] ?? '');
    if (!preg_match('/^(\d{4}-\d{2}-\d{2}|once)(:[A-Za-z0-9-]{8,64})?$/', $key)) tj_fail(400, 'validation_error', ['fields' => ['key' => ['invalid']]]);
    $status = $b['status'] ?? null;
    if ($status !== null && !in_array($status, ['done', 'not_done'], true)) tj_fail(400, 'validation_error', ['fields' => ['status' => ['invalid']]]);
    $where = 'item_id = ? AND mark_key = ?';
    $args = [$row['id'], $key];
    if ($row['done_mode'] !== 'shared') { $where .= ' AND user_id = ?'; $args[] = $me['id']; }
    $previous = $db->prepare("SELECT status FROM tj_group_marks WHERE $where");
    $previous->execute($args);
    $old = $previous->fetchColumn();
    // One tick for everybody: whoever changes it changes it for all.
    $db->prepare("DELETE FROM tj_group_marks WHERE $where")->execute($args);
    if ($status !== null) {
        $db->prepare('INSERT INTO tj_group_marks (item_id, user_id, mark_key, status, updated_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([$row['id'], $me['id'], $key, $status, tj_now()]);
    }
    if (($old === false ? null : $old) !== $status) tj_record_activity($db, (int)$me['id'], [$row['kind']]);
    tj_tx_commit($db);
    tj_json(['ok' => true]);
}

function tj_group_item_progress(string $publicId, string $itemId): void {
    $me = tj_require_user();
    $db = tj_db();
    tj_tx_begin($db);
    $g = tj_group_mine($me, $publicId, true);
    $row = tj_group_item($g, tj_group_item_id($itemId));
    if (!$row || !$g['supergroup'] || $row['kind'] !== 'task') tj_fail(404, 'not_found');
    $q = $db->prepare('SELECT assignee_id, progress FROM tj_group_task_workflows WHERE item_id = ?');
    $q->execute([$row['id']]);
    $workflow = $q->fetch();
    if (!$workflow || (int)$workflow['assignee_id'] !== (int)$me['id']) tj_fail(403, 'not_assignee');
    $progress = tj_body()['progress'] ?? null;
    if (!in_array($progress, ['not_started', 'in_progress', 'done'], true)) tj_fail(400, 'validation_error');
    $db->prepare('UPDATE tj_group_task_workflows SET progress = ? WHERE item_id = ?')->execute([$progress, $row['id']]);
    if ($workflow['progress'] !== $progress) tj_record_activity($db, (int)$me['id'], ['task']);
    tj_tx_commit($db);
    tj_json(['ok' => true]);
}
