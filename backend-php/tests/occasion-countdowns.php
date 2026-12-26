<?php
declare(strict_types=1);
function tj_fail(int $status, string $error, array $extra = []): never {
    throw new RuntimeException("$status:$error");
}
require __DIR__ . '/../lib/sync.php';

$key = 'jalali:1:1:%D9%86%D9%88%D8%B1%D9%88%D8%B2';
function validate_countdowns($value): void {
    $doc = (object)['settings'=>(object)['prefs'=>(object)['occasionCountdowns'=>$value]]];
    // The sync document is encoded/decoded as objects to preserve {}.
    tj_validate_occasion_countdowns(json_decode(json_encode($doc, JSON_UNESCAPED_UNICODE)));
}
foreach ([new stdClass(), (object)[$key=>'نوروز'], (object)[$key=>str_repeat('x', 300)]] as $valid) {
    validate_countdowns($valid);
}
tj_validate_occasion_countdowns((object)['settings'=>(object)['prefs'=>(object)[]]]);
$tooMany = new stdClass();
for ($n = 0; $n < 1001; $n++) $tooMany->{'jalali:1:1:title' . $n} = 'Title';
foreach ([null, [], true, (object)['bad|key'=>'Title'], (object)['jalali:13:1:x'=>'Title'],
          (object)[$key=>''], (object)[$key=>'  '], (object)[$key=>null], (object)[$key=>true],
          (object)[$key=>str_repeat('x', 301)], $tooMany] as $invalid) {
    try { validate_countdowns($invalid); }
    catch (RuntimeException $e) {
        if ($e->getMessage() === '400:validation_error') continue;
        throw $e;
    }
    throw new RuntimeException('Invalid occasion countdown accepted');
}
foreach ([1, 5, 7] as $limit) {
    tj_validate_occasion_countdowns((object)['settings'=>(object)['prefs'=>(object)['occasionCountdownLimit'=>$limit]]]);
}
foreach ([null, true, false, '5', 1.5, 0, -1, 8, [], new stdClass()] as $limit) {
    try { tj_validate_occasion_countdowns((object)['settings'=>(object)['prefs'=>(object)['occasionCountdownLimit'=>$limit]]]); }
    catch (RuntimeException $e) {
        if ($e->getMessage() === '400:validation_error') continue;
        throw $e;
    }
    throw new RuntimeException('Invalid occasion countdown limit accepted');
}
echo "Occasion countdowns: PASS\n";
