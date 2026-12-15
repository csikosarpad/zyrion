<?php

declare(strict_types=1);

require_once __DIR__ . '/account-credentials.php';

const PASSWORD_RESET_VALID_SECONDS = 60 * 60;

function create_password_reset(PDO $db, #[SensitiveParameter] string $accountId): string
{
    if (!$db->inTransaction()) throw new LogicException('Password reset requires a transaction.');
    if (!ctype_digit($accountId) || ltrim($accountId, '0') === '') {
        throw new InvalidArgumentException('A valid account ID is required.');
    }
    $account = $db->prepare('SELECT id FROM zyrion_accounts WHERE id = ? FOR UPDATE');
    $account->execute([$accountId]);
    if ($account->fetchColumn() === false) throw new InvalidArgumentException('Account does not exist.');

    $token = bin2hex(random_bytes(32));
    $delete = $db->prepare('DELETE FROM zyrion_password_resets WHERE account_id = ?');
    $delete->execute([$accountId]);
    $insert = $db->prepare(
        'INSERT INTO zyrion_password_resets (account_id, token_hash, expires_at) '
        . 'VALUES (?, ?, UNIX_TIMESTAMP() + ' . PASSWORD_RESET_VALID_SECONDS . ')'
    );
    $insert->bindValue(1, $accountId, PDO::PARAM_STR);
    $insert->bindValue(2, hash('sha256', $token, true), PDO::PARAM_STR);
    $insert->execute();
    return $token;
}

function consume_password_reset(
    PDO $db,
    #[SensitiveParameter] string $token,
    #[SensitiveParameter] string $password
): bool {
    if (!$db->inTransaction()) throw new LogicException('Password reset requires a transaction.');
    if (!preg_match('/\A[0-9a-f]{64}\z/', $token)) return false;
    $passwordHash = hash_account_password($password);
    $tokenHash = hash('sha256', $token, true);
    $find = $db->prepare('SELECT account_id FROM zyrion_password_resets WHERE token_hash = ?');
    $find->bindValue(1, $tokenHash, PDO::PARAM_STR);
    $find->execute();
    $accountId = $find->fetchColumn();
    if ($accountId === false) return false;

    $account = $db->prepare('SELECT id FROM zyrion_accounts WHERE id = ? FOR UPDATE');
    $account->execute([(string)$accountId]);
    if ($account->fetchColumn() === false) return false;
    $reset = $db->prepare(
        'SELECT token_hash FROM zyrion_password_resets WHERE account_id = ? AND expires_at > UNIX_TIMESTAMP() FOR UPDATE'
    );
    $reset->execute([(string)$accountId]);
    $storedHash = $reset->fetchColumn();
    if (!is_string($storedHash) || !hash_equals($storedHash, $tokenHash)) return false;

    $update = $db->prepare('UPDATE zyrion_accounts SET password_hash = ? WHERE id = ?');
    $update->execute([$passwordHash, (string)$accountId]);
    $sessions = $db->prepare('DELETE FROM zyrion_account_sessions WHERE account_id = ?');
    $sessions->execute([(string)$accountId]);
    $delete = $db->prepare('DELETE FROM zyrion_password_resets WHERE account_id = ?');
    $delete->execute([(string)$accountId]);
    return true;
}
