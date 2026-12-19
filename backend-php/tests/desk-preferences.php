<?php
declare(strict_types=1);
function tj_fail(int $status, string $code, array $extra = []): never { throw new RuntimeException("$status:$code"); }
require __DIR__ . '/../lib/sync.php';
foreach (['planningShowCompleted','planningSortByTitle','habitsShowCompleted','habitsShowReport',
    'financeShowCombinedSavings','financeSortAccountsByName','financeShowDebtCapsule','financeShowReceivableCapsule',
    'financeShowInstallmentCapsule','financeShowNetCapsule','groupsSortByName','groupsShowMemberCount'] as $key) {
    foreach ([true,false] as $value) tj_validate_desk_preferences((object)['settings'=>(object)['prefs'=>(object)[$key=>$value]]]);
    foreach ([null,0,1,'true',[],new stdClass()] as $value) {
        try { tj_validate_desk_preferences((object)['settings'=>(object)['prefs'=>(object)[$key=>$value]]]); }
        catch (RuntimeException $error) { if ($error->getMessage() === '400:validation_error') continue; throw $error; }
        throw new RuntimeException('Invalid display preference accepted');
    }
}
echo "Desk preferences: PASS\n";
