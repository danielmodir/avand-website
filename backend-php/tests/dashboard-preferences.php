<?php
declare(strict_types=1);
function tj_fail(int $status, string $error, array $extra = []): void { throw new RuntimeException("$status:$error"); }
require __DIR__ . '/../lib/dashboard-preferences.php';
function dashboard_fixture(): array {
    return ['schemaVersion'=>1,'onboardingCompleted'=>true,'widgets'=>[['id'=>'tasks','type'=>'W05','settings'=>(object)['details'=>true]]],
        'layouts'=>['shared'=>[['id'=>'tasks','x'=>0,'y'=>0,'w'=>2,'h'=>1]],'mobile'=>[],'tablet'=>[],'desktop'=>[]],'updatedAt'=>'2026-12-10T10:00:00.000Z'];
}
function validate_dashboard($value): void {
    tj_validate_main_dashboard(json_decode(json_encode(['settings'=>['prefs'=>['mainDashboard'=>$value,'mainDashboardDeskEnabled'=>true]]])));
}
validate_dashboard(dashboard_fixture());
$invalid = [null, [], true, [], array_merge(dashboard_fixture(), ['schemaVersion'=>true]), array_merge(dashboard_fixture(), ['updatedAt'=>'2026-02-31T12:00:00Z'])];
foreach (['duplicate','source','private','range','row','device','size','huge','unknown'] as $case) {
    $d = dashboard_fixture();
    if ($case === 'duplicate') $d['widgets'][] = $d['widgets'][0];
    if ($case === 'source') $d['widgets'][0]['settings'] = (object)['balance'=>10];
    if ($case === 'private') $d['period'] = ['lastStart'=>'2026-12-01'];
    if ($case === 'range') $d['widgets'][0]['settings'] = (object)['range'=>'all'];
    if ($case === 'row') $d['layouts']['shared'][0]['x'] = true;
    if ($case === 'device') $d['layouts']['mobile'] = [['id'=>'tasks','x'=>3,'y'=>0,'w'=>2,'h'=>1]];
    if ($case === 'size') $d['layouts']['shared'][0]['w'] = 3;
    if ($case === 'huge') $d['layouts']['shared'][0]['y'] = 1001;
    if ($case === 'unknown') $d['layouts']['shared'][0]['id'] = 'unknown';
    $invalid[] = $d;
}
foreach ($invalid as $value) {
    try { validate_dashboard($value); }
    catch (RuntimeException $error) { if ($error->getMessage() === '400:validation_error') continue; throw $error; }
    throw new RuntimeException('Invalid dashboard accepted');
}
foreach (range(1,13) as $n) foreach ([[1,1],[2,1],[2,2],[2,3],[2,4],[3,2],[3,3],[3,4],[4,1],[4,2],[4,3],[4,4]] as $size) {
    $d = dashboard_fixture(); $kind = sprintf('W%02d',$n); $d['widgets'][0]['type'] = $kind;
    $d['layouts']['shared'][0]['w'] = $size[0]; $d['layouts']['shared'][0]['h'] = $size[1];
    $expected = ($size[0] !== 1 || in_array($kind,['W01','W02','W03','W04','W05','W06','W07','W08','W09','W11','W12','W13'],true)) && ($size[1] !== 2 || $kind !== 'W09') && ($kind !== 'W13' || $size !== [2,1]);
    if ($size === [4,1]) $expected = in_array($kind,['W01','W02','W03','W04','W05','W07','W09','W10'],true);
    if ($size[0] === 3 || $size[1] > 2) $expected = in_array($kind,['W05','W07'],true) || ($kind === 'W08' && $size === [3,2]);
    if ($size === [4,2]) $expected = in_array($kind,['W05','W07','W08','W12','W13'],true);
    if ($size === [4,4]) $expected = in_array($kind,['W04','W05','W07'],true);
    $accepted = true;
    try { validate_dashboard($d); } catch (RuntimeException $error) { $accepted = false; }
    if ($accepted !== $expected) throw new RuntimeException('Registry size mismatch');
}
foreach ([(object)[],(object)['jalali:1:1:Nowruz'=>'Nowruz'],(object)['jalali:1:1:Nowruz'=>(object)['title'=>'Nowruz','starredAt'=>'2026-12-10T10:00:00Z']]] as $stars) {
    tj_validate_occasion_stars((object)['settings'=>(object)['prefs'=>(object)['occasionStars'=>$stars]]]);
}
echo "Dashboard preferences: PASS\n";
