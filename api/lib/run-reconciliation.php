<?php

declare(strict_types=1);

require_once __DIR__ . '/campaign-archive.php';
require_once __DIR__ . '/reward-rules-archive.php';

function reward_targets_for_level(array $level, array $baseRewards): array
{
    $targets = ['boss' => $baseRewards['boss']];
    foreach ($level['waves'] as $wave) {
        if (!array_key_exists($wave['kind'], $baseRewards)) {
            throw new InvalidArgumentException('Campaign and reward rules are incompatible.');
        }
        for ($slot = 0; $slot < $wave['count']; $slot++) {
            $targets['enemy:' . $wave['id'] . ':' . $slot] = $baseRewards[$wave['kind']];
        }
    }
    foreach ($level['gates'] as $gate) {
        $targets['gate:' . $gate['id']] = $baseRewards['gate'];
    }
    return $targets;
}

/**
 * Calculates rewards from trusted archived versions and server-owned claims.
 * The caller must serialize and commit the resulting claims with the run.
 */
function reconcile_run_rewards(
    PDO $db,
    string $campaignHash,
    string $rulesHash,
    int $levelId,
    string $difficulty,
    array $defeated,
    array $claims,
    bool $completed
): array {
    if (!$db->inTransaction()) {
        throw new LogicException('Run reconciliation requires a transaction.');
    }
    if (PHP_INT_SIZE < 8) throw new RuntimeException('Run reconciliation requires 64-bit PHP.');
    if ($levelId < 1 || !in_array($difficulty, ['easy', 'normal', 'hard', 'nightmare'], true)
        || !array_is_list($defeated) || !array_is_list($claims)) {
        throw new InvalidArgumentException('Invalid run reconciliation input.');
    }
    $levelsJson = archived_campaign_levels($db, $campaignHash);
    $rulesJson = archived_reward_rules($db, $rulesHash);
    if ($levelsJson === null || $rulesJson === null) return ['status' => 'unknown_version'];

    validate_reward_rules($rulesJson);
    $rules = json_decode($rulesJson, true, 32, JSON_THROW_ON_ERROR);
    $levels = json_decode($levelsJson, true, 512, JSON_THROW_ON_ERROR);
    $level = null;
    foreach ($levels as $candidate) {
        if ((int)$candidate['id'] === $levelId) {
            $level = $candidate;
            break;
        }
    }
    if ($level === null) throw new InvalidArgumentException('Level is absent from the archived campaign.');

    $targets = reward_targets_for_level($level, $rules['baseRewards']);
    $claimed = [];
    foreach ($claims as $id) {
        if (!is_string($id) || strlen($id) > 64
            || !preg_match('/\A(?:boss|gate:[a-zA-Z0-9_-]{1,48}|enemy:[a-zA-Z0-9_-]{1,48}:(?:0|[1-9][0-9]*))\z/', $id)
            || isset($claimed[$id])) {
            throw new InvalidArgumentException('Invalid server reward claims.');
        }
        $claimed[$id] = true;
    }
    $seen = [];
    $credits = 0;
    $xp = 0;
    foreach ($defeated as $id) {
        if (!is_string($id) || !array_key_exists($id, $targets) || isset($seen[$id])) {
            throw new InvalidArgumentException('Invalid defeated target.');
        }
        $seen[$id] = true;
        if ($completed) continue;
        $reward = intdiv($targets[$id] * $rules['difficultyPercent'][$difficulty], 100);
        $credits += isset($claimed[$id]) ? intdiv($reward * $rules['repeatCreditPercent'], 100) : $reward;
        $xp += isset($claimed[$id]) ? intdiv($reward * $rules['repeatXpPercent'], 100) : $reward;
        $claimed[$id] = true;
    }
    return [
        'status' => 'ready',
        'credits' => $credits,
        'xp' => $xp,
        'claims' => array_keys($claimed),
        'defeated' => count($seen),
        'total' => count($targets),
    ];
}
