<?php

declare(strict_types=1);

function validate_reward_rules(string $body): void
{
    if (strlen($body) > 8192) {
        throw new InvalidArgumentException('Reward rules exceed the maximum size.');
    }
    try {
        $rules = json_decode($body, false, 32, JSON_THROW_ON_ERROR);
    } catch (JsonException $error) {
        throw new InvalidArgumentException('Reward rules must be valid JSON.', 0, $error);
    }
    if (!$rules instanceof stdClass
        || json_encode($rules, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n" !== $body) {
        throw new InvalidArgumentException('Reward rules must use the generated JSON format.');
    }
    $keysMatch = static function (stdClass $object, array $expected): bool {
        $keys = array_keys(get_object_vars($object));
        sort($keys);
        sort($expected);
        return $keys === $expected;
    };
    if (!$keysMatch($rules, [
        'version', 'algorithm', 'completedRewards', 'baseRewards',
        'difficultyPercent', 'repeatCreditPercent', 'repeatXpPercent',
    ]) || !in_array($rules->version, [1, 2], true) || $rules->algorithm !== 'scaled-floor-then-repeat-floor'
        || $rules->completedRewards !== 'none') {
        throw new InvalidArgumentException('Unsupported reward rules.');
    }
    $rewardKeys = ['scout', 'fighter', 'heavy', 'bomber', 'turret', 'boss', 'gate'];
    if ($rules->version === 2) {
        array_push($rewardKeys, 'raider', 'backstabber', 'hook');
    }
    if (!$rules->baseRewards instanceof stdClass
        || !$keysMatch($rules->baseRewards, $rewardKeys)
        || !$rules->difficultyPercent instanceof stdClass
        || !$keysMatch($rules->difficultyPercent, ['easy', 'normal', 'hard', 'nightmare'])) {
        throw new InvalidArgumentException('Invalid reward rules entries.');
    }
    foreach ($rules->baseRewards as $reward) {
        if (!is_int($reward) || $reward < 0 || $reward > 1000000) {
            throw new InvalidArgumentException('Invalid base reward.');
        }
    }
    foreach ($rules->difficultyPercent as $percent) {
        if (!is_int($percent) || $percent < 1 || $percent > 10000) {
            throw new InvalidArgumentException('Invalid difficulty percentage.');
        }
    }
    foreach ([$rules->repeatCreditPercent, $rules->repeatXpPercent] as $percent) {
        if (!is_int($percent) || $percent < 0 || $percent > 100) {
            throw new InvalidArgumentException('Invalid repeat percentage.');
        }
    }
}

function archive_reward_rules(PDO $db, string $body): string
{
    if (!$db->inTransaction()) {
        throw new LogicException('Reward rules archival requires a transaction.');
    }
    validate_reward_rules($body);
    $hash = hash('sha256', $body, true);
    $insert = $db->prepare(
        'INSERT INTO zyrion_reward_rules_archive (content_hash, rules_json) VALUES (?, ?) '
        . 'ON DUPLICATE KEY UPDATE content_hash = VALUES(content_hash)'
    );
    $insert->bindValue(1, $hash, PDO::PARAM_STR);
    $insert->bindValue(2, $body, PDO::PARAM_STR);
    $insert->execute();

    $select = $db->prepare('SELECT rules_json FROM zyrion_reward_rules_archive WHERE content_hash = ? FOR UPDATE');
    $select->bindValue(1, $hash, PDO::PARAM_STR);
    $select->execute();
    $stored = $select->fetchColumn();
    if (!is_string($stored) || !hash_equals($stored, $body)) {
        throw new RuntimeException('Archived reward rules do not match their hash.');
    }
    return 'sha256:' . bin2hex($hash);
}

function archived_reward_rules(PDO $db, string $contentHash): ?string
{
    if (!preg_match('/\Asha256:[0-9a-f]{64}\z/', $contentHash)) {
        throw new InvalidArgumentException('Invalid reward rules hash.');
    }
    $hash = hex2bin(substr($contentHash, 7));
    if ($hash === false) throw new InvalidArgumentException('Invalid reward rules hash.');
    $select = $db->prepare('SELECT rules_json FROM zyrion_reward_rules_archive WHERE content_hash = ?');
    $select->bindValue(1, $hash, PDO::PARAM_STR);
    $select->execute();
    $body = $select->fetchColumn();
    if ($body === false) return null;
    if (!is_string($body) || !hash_equals($hash, hash('sha256', $body, true))) {
        throw new RuntimeException('Archived reward rules do not match their hash.');
    }
    return $body;
}
