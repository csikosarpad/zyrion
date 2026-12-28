<?php

declare(strict_types=1);

require __DIR__ . '/../api/lib/account-progress.php';

$initial = default_account_equipment();
if ($initial['primaryWeapon'] !== 'kinetic' || $initial['ownedWeapons'] !== ['kinetic']) {
    throw new RuntimeException('Invalid default account weapon.');
}
validate_account_equipment($initial);
$legacy = $initial;
$legacy['primaryWeapon'] = 'plasma';
$legacy['ownedWeapons'] = ['plasma'];
$legacy['weaponTiers']['plasma'] = 4;
validate_account_equipment($legacy);
$migrated = grant_account_campaign_weapons($legacy, 1);
if ($migrated['primaryWeapon'] !== 'plasma' || $migrated['ownedWeapons'] !== ['plasma', 'kinetic']
    || $migrated['weaponTiers']['plasma'] !== 4) {
    throw new RuntimeException('Legacy account equipment was not preserved.');
}
$second = grant_account_campaign_weapons($initial, 2);
if ($second['ownedWeapons'] !== ['kinetic', 'plasma'] || $second['primaryWeapon'] !== 'kinetic') {
    throw new RuntimeException('Level two did not grant plasma without changing equipment.');
}
$third = grant_account_campaign_weapons($second, 3);
if ($third['ownedWeapons'] !== ['kinetic', 'plasma', 'laser']
    || grant_account_campaign_weapons($third, 3) !== $third) {
    throw new RuntimeException('Level three did not grant laser exactly once.');
}
$invalid = $initial;
$invalid['primaryWeapon'] = 'laser';
$invalid['ownedWeapons'] = ['laser'];
try {
    validate_account_equipment($invalid);
    throw new RuntimeException('Invalid account equipment was accepted.');
} catch (RuntimeException $error) {
    if ($error->getMessage() !== 'Invalid stored equipment.') throw $error;
}

echo "PASS: account weapon defaults, migration and unlocks\n";
