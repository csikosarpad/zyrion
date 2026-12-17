<?php

declare(strict_types=1);

require_once __DIR__ . '/run-reconciliation.php';

const ACCOUNT_DIFFICULTIES = ['easy', 'normal', 'hard', 'nightmare'];
const ACCOUNT_MAX_SAFE_INTEGER = 9007199254740991;

/**
 * All account progression changes must lock the account before touching its
 * economy, difficulty, level or run rows.
 */
function lock_account_progress(PDO $db, string $accountId): void
{
    if (!$db->inTransaction()) {
        throw new LogicException('Account progression requires a transaction.');
    }
    $select = $db->prepare('SELECT id FROM zyrion_accounts WHERE id = ? FOR UPDATE');
    $select->execute([$accountId]);
    if ($select->fetchColumn() === false) {
        throw new InvalidArgumentException('Account does not exist.');
    }
}

function initialize_account_progress(PDO $db, string $accountId): void
{
    if (!$db->inTransaction()) {
        throw new LogicException('Account progression requires a transaction.');
    }
    $select = $db->prepare('SELECT account_id FROM zyrion_account_economy WHERE account_id = ?');
    $select->execute([$accountId]);
    $initialized = $select->fetchColumn() !== false;
    $select = $db->prepare('SELECT difficulty, unlocked, unlocked_level FROM zyrion_account_difficulties WHERE account_id = ?');
    $select->execute([$accountId]);
    $difficulties = $select->fetchAll(PDO::FETCH_ASSOC);
    if ($initialized) {
        $byName = [];
        foreach ($difficulties as $difficulty) {
            $byName[$difficulty['difficulty']] = $difficulty;
        }
        $locked = false;
        foreach (ACCOUNT_DIFFICULTIES as $name) {
            if (!isset($byName[$name])
                || !in_array((int)$byName[$name]['unlocked'], [0, 1], true)
                || (int)$byName[$name]['unlocked_level'] < 1
                || (int)$byName[$name]['unlocked_level'] > ACCOUNT_MAX_SAFE_INTEGER) {
                throw new RuntimeException('Invalid stored account progression.');
            }
            if (!(bool)$byName[$name]['unlocked']) $locked = true;
            elseif ($locked) throw new RuntimeException('Invalid stored account progression.');
        }
        if (count($byName) !== count(ACCOUNT_DIFFICULTIES) || !(bool)$byName['easy']['unlocked']) {
            throw new RuntimeException('Invalid stored account progression.');
        }
        return;
    }
    $select = $db->prepare('SELECT COUNT(*) FROM zyrion_account_runs WHERE account_id = ?');
    $select->execute([$accountId]);
    if ($difficulties !== [] || (int)$select->fetchColumn() !== 0) {
        throw new RuntimeException('Invalid stored account progression.');
    }
    $insert = $db->prepare('INSERT INTO zyrion_account_economy (account_id, revision) VALUES (?, ?)');
    $insert->execute([$accountId, random_bytes(16)]);
    $insert = $db->prepare(
        'INSERT INTO zyrion_account_difficulties (account_id, difficulty, unlocked) VALUES (?, ?, ?)'
    );
    foreach (ACCOUNT_DIFFICULTIES as $difficulty) {
        $insert->execute([$accountId, $difficulty, $difficulty === 'easy' ? 1 : 0]);
    }
}

/**
 * The owner must be determined by the authenticated session, never by input.
 * The caller commits both this result and any associated account operation.
 */
function submit_account_run(PDO $db, string $accountId, array $run): array
{
    $keys = array_keys($run);
    sort($keys);
    if ($keys !== ['campaignHash', 'defeatedTargets', 'difficulty', 'id', 'level', 'rulesHash', 'score', 'won']
        || !is_string($run['id']) || !preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/', $run['id'])
        || !is_string($run['campaignHash']) || !preg_match('/\Asha256:[0-9a-f]{64}\z/', $run['campaignHash'])
        || !is_string($run['rulesHash']) || !preg_match('/\Asha256:[0-9a-f]{64}\z/', $run['rulesHash'])
        || !is_string($run['difficulty']) || !in_array($run['difficulty'], ACCOUNT_DIFFICULTIES, true)
        || !is_int($run['level']) || $run['level'] < 1 || $run['level'] > ACCOUNT_MAX_SAFE_INTEGER
        || !is_int($run['score']) || $run['score'] < 0 || $run['score'] > ACCOUNT_MAX_SAFE_INTEGER
        || !is_bool($run['won']) || !is_array($run['defeatedTargets']) || !array_is_list($run['defeatedTargets'])
        || ($run['won'] && !in_array('boss', $run['defeatedTargets'], true))) {
        throw new InvalidArgumentException('Invalid account run.');
    }

    $normalized = [
        'id' => $run['id'], 'campaignHash' => $run['campaignHash'], 'rulesHash' => $run['rulesHash'],
        'difficulty' => $run['difficulty'], 'level' => $run['level'], 'score' => $run['score'],
        'won' => $run['won'], 'defeatedTargets' => $run['defeatedTargets'],
    ];
    $requestHash = hash('sha256', json_encode($normalized, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES), true);

    lock_account_progress($db, $accountId);
    $select = $db->prepare('SELECT request_hash, result_json FROM zyrion_account_runs WHERE account_id = ? AND run_id = ?');
    $select->execute([$accountId, $run['id']]);
    $existing = $select->fetch(PDO::FETCH_ASSOC);
    if ($existing !== false) {
        if (!hash_equals($existing['request_hash'], $requestHash)) {
            throw new DomainException('Run ID already belongs to a different result.');
        }
        return json_decode($existing['result_json'], true, 512, JSON_THROW_ON_ERROR);
    }

    $levelsJson = archived_campaign_levels($db, $run['campaignHash']);
    $rulesJson = archived_reward_rules($db, $run['rulesHash']);
    if ($levelsJson === null || $rulesJson === null) return ['status' => 'unknown_version'];
    $levels = json_decode($levelsJson, true, 512, JSON_THROW_ON_ERROR);
    $levelIds = array_column($levels, 'id');
    $levelIndex = array_search($run['level'], $levelIds, true);
    if ($levelIndex === false) throw new InvalidArgumentException('Level is absent from the archived campaign.');

    initialize_account_progress($db, $accountId);
    $select = $db->prepare(
        'SELECT unlocked, unlocked_level FROM zyrion_account_difficulties WHERE account_id = ? AND difficulty = ?'
    );
    $select->execute([$accountId, $run['difficulty']]);
    $difficulty = $select->fetch(PDO::FETCH_ASSOC);
    if ($difficulty === false || !(bool)$difficulty['unlocked'] || $run['level'] > (int)$difficulty['unlocked_level']) {
        throw new DomainException('Level is not unlocked.');
    }

    $select = $db->prepare(
        'SELECT completed, claims_json, official_run_id FROM zyrion_account_levels '
        . 'WHERE account_id = ? AND difficulty = ? AND level_id = ?'
    );
    $select->execute([$accountId, $run['difficulty'], $run['level']]);
    $level = $select->fetch(PDO::FETCH_ASSOC);
    $completed = $level !== false && (bool)$level['completed'];
    $claims = $level === false ? [] : json_decode($level['claims_json'], true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($claims)) throw new RuntimeException('Invalid stored reward claims.');
    $reconciled = reconcile_run_rewards(
        $db, $run['campaignHash'], $run['rulesHash'], $run['level'], $run['difficulty'],
        $run['defeatedTargets'], $claims, $completed
    );
    if ($reconciled['status'] !== 'ready') return $reconciled;

    $select = $db->prepare('SELECT credits, xp FROM zyrion_account_economy WHERE account_id = ?');
    $select->execute([$accountId]);
    $economy = $select->fetch(PDO::FETCH_ASSOC);
    if ($economy === false
        || (int)$economy['credits'] > ACCOUNT_MAX_SAFE_INTEGER - $reconciled['credits']
        || (int)$economy['xp'] > ACCOUNT_MAX_SAFE_INTEGER - $reconciled['xp']) {
        throw new RuntimeException('Account reward balance exceeds the supported range.');
    }
    $official = $run['won'] && !$completed;
    $result = [
        'status' => 'saved', 'id' => $run['id'], 'campaignHash' => $run['campaignHash'],
        'rulesHash' => $run['rulesHash'], 'difficulty' => $run['difficulty'], 'level' => $run['level'],
        'won' => $run['won'], 'score' => $run['score'], 'official' => $official,
        'defeated' => $reconciled['defeated'], 'total' => $reconciled['total'],
        'credits' => $reconciled['credits'], 'xp' => $reconciled['xp'],
    ];
    $insert = $db->prepare(
        'INSERT INTO zyrion_account_runs (account_id, run_id, request_hash, campaign_hash, rules_hash, result_json) '
        . 'VALUES (?, ?, ?, ?, ?, ?)'
    );
    $insert->execute([
        $accountId, $run['id'], $requestHash, hex2bin(substr($run['campaignHash'], 7)),
        hex2bin(substr($run['rulesHash'], 7)), json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES),
    ]);

    $upsert = $db->prepare(
        'INSERT INTO zyrion_account_levels (account_id, difficulty, level_id, completed, claims_json, official_run_id) '
        . 'VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE '
        . 'completed = VALUES(completed), claims_json = VALUES(claims_json), official_run_id = VALUES(official_run_id)'
    );
    $upsert->execute([
        $accountId, $run['difficulty'], $run['level'], $completed || $run['won'] ? 1 : 0,
        json_encode($reconciled['claims'], JSON_THROW_ON_ERROR),
        $official ? $run['id'] : ($level === false ? null : $level['official_run_id']),
    ]);
    $update = $db->prepare('UPDATE zyrion_account_economy SET credits = credits + ?, xp = xp + ?, revision = ? WHERE account_id = ?');
    $update->execute([$reconciled['credits'], $reconciled['xp'], random_bytes(16), $accountId]);
    if ($run['won']) {
        $nextLevel = $levelIds[$levelIndex + 1] ?? $run['level'];
        $update = $db->prepare(
            'UPDATE zyrion_account_difficulties SET unlocked_level = GREATEST(unlocked_level, ?) '
            . 'WHERE account_id = ? AND difficulty = ?'
        );
        $update->execute([$nextLevel, $accountId, $run['difficulty']]);
        $select = $db->prepare(
            'SELECT level_id FROM zyrion_account_levels WHERE account_id = ? AND difficulty = ? AND completed = 1'
        );
        $select->execute([$accountId, $run['difficulty']]);
        $completedIds = array_map('intval', $select->fetchAll(PDO::FETCH_COLUMN));
        $difficultyIndex = array_search($run['difficulty'], ACCOUNT_DIFFICULTIES, true);
        if (count(array_diff($levelIds, $completedIds)) === 0 && isset(ACCOUNT_DIFFICULTIES[$difficultyIndex + 1])) {
            $update = $db->prepare('UPDATE zyrion_account_difficulties SET unlocked = 1 WHERE account_id = ? AND difficulty = ?');
            $update->execute([$accountId, ACCOUNT_DIFFICULTIES[$difficultyIndex + 1]]);
        }
    }
    return $result;
}
