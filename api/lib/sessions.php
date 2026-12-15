<?php

declare(strict_types=1);

const ACCOUNT_SESSION_MAX_SECONDS = 30 * 24 * 60 * 60;
const ACCOUNT_SESSION_IDLE_SECONDS = 7 * 24 * 60 * 60;

function create_account_session(PDO $db, #[SensitiveParameter] string $accountId): array
{
    if (!$db->inTransaction()) {
        throw new LogicException('Session creation requires a transaction.');
    }
    if (!ctype_digit($accountId) || ltrim($accountId, '0') === '') {
        throw new InvalidArgumentException('A valid account ID is required.');
    }

    $token = bin2hex(random_bytes(32));
    $csrf = bin2hex(random_bytes(32));
    $insert = $db->prepare(
        'INSERT INTO zyrion_account_sessions (token_hash, account_id, csrf_hash, expires_at, idle_expires_at) '
        . 'VALUES (?, ?, ?, UNIX_TIMESTAMP() + ' . ACCOUNT_SESSION_MAX_SECONDS
        . ', UNIX_TIMESTAMP() + ' . ACCOUNT_SESSION_IDLE_SECONDS . ')'
    );
    $insert->bindValue(1, hash('sha256', $token, true), PDO::PARAM_STR);
    $insert->bindValue(2, $accountId, PDO::PARAM_STR);
    $insert->bindValue(3, hash('sha256', $csrf, true), PDO::PARAM_STR);
    $insert->execute();
    return ['token' => $token, 'csrf' => $csrf];
}

function lock_account_session(PDO $db, #[SensitiveParameter] string $token): ?array
{
    if (!$db->inTransaction()) {
        throw new LogicException('Session authorization requires a transaction.');
    }
    if (!preg_match('/\A[0-9a-f]{64}\z/', $token)) {
        return null;
    }

    $tokenHash = hash('sha256', $token, true);
    $select = $db->prepare(
        'SELECT a.id, a.username, a.email_verified, s.csrf_hash FROM zyrion_account_sessions s '
        . 'JOIN zyrion_accounts a ON a.id = s.account_id '
        . 'WHERE s.token_hash = ? AND s.expires_at > UNIX_TIMESTAMP() '
        . 'AND s.idle_expires_at > UNIX_TIMESTAMP() FOR UPDATE'
    );
    $select->bindValue(1, $tokenHash, PDO::PARAM_STR);
    $select->execute();
    $session = $select->fetch(PDO::FETCH_ASSOC);
    return $session === false ? null : $session;
}

function authorize_account_session(
    PDO $db,
    #[SensitiveParameter] string $token,
    #[SensitiveParameter] string $csrf
): ?array {
    $session = lock_account_session($db, $token);
    if ($session === null || !preg_match('/\A[0-9a-f]{64}\z/', $csrf)
        || !hash_equals($session['csrf_hash'], hash('sha256', $csrf, true))) return null;

    $update = $db->prepare(
        'UPDATE zyrion_account_sessions SET idle_expires_at = LEAST(expires_at, UNIX_TIMESTAMP() + '
        . ACCOUNT_SESSION_IDLE_SECONDS . ') '
        . 'WHERE token_hash = ?'
    );
    $update->bindValue(1, hash('sha256', $token, true), PDO::PARAM_STR);
    $update->execute();
    return [
        'id' => (string)$session['id'],
        'username' => $session['username'],
        'email_verified' => (bool)$session['email_verified'],
    ];
}

function rotate_account_session_csrf(PDO $db, #[SensitiveParameter] string $token): ?string
{
    // The caller must enforce a same-origin request before rotating.
    if (lock_account_session($db, $token) === null) return null;

    $csrf = bin2hex(random_bytes(32));
    $update = $db->prepare(
        'UPDATE zyrion_account_sessions SET csrf_hash = ?, '
        . 'idle_expires_at = LEAST(expires_at, UNIX_TIMESTAMP() + '
        . ACCOUNT_SESSION_IDLE_SECONDS . ') WHERE token_hash = ?'
    );
    $update->bindValue(1, hash('sha256', $csrf, true), PDO::PARAM_STR);
    $update->bindValue(2, hash('sha256', $token, true), PDO::PARAM_STR);
    $update->execute();
    return $csrf;
}

function revoke_account_session(
    PDO $db,
    #[SensitiveParameter] string $token,
    #[SensitiveParameter] string $csrf
): bool {
    if (authorize_account_session($db, $token, $csrf) === null) {
        return false;
    }
    $delete = $db->prepare('DELETE FROM zyrion_account_sessions WHERE token_hash = ?');
    $delete->bindValue(1, hash('sha256', $token, true), PDO::PARAM_STR);
    $delete->execute();
    if ($delete->rowCount() !== 1) throw new RuntimeException('Session revocation failed.');
    return true;
}

function cleanup_account_sessions(PDO $db): int
{
    $count = $db->exec('DELETE FROM zyrion_account_sessions WHERE idle_expires_at <= UNIX_TIMESTAMP() LIMIT 100');
    if ($count === false) throw new RuntimeException('Session cleanup failed.');
    return $count;
}
