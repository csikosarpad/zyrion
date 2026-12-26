<?php

declare(strict_types=1);

require_once __DIR__ . '/account-runs.php';

function account_shop_rules(): array
{
    $body = file_get_contents(__DIR__ . '/../../src/shared/shopRules.json');
    if ($body === false) throw new RuntimeException('Shop rules are unavailable.');
    return json_decode($body, true, 16, JSON_THROW_ON_ERROR);
}

function default_account_equipment(): array
{
    return [
        'armor' => 0, 'generator' => 0, 'skins' => ['cyan'], 'skin' => 'cyan',
        'primaryWeapon' => 'kinetic', 'secondaryWeapon' => null, 'ownedWeapons' => ['kinetic'],
        'weaponTiers' => ['plasma' => 0, 'kinetic' => 0, 'laser' => 0, 'energyWave' => 0, 'bomb' => 0],
    ];
}

function account_equipment(PDO $db, string $accountId): array
{
    $select = $db->prepare('SELECT equipment_json FROM zyrion_account_equipment WHERE account_id = ?');
    $select->execute([$accountId]);
    $body = $select->fetchColumn();
    if ($body === false) {
        $equipment = default_account_equipment();
        $insert = $db->prepare('INSERT INTO zyrion_account_equipment (account_id, equipment_json) VALUES (?, ?)');
        $insert->execute([$accountId, json_encode($equipment, JSON_THROW_ON_ERROR)]);
        return $equipment;
    }
    $equipment = json_decode($body, true, 16, JSON_THROW_ON_ERROR);
    return validate_account_equipment($equipment);
}

function validate_account_equipment(mixed $equipment): array
{
    if (!is_array($equipment) || array_keys($equipment) !== array_keys(default_account_equipment())) {
        throw new RuntimeException('Invalid stored equipment.');
    }
    $rules = account_shop_rules();
    foreach (['armor', 'generator'] as $key) {
        if (!is_int($equipment[$key]) || $equipment[$key] < 0 || $equipment[$key] > $rules['upgrades']['defenseLimit']) {
            throw new RuntimeException('Invalid stored equipment.');
        }
    }
    $weapons = array_keys($rules['prices']);
    $owned = $equipment['ownedWeapons'];
    $skins = $equipment['skins'];
    if (!is_array($owned) || !array_is_list($owned) || count(array_unique($owned, SORT_REGULAR)) !== count($owned)
        || (!in_array('kinetic', $owned, true) && !in_array('plasma', $owned, true)) || array_diff($owned, $weapons) !== []
        || !in_array($equipment['primaryWeapon'], ['plasma', 'kinetic', 'laser'], true)
        || !in_array($equipment['primaryWeapon'], $owned, true)
        || ($equipment['secondaryWeapon'] !== null && (!in_array($equipment['secondaryWeapon'], ['energyWave', 'bomb'], true)
            || !in_array($equipment['secondaryWeapon'], $owned, true)))
        || !is_array($skins) || !array_is_list($skins) || $skins === []
        || array_diff($skins, ['cyan', 'violet', 'gold']) !== [] || !in_array($equipment['skin'], $skins, true)
        || !is_array($equipment['weaponTiers']) || array_keys($equipment['weaponTiers']) !== $weapons) {
        throw new RuntimeException('Invalid stored equipment.');
    }
    foreach ($equipment['weaponTiers'] as $kind => $tier) {
        if (!is_int($tier) || $tier < 0 || $tier > max($rules['upgrades']['weaponLimitByDifficulty'])
            || (!in_array($kind, $owned, true) && $tier !== 0)) throw new RuntimeException('Invalid stored equipment.');
    }
    return $equipment;
}

function grant_account_campaign_weapons(array $equipment, int $unlockedLevel): array
{
    $rules = account_shop_rules();
    foreach (['kinetic', 'plasma', 'laser'] as $kind) {
        if ($unlockedLevel >= $rules['weaponUnlockLevels'][$kind]
            && !in_array($kind, $equipment['ownedWeapons'], true)) $equipment['ownedWeapons'][] = $kind;
    }
    return $equipment;
}

function read_account_progress(PDO $db, string $accountId): array
{
    lock_account_progress($db, $accountId);
    initialize_account_progress($db, $accountId);
    $select = $db->prepare('SELECT credits, xp, revision FROM zyrion_account_economy WHERE account_id = ?');
    $select->execute([$accountId]);
    $economy = $select->fetch(PDO::FETCH_ASSOC);
    if ($economy === false || (int)$economy['credits'] > ACCOUNT_MAX_SAFE_INTEGER || (int)$economy['xp'] > ACCOUNT_MAX_SAFE_INTEGER) {
        throw new RuntimeException('Invalid stored economy.');
    }
    $select = $db->prepare('SELECT difficulty, unlocked, unlocked_level FROM zyrion_account_difficulties WHERE account_id = ?');
    $select->execute([$accountId]);
    $campaign = ['version' => 1, 'unlockedDifficulties' => [], 'difficulties' => []];
    $byName = [];
    foreach ($select->fetchAll() as $row) $byName[$row['difficulty']] = $row;
    foreach (ACCOUNT_DIFFICULTIES as $name) {
        $row = $byName[$name];
        if ((bool)$row['unlocked']) $campaign['unlockedDifficulties'][] = $name;
        $campaign['difficulties'][$name] = [
            'rewardClaims' => new stdClass(), 'unlockedLevel' => (int)$row['unlocked_level'], 'completedLevels' => [],
        ];
    }
    $select = $db->prepare('SELECT difficulty, level_id, completed, claims_json FROM zyrion_account_levels WHERE account_id = ? ORDER BY level_id');
    $select->execute([$accountId]);
    foreach ($select->fetchAll() as $row) {
        $difficulty = &$campaign['difficulties'][$row['difficulty']];
        if ((bool)$row['completed']) $difficulty['completedLevels'][] = (int)$row['level_id'];
        else {
            $claims = json_decode($row['claims_json'], true, 512, JSON_THROW_ON_ERROR);
            if (!is_array($claims) || !array_is_list($claims)) throw new RuntimeException('Invalid stored reward claims.');
            $claimMap = new stdClass();
            foreach ($claims as $id) {
                if (!is_string($id)) throw new RuntimeException('Invalid stored reward claim.');
                $claimMap->{$id} = 1;
            }
            $difficulty['rewardClaims']->{(string)$row['level_id']} = $claimMap;
        }
        unset($difficulty);
    }
    $equipment = grant_account_campaign_weapons(
        account_equipment($db, $accountId), $campaign['difficulties']['easy']['unlockedLevel']
    );
    $select = $db->prepare('SELECT result_json FROM zyrion_account_runs WHERE account_id = ? ORDER BY sequence');
    $select->execute([$accountId]);
    $history = [];
    foreach ($select->fetchAll(PDO::FETCH_COLUMN) as $json) {
        $run = json_decode($json, true, 32, JSON_THROW_ON_ERROR);
        $history[] = [
            'id' => $run['id'], 'difficulty' => $run['difficulty'], 'contentHash' => $run['campaignHash'],
            'won' => $run['won'], 'level' => $run['level'], 'score' => $run['score'],
            'defeats' => ['defeated' => $run['defeated'], 'total' => $run['total']],
            'credits' => $run['credits'], 'xp' => $run['xp'], 'official' => $run['official'],
        ];
    }
    return [
        'status' => 'ok', 'revision' => bin2hex($economy['revision']),
        'progress' => array_merge($equipment, [
            'credits' => (int)$economy['credits'], 'xp' => (int)$economy['xp'], 'campaignProgress' => $campaign,
        ]),
        'history' => $history,
    ];
}

function change_account_equipment(PDO $db, string $accountId, string $revision, array $command): array
{
    $snapshot = read_account_progress($db, $accountId);
    if (!hash_equals($snapshot['revision'], $revision)) return ['status' => 'conflict'];
    $progress = $snapshot['progress'];
    $rules = account_shop_rules();
    $kind = $command['kind'] ?? null;
    $value = $command['value'] ?? null;
    if (count($command) !== 2 || !array_key_exists('value', $command) || !is_string($kind)) {
        throw new InvalidArgumentException('Invalid equipment command.');
    }
    $price = 0;
    if ($kind === 'equip') {
        if ($value === null) $progress['secondaryWeapon'] = null;
        elseif (is_string($value) && in_array($value, $progress['ownedWeapons'], true)) {
            $progress[in_array($value, ['plasma', 'kinetic', 'laser'], true) ? 'primaryWeapon' : 'secondaryWeapon'] = $value;
        } else throw new DomainException('weaponNotOwned');
    } elseif ($kind === 'weapon') {
        if (!is_string($value) || !array_key_exists($value, $rules['prices'])) throw new InvalidArgumentException('Invalid weapon.');
        if (in_array($value, $progress['ownedWeapons'], true)) throw new DomainException('weaponOwned');
        if ($progress['campaignProgress']['difficulties']['easy']['unlockedLevel'] < $rules['weaponUnlockLevels'][$value]) {
            throw new DomainException('weaponLevelLocked');
        }
        $price = $rules['prices'][$value];
        $progress['ownedWeapons'][] = $value;
        $progress[in_array($value, ['plasma', 'kinetic', 'laser'], true) ? 'primaryWeapon' : 'secondaryWeapon'] = $value;
    } elseif ($kind === 'upgrade') {
        if (!in_array($value, ['weapon', 'secondaryWeapon', 'armor', 'generator'], true)) throw new InvalidArgumentException('Invalid upgrade.');
        $weapon = $value === 'weapon' ? $progress['primaryWeapon'] : ($value === 'secondaryWeapon' ? $progress['secondaryWeapon'] : null);
        if ($value === 'secondaryWeapon' && $weapon === null) throw new DomainException('weaponNotOwned');
        $tier = $weapon === null ? $progress[$value] : $progress['weaponTiers'][$weapon];
        $limit = $weapon === null ? $rules['upgrades']['defenseLimit'] : max($rules['upgrades']['weaponLimitByDifficulty']);
        if ($tier >= $limit) throw new DomainException('maxUpgrade');
        if ($weapon !== null) {
            $unlocked = array_map(static fn ($name) => $rules['upgrades']['weaponLimitByDifficulty'][$name], $progress['campaignProgress']['unlockedDifficulties']);
            if ($tier >= max($unlocked)) throw new DomainException('weaponUpgradeLocked');
            $progress['weaponTiers'][$weapon]++;
        } else $progress[$value]++;
        $price = $rules['upgrades']['basePrice'] * ($tier + 1);
    } elseif ($kind === 'skin') {
        if (!in_array($value, ['cyan', 'violet', 'gold'], true)) throw new InvalidArgumentException('Invalid skin.');
        if (!in_array($value, $progress['skins'], true)) {
            $price = $rules['skinPrice'];
            $progress['skins'][] = $value;
        }
        $progress['skin'] = $value;
    } else throw new InvalidArgumentException('Invalid equipment command.');
    if ($progress['credits'] < $price) throw new DomainException($kind === 'skin' ? 'skinCreditsError' : 'insufficientCredits');
    $equipment = array_intersect_key($progress, default_account_equipment());
    // Keep the stored shape stable for validation regardless of response order.
    $equipment = array_replace(default_account_equipment(), $equipment);
    $update = $db->prepare('UPDATE zyrion_account_equipment SET equipment_json = ? WHERE account_id = ?');
    $update->execute([json_encode($equipment, JSON_THROW_ON_ERROR), $accountId]);
    $update = $db->prepare('UPDATE zyrion_account_economy SET credits = credits - ?, revision = ? WHERE account_id = ?');
    $update->execute([$price, random_bytes(16), $accountId]);
    return read_account_progress($db, $accountId);
}
