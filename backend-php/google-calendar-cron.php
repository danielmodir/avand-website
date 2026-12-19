<?php
/* Run every 15 minutes using the host's CLI PHP. Never a public web job. */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__.'/lib/bootstrap.php';
require __DIR__.'/lib/auth.php';
require __DIR__.'/lib/google_oauth.php';
require __DIR__.'/lib/google-calendar.php';
if (!tj_gcal_enabled()) exit;
$rows=tj_db()->query("SELECT c.user_id FROM tj_google_calendar c JOIN tj_users u ON u.id=c.user_id WHERE c.token_enc<>'' AND u.status='active'")->fetchAll();
foreach($rows as $r) tj_gcal_run((int)$r['user_id']);
