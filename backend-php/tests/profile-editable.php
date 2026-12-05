<?php
declare(strict_types=1);
// Exercise the real owner handler without a server or PDO driver.
class ProfileResult extends RuntimeException { public array $row; public function __construct(array $row) { $this->row = $row; } }
function tj_json(array $row): never { throw new ProfileResult($row); }
function tj_fail(int $status, string $code, array $extra = []): never { throw new RuntimeException("$status:$code"); }
$user = ['id'=>17,'public_id'=>'abcdef12','display_id'=>'12345678','email'=>'owner@example.com',
    'email_verified_at'=>'2020-01-01','first_name'=>'Old','last_name'=>'Name','username'=>'owner',
    'gender'=>'male','birth_date'=>'1995-05-20'];
$body = []; $writes = [];
function tj_require_user(): array { return $GLOBALS['user']; }
function tj_body(): array { return $GLOBALS['body']; }
function tj_str(array $body, string $key, int $max = 255): string { return is_string($body[$key] ?? null) ? substr(trim($body[$key]),0,$max) : ''; }
function tj_now(): string { return '2026-12-05 00:00:00'; }
function tj_db() {
    return new class {
        function prepare(string $sql) {
            return new class($sql) {
                function __construct(private string $sql) {}
                function execute(array $args): void { if (str_starts_with($this->sql,'UPDATE')) $GLOBALS['writes'][] = [$this->sql,$args]; }
                function fetch(): bool { return false; }
            };
        }
    };
}
require __DIR__ . '/../lib/auth.php';
$body = ['birth_date'=>'2001-01-01','first_name'=>'Updated','gender'=>'male','email'=>'unverified@example.com','id'=>99];
try { tj_update_me(); }
catch (ProfileResult $result) {
    if ($result->row['birth_date'] !== '2001-01-01' || $result->row['first_name'] !== 'Updated' ||
        $result->row['email'] !== 'owner@example.com' || !$result->row['email_verified']) throw new RuntimeException('Profile fields or email identity incorrect');
}
if (count($writes) !== 1 || !str_contains($writes[0][0],'WHERE id = ?') || end($writes[0][1]) !== 17) throw new RuntimeException('Owner restriction missing');
foreach ([['gender'=>'female'],['birth_date'=>'invalid'],['birth_date'=>'2999-01-01'],['birth_date'=>'1800-01-01']] as $invalid) {
    $body = $invalid; $writes = [];
    try { tj_update_me(); }
    catch (ProfileResult $result) { throw new RuntimeException('Invalid profile update accepted'); }
    catch (RuntimeException $error) {
        if (!in_array($error->getMessage(),['409:locked','400:validation_error'],true)) throw $error;
        if ($writes) throw new RuntimeException('Invalid profile mutated account');
        continue;
    }
    throw new RuntimeException('Invalid profile update accepted');
}
echo "Editable profile: PASS\n";
