<?php

declare(strict_types=1);

require_once __DIR__ . '/accounts.php';
require_once __DIR__ . '/sessions.php';

function login_account(
    PDO $db,
    #[SensitiveParameter] string $username,
    #[SensitiveParameter] string $password,
    #[SensitiveParameter] string $ip,
    #[SensitiveParameter] string $dummyHash,
    #[SensitiveParameter] string $rateLimitKey,
    bool $startSession = false
): array {
    if ($db->inTransaction()) {
        throw new LogicException('Login requires its own transaction.');
    }
    if (strlen($rateLimitKey) < 32) {
        throw new InvalidArgumentException('A rate-limit key of at least 32 bytes is required.');
    }
    if (password_needs_rehash($dummyHash, PASSWORD_DEFAULT)) {
        throw new InvalidArgumentException('A current dummy password hash is required.');
    }
    if (filter_var($ip, FILTER_VALIDATE_IP) === false) {
        throw new InvalidArgumentException('A valid client IP is required.');
    }
    $address = inet_pton($ip);
    if ($address === false) {
        throw new InvalidArgumentException('A valid client IP is required.');
    }
    if (strlen($address) === 16 && substr($address, 0, 12) === str_repeat("\0", 10) . "\xff\xff") {
        $address = substr($address, 12);
    }
    try {
        $usernameKey = normalize_account_username($username);
    } catch (InvalidArgumentException $error) {
        $usernameKey = '';
    }
    $keys = [
        hash_hmac('sha256', "account\0" . $usernameKey, $rateLimitKey, true),
        hash_hmac('sha256', "ip\0" . $address, $rateLimitKey, true),
    ];

    $db->exec(
        'DELETE FROM zyrion_login_rate_limits '
        . 'WHERE expires_at <= UNIX_TIMESTAMP() AND blocked_until <= UNIX_TIMESTAMP() LIMIT 100'
    );
    $db->beginTransaction();
    try {
        $insert = $db->prepare(
            'INSERT INTO zyrion_login_rate_limits (scope, subject_key, failures, expires_at, blocked_until) '
            . 'VALUES (?, ?, 0, UNIX_TIMESTAMP() + 900, 0) ON DUPLICATE KEY UPDATE subject_key = VALUES(subject_key)'
        );
        $select = $db->prepare(
            'SELECT failures, expires_at, blocked_until FROM zyrion_login_rate_limits '
            . 'WHERE scope = ? AND subject_key = ? FOR UPDATE'
        );
        $rows = [];
        foreach ($keys as $scope => $key) {
            $insert->bindValue(1, $scope, PDO::PARAM_INT);
            $insert->bindValue(2, $key, PDO::PARAM_STR);
            $insert->execute();
            $select->bindValue(1, $scope, PDO::PARAM_INT);
            $select->bindValue(2, $key, PDO::PARAM_STR);
            $select->execute();
            $row = $select->fetch(PDO::FETCH_ASSOC);
            if ($row === false) throw new RuntimeException('Login rate-limit state is missing.');
            $rows[] = $row;
        }
        $timestamp = $db->query('SELECT UNIX_TIMESTAMP()')->fetchColumn();
        if (!is_int($timestamp) && (!is_string($timestamp) || !ctype_digit($timestamp))) {
            throw new RuntimeException('Could not read the database clock.');
        }
        $now = (int)$timestamp;
        $blockedUntil = max((int)$rows[0]['blocked_until'], (int)$rows[1]['blocked_until']);

        if ($blockedUntil > $now) {
            $result = ['status' => 'rate_limited', 'retry_after' => $blockedUntil - $now];
        } else {
            $account = authenticate_account($db, $username, $password, $dummyHash);
            if ($account !== null) {
                $delete = $db->prepare('DELETE FROM zyrion_login_rate_limits WHERE scope = 0 AND subject_key = ?');
                $delete->bindValue(1, $keys[0], PDO::PARAM_STR);
                $delete->execute();
                $result = ['status' => 'success', 'account' => $account];
                if ($startSession) $result['session'] = create_account_session($db, $account['id']);
            } else {
                $update = $db->prepare(
                    'UPDATE zyrion_login_rate_limits SET failures = ?, expires_at = ?, blocked_until = ? '
                    . 'WHERE scope = ? AND subject_key = ?'
                );
                foreach ($keys as $scope => $key) {
                    $row = $rows[$scope];
                    $expired = (int)$row['expires_at'] <= $now;
                    $failures = $expired ? 1 : (int)$row['failures'] + 1;
                    $expiresAt = $expired ? $now + 900 : (int)$row['expires_at'];
                    $blockedUntil = $failures >= ($scope === 0 ? 5 : 30) ? $now + 900 : 0;
                    if ($blockedUntil > 0) $expiresAt = $blockedUntil;
                    $update->bindValue(1, $failures, PDO::PARAM_INT);
                    $update->bindValue(2, $expiresAt, PDO::PARAM_INT);
                    $update->bindValue(3, $blockedUntil, PDO::PARAM_INT);
                    $update->bindValue(4, $scope, PDO::PARAM_INT);
                    $update->bindValue(5, $key, PDO::PARAM_STR);
                    $update->execute();
                }
                $result = ['status' => 'invalid'];
            }
        }
        $db->commit();
    } catch (Throwable $error) {
        if ($db->inTransaction()) $db->rollBack();
        throw $error;
    }

    return $result;
}
