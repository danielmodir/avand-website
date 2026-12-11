<?php
declare(strict_types=1);
function tj_fail(int $status, string $error): never { throw new RuntimeException("$status:$error"); }
require __DIR__ . '/../lib/sync.php';
$task = ['id'=>'parent', 'subtasks'=>array_map(fn($n)=>['id'=>"child-$n", 'title'=>"Step $n"], range(1,10))];
$before = json_encode($task);
tj_validate_task_subtasks(['tasks'=>[$task]]);
if (json_encode($task) !== $before) throw new RuntimeException('Subtasks changed during validation');
$task['subtasks'][] = ['id'=>'eleven', 'title'=>'Too many'];
try {
    tj_validate_task_subtasks(['tasks'=>[$task]]);
} catch (RuntimeException $e) {
    if ($e->getMessage() !== '400:task.subtask_limit') throw $e;
    echo "Subtask cap: PASS\n";
    exit(0);
}
throw new RuntimeException('Eleventh child accepted');
