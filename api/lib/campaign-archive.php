<?php

declare(strict_types=1);

require_once __DIR__ . '/../save-levels.php';

function archive_campaign(PDO $db, string $body): string
{
    if (!$db->inTransaction()) {
        throw new LogicException('Campaign archival requires a transaction.');
    }
    if (strlen($body) > MAX_CAMPAIGN_BYTES) {
        throw new InvalidArgumentException('Campaign exceeds the maximum size.');
    }
    validate_versioned_campaign($body);
    $values = json_object_values(ltrim($body, " \t\r\n"));
    $levels = $values[':levels'];
    $hash = hash('sha256', $levels, true);

    $insert = $db->prepare(
        'INSERT INTO zyrion_campaign_archive (content_hash, levels_json) VALUES (?, ?) '
        . 'ON DUPLICATE KEY UPDATE content_hash = VALUES(content_hash)'
    );
    $insert->bindValue(1, $hash, PDO::PARAM_STR);
    $insert->bindValue(2, $levels, PDO::PARAM_STR);
    $insert->execute();

    $select = $db->prepare('SELECT levels_json FROM zyrion_campaign_archive WHERE content_hash = ? FOR UPDATE');
    $select->bindValue(1, $hash, PDO::PARAM_STR);
    $select->execute();
    $stored = $select->fetchColumn();
    if (!is_string($stored) || !hash_equals($stored, $levels)) {
        throw new RuntimeException('Archived campaign content does not match its hash.');
    }
    return 'sha256:' . bin2hex($hash);
}

function archived_campaign_levels(PDO $db, string $contentHash): ?string
{
    if (!preg_match('/\Asha256:[0-9a-f]{64}\z/', $contentHash)) {
        throw new InvalidArgumentException('Invalid campaign hash.');
    }
    $hash = hex2bin(substr($contentHash, 7));
    if ($hash === false) throw new InvalidArgumentException('Invalid campaign hash.');
    $select = $db->prepare('SELECT levels_json FROM zyrion_campaign_archive WHERE content_hash = ?');
    $select->bindValue(1, $hash, PDO::PARAM_STR);
    $select->execute();
    $levels = $select->fetchColumn();
    if ($levels === false) return null;
    if (!is_string($levels) || !hash_equals($hash, hash('sha256', $levels, true))) {
        throw new RuntimeException('Archived campaign content does not match its hash.');
    }
    return $levels;
}
