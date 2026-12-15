<?php
declare(strict_types=1);

/* Shared by personal sync and group JSON writes. Omitted legacy fields remain valid. */
function tj_validate_item_decoration(array $row): void {
    if (array_key_exists('sticker',$row) && !in_array($row['sticker'],['','cake','book','star','heart','gift','work','music','leaf'],true)) tj_fail(400,'invalid_sticker');
    if (array_key_exists('priority',$row) && (!is_int($row['priority']) || $row['priority']<1 || $row['priority']>4)) tj_fail(400,'invalid_priority');
}
function tj_validate_item_decorations(array $data): void {
    foreach (['tasks','habits','events'] as $kind) foreach (($data[$kind]??[]) as $row) {
        if (!is_array($row)) continue;
        tj_validate_item_decoration($row);
        foreach (($row['subtasks']??[]) as $child) if (is_array($child)) tj_validate_item_decoration($child);
    }
}
