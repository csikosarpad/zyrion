<?php

declare(strict_types=1);

require_once __DIR__ . '/sessions.php';

function validate_account_settings(array $settings): void
{
    $keys = array_keys($settings);
    sort($keys);
    if ($keys !== ['audio', 'language']
        || !is_string($settings['language'])
        || !in_array($settings['language'], ['hu-HU', 'en-US', 'de-DE'], true)
        || !is_array($settings['audio'])) {
        throw new InvalidArgumentException('Invalid account settings.');
    }

    $audio = $settings['audio'];
    $audioKeys = array_keys($audio);
    sort($audioKeys);
    if ($audioKeys !== ['effectsVolume', 'enabled', 'musicVolume']
        || !is_bool($audio['enabled'])) {
        throw new InvalidArgumentException('Invalid account audio settings.');
    }
    foreach (['musicVolume', 'effectsVolume'] as $key) {
        $volume = $audio[$key];
        if ((!is_int($volume) && !is_float($volume)) || !is_finite((float)$volume)
            || $volume < 0 || $volume > 1) {
            throw new InvalidArgumentException('Invalid account audio settings.');
        }
    }
}

function locked_account_settings(PDO $db, #[SensitiveParameter] string $accountId): ?array
{
    $statement = $db->prepare(
        'SELECT revision, settings_json FROM zyrion_account_settings WHERE account_id = ? FOR UPDATE'
    );
    $statement->execute([$accountId]);
    $row = $statement->fetch(PDO::FETCH_ASSOC);
    if ($row === false) return null;
    if (!is_string($row['revision']) || !preg_match('/\A[0-9a-f]{64}\z/', $row['revision'])
        || !is_string($row['settings_json'])) {
        throw new RuntimeException('Invalid stored account settings.');
    }
    $settings = json_decode($row['settings_json'], true, 16, JSON_THROW_ON_ERROR);
    if (!is_array($settings)) throw new RuntimeException('Invalid stored account settings.');
    try {
        validate_account_settings($settings);
    } catch (InvalidArgumentException $error) {
        throw new RuntimeException('Invalid stored account settings.', 0, $error);
    }
    return ['revision' => $row['revision'], 'settings' => $settings];
}

function read_account_settings(
    PDO $db,
    #[SensitiveParameter] string $token,
    #[SensitiveParameter] string $csrf
): array {
    $account = authorize_account_session($db, $token, $csrf);
    if ($account === null) return ['status' => 'unauthorized'];
    $stored = locked_account_settings($db, $account['id']);
    return ['status' => 'ok', 'revision' => $stored['revision'] ?? null, 'settings' => $stored['settings'] ?? null];
}

function write_account_settings(
    PDO $db,
    #[SensitiveParameter] string $token,
    #[SensitiveParameter] string $csrf,
    ?string $baseRevision,
    array $settings
): array {
    validate_account_settings($settings);
    if ($baseRevision !== null && !preg_match('/\A[0-9a-f]{64}\z/', $baseRevision)) {
        throw new InvalidArgumentException('Invalid account settings revision.');
    }
    $account = authorize_account_session($db, $token, $csrf);
    if ($account === null) return ['status' => 'unauthorized'];

    $stored = locked_account_settings($db, $account['id']);
    $currentRevision = $stored['revision'] ?? null;
    if (($baseRevision === null) !== ($currentRevision === null)
        || ($baseRevision !== null && $currentRevision !== null && !hash_equals($currentRevision, $baseRevision))) {
        return ['status' => 'conflict', 'revision' => $currentRevision];
    }

    $revision = bin2hex(random_bytes(32));
    $json = json_encode($settings, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    if ($stored === null) {
        $statement = $db->prepare(
            'INSERT INTO zyrion_account_settings (account_id, revision, settings_json) VALUES (?, ?, ?)'
        );
        $statement->execute([$account['id'], $revision, $json]);
    } else {
        $statement = $db->prepare(
            'UPDATE zyrion_account_settings SET revision = ?, settings_json = ? WHERE account_id = ?'
        );
        $statement->execute([$revision, $json, $account['id']]);
    }
    return ['status' => 'ok', 'revision' => $revision];
}
