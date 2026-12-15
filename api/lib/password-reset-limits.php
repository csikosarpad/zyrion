<?php

declare(strict_types=1);

require_once __DIR__ . '/account-credentials.php';
require_once __DIR__ . '/rate-limit-ip.php';

function purge_password_reset_limits(PDO $db): void
{
    if ($db->inTransaction()) throw new LogicException('Reset limit cleanup requires no transaction.');
    $db->exec('DELETE FROM zyrion_password_reset_rate_limits WHERE expires_at <= UNIX_TIMESTAMP() LIMIT 100');
}

function record_password_reset_request(
    PDO $db,
    #[SensitiveParameter] string $email,
    #[SensitiveParameter] string $ip,
    #[SensitiveParameter] string $key
): array {
    if (!$db->inTransaction()) throw new LogicException('Reset request limits require a transaction.');
    if (strlen($key) < 32) throw new InvalidArgumentException('A rate-limit key of at least 32 bytes is required.');
    $address = rate_limit_ip($ip);
    try {
        $emailKey = normalize_account_email($email);
    } catch (InvalidArgumentException $error) {
        $emailKey = '';
    }
    $keys = [
        hash_hmac('sha256', "reset-email\0" . $emailKey, $key, true),
        hash_hmac('sha256', "reset-ip\0" . $address, $key, true),
    ];
    $insert = $db->prepare(
        'INSERT INTO zyrion_password_reset_rate_limits (scope, subject_key, requests, expires_at) '
        . 'VALUES (?, ?, 0, UNIX_TIMESTAMP() + 900) ON DUPLICATE KEY UPDATE subject_key = VALUES(subject_key)'
    );
    $select = $db->prepare(
        'SELECT requests, expires_at FROM zyrion_password_reset_rate_limits WHERE scope = ? AND subject_key = ? FOR UPDATE'
    );
    $rows = [];
    foreach ([1, 0] as $scope) {
        $subject = $keys[$scope];
        $insert->bindValue(1, $scope, PDO::PARAM_INT);
        $insert->bindValue(2, $subject, PDO::PARAM_STR);
        $insert->execute();
        $select->bindValue(1, $scope, PDO::PARAM_INT);
        $select->bindValue(2, $subject, PDO::PARAM_STR);
        $select->execute();
        $row = $select->fetch(PDO::FETCH_ASSOC);
        if ($row === false) throw new RuntimeException('Reset request limit state is missing.');
        $rows[$scope] = $row;
        if ($scope === 1 && (int)$row['requests'] >= 30) {
            $timestamp = $db->query('SELECT UNIX_TIMESTAMP()')->fetchColumn();
            if (!is_int($timestamp) && (!is_string($timestamp) || !ctype_digit($timestamp))) {
                throw new RuntimeException('Could not read the database clock.');
            }
            $remaining = (int)$row['expires_at'] - (int)$timestamp;
            if ($remaining > 0) return ['status' => 'rate_limited', 'retry_after' => $remaining];
        }
    }
    $timestamp = $db->query('SELECT UNIX_TIMESTAMP()')->fetchColumn();
    if (!is_int($timestamp) && (!is_string($timestamp) || !ctype_digit($timestamp))) {
        throw new RuntimeException('Could not read the database clock.');
    }
    $now = (int)$timestamp;
    $limits = [5, 30];
    $retryAfter = 0;
    $update = $db->prepare(
        'UPDATE zyrion_password_reset_rate_limits SET requests = ?, expires_at = ? WHERE scope = ? AND subject_key = ?'
    );
    foreach ($rows as $scope => $row) {
        $expired = (int)$row['expires_at'] <= $now;
        $requests = $expired ? 0 : (int)$row['requests'];
        $expiresAt = $expired ? $now + 900 : (int)$row['expires_at'];
        if ($requests >= $limits[$scope]) $retryAfter = max($retryAfter, $expiresAt - $now);
        $update->bindValue(1, min($requests + 1, $limits[$scope]), PDO::PARAM_INT);
        $update->bindValue(2, $expiresAt, PDO::PARAM_INT);
        $update->bindValue(3, $scope, PDO::PARAM_INT);
        $update->bindValue(4, $keys[$scope], PDO::PARAM_STR);
        $update->execute();
    }
    return $retryAfter > 0
        ? ['status' => 'rate_limited', 'retry_after' => $retryAfter]
        : ['status' => 'allowed'];
}
