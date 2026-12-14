<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../api/lib/database.php';
require __DIR__ . '/../api/lib/login.php';
require __DIR__ . '/../api/lib/sessions.php';

if (isset($argv[1]) && $argv[1] === '--worker') {
    if ($argc !== 6) throw new InvalidArgumentException('Invalid test worker arguments.');
    $config = require $argv[2];
    if (!is_array($config) || ($config['database'] ?? null) !== 'zyrion_test'
        || ($config['host'] ?? null) !== '127.0.0.1'
        || !preg_match('/\Azyrion_test_[a-f0-9]{24}\z/', $argv[3])
        || !in_array($argv[4], ['account', 'ip'], true) || !ctype_digit($argv[5])) {
        throw new InvalidArgumentException('Invalid isolated test configuration.');
    }
    $config['database'] = $argv[3];
    $db = open_database($config);
    $username = $argv[4] === 'account' ? 'racepilot' : 'iptest' . $argv[5];
    $ip = $argv[4] === 'account' ? '192.0.2.99' : '192.0.2.100';
    $dummyHash = hash_account_password('dummy-test-password');
    $result = login_account($db, $username, 'wrong-password', $ip, $dummyHash, str_repeat('k', 32));
    echo $result['status'];
    exit;
}

if ($argc !== 2 || !is_file($argv[1])) {
    fwrite(STDERR, "Usage: php scripts/test-backend-integration.php <private-config.php>\n");
    exit(1);
}
$config = require $argv[1];
if (!is_array($config) || ($config['database'] ?? null) !== 'zyrion_test'
    || ($config['host'] ?? null) !== '127.0.0.1') {
    throw new RuntimeException('Concurrency testing requires the isolated local zyrion_test database.');
}

function run_login_workers(string $configPath, string $database, string $scenario, int $count): array
{
    $workers = [];
    $startFailure = false;
    for ($index = 0; $index < $count; $index++) {
        $process = proc_open(
            [PHP_BINARY, __FILE__, '--worker', $configPath, $database, $scenario, (string)$index],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes
        );
        if (!is_resource($process)) {
            $startFailure = true;
            break;
        }
        fclose($pipes[0]);
        $workers[] = [$process, $pipes[1], $pipes[2]];
    }

    $results = [];
    $errors = [];
    foreach ($workers as [$process, $stdout, $stderr]) {
        $output = stream_get_contents($stdout);
        $error = stream_get_contents($stderr);
        fclose($stdout);
        fclose($stderr);
        $exitCode = proc_close($process);
        if ($exitCode !== 0 || !in_array($output, ['invalid', 'rate_limited'], true)) {
            $errors[] = "exit=$exitCode stdout=$output stderr=$error";
        } else {
            $results[] = $output;
        }
    }
    if ($startFailure || $errors !== []) {
        throw new RuntimeException('Login test workers failed: ' . implode("\n", $errors));
    }
    return array_count_values($results);
}

$db = open_database($config);
$database = 'zyrion_test_' . bin2hex(random_bytes(12));
$created = false;
try {
    $db->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4");
    $created = true;
    $testDb = open_database(array_replace($config, ['database' => $database]));
    foreach (['001-accounts.sql', '002-login-rate-limits.sql', '003-account-sessions.sql'] as $file) {
        $sql = file_get_contents(__DIR__ . '/../api/migrations/' . $file);
        if ($sql === false) throw new RuntimeException('Could not read the migration.');
        $testDb->exec($sql);
    }

    $expired = $testDb->prepare(
        'INSERT INTO zyrion_login_rate_limits (scope, subject_key, failures, expires_at, blocked_until) VALUES (1, ?, 1, 0, 0)'
    );
    for ($index = 0; $index < 120; $index++) $expired->execute([random_bytes(32)]);

    $accountResults = run_login_workers($argv[1], $database, 'account', 8);
    if (($accountResults['invalid'] ?? 0) !== 5 || ($accountResults['rate_limited'] ?? 0) !== 3) {
        throw new RuntimeException('Concurrent account limit was exceeded.');
    }

    $ipKey = hash_hmac('sha256', "ip\0" . inet_pton('192.0.2.100'), str_repeat('k', 32), true);
    $seed = $testDb->prepare(
        'INSERT INTO zyrion_login_rate_limits (scope, subject_key, failures, expires_at, blocked_until) '
        . 'VALUES (1, ?, 29, UNIX_TIMESTAMP() + 900, 0)'
    );
    $seed->execute([$ipKey]);
    $ipResults = run_login_workers($argv[1], $database, 'ip', 6);
    if (($ipResults['invalid'] ?? 0) !== 1 || ($ipResults['rate_limited'] ?? 0) !== 5) {
        throw new RuntimeException('Concurrent IP limit was exceeded.');
    }

    $testDb->beginTransaction();
    $account = create_account($testDb, 'Pilot', 'pilot@example.test', 'test-password-12');
    $session = create_account_session($testDb, $account['id']);
    $testDb->commit();
    try {
        authorize_account_session($testDb, $session['token'], $session['csrf']);
        throw new RuntimeException('Session authorization without a transaction was accepted.');
    } catch (LogicException $error) {
        if ($error->getMessage() !== 'Session authorization requires a transaction.') throw $error;
    }
    $saved = $testDb->query(
        'SELECT token_hash, csrf_hash, expires_at - UNIX_TIMESTAMP() AS absolute_ttl, '
        . 'idle_expires_at - UNIX_TIMESTAMP() AS idle_ttl FROM zyrion_account_sessions'
    )->fetch(PDO::FETCH_ASSOC);
    if ($saved === false || $saved['token_hash'] !== hash('sha256', $session['token'], true)
        || $saved['csrf_hash'] !== hash('sha256', $session['csrf'], true)
        || (int)$saved['absolute_ttl'] < 2591990 || (int)$saved['absolute_ttl'] > 2592000
        || (int)$saved['idle_ttl'] < 604790 || (int)$saved['idle_ttl'] > 604800) {
        throw new RuntimeException('Session tokens or expiration were not stored correctly.');
    }

    $testDb->beginTransaction();
    if (authorize_account_session($testDb, 'invalid-token', $session['csrf']) !== null
        || authorize_account_session($testDb, $session['token'], str_repeat('0', 64)) !== null
        || authorize_account_session($testDb, $session['token'], $session['csrf']) !== $account) {
        throw new RuntimeException('Session CSRF validation failed.');
    }
    $rotatedCsrf = rotate_account_session_csrf($testDb, $session['token']);
    if ($rotatedCsrf === null || $rotatedCsrf === $session['csrf']
        || authorize_account_session($testDb, $session['token'], $session['csrf']) !== null
        || authorize_account_session($testDb, $session['token'], $rotatedCsrf) !== $account) {
        throw new RuntimeException('Session CSRF rotation failed.');
    }
    $testDb->commit();

    $secondDb = open_database(array_replace($config, ['database' => $database]));
    $secondDb->exec('SET SESSION innodb_lock_wait_timeout = 1');
    $testDb->beginTransaction();
    if (authorize_account_session($testDb, $session['token'], $rotatedCsrf) !== $account) {
        throw new RuntimeException('Session could not be locked.');
    }
    $secondDb->beginTransaction();
    try {
        revoke_account_session($secondDb, $session['token'], $rotatedCsrf);
        throw new RuntimeException('Session lock did not protect concurrent operations.');
    } catch (PDOException $error) {
        if (($error->errorInfo[1] ?? null) !== 1205) throw $error;
    } finally {
        $secondDb->rollBack();
        $testDb->rollBack();
    }

    $testDb->exec(
        'UPDATE zyrion_account_sessions SET expires_at = UNIX_TIMESTAMP() + 100, '
        . 'idle_expires_at = UNIX_TIMESTAMP() + 50'
    );
    $testDb->beginTransaction();
    if (authorize_account_session($testDb, $session['token'], $rotatedCsrf) !== $account) {
        throw new RuntimeException('A valid session was rejected.');
    }
    $testDb->commit();
    if ((int)$testDb->query(
        'SELECT COUNT(*) FROM zyrion_account_sessions WHERE idle_expires_at = expires_at'
    )->fetchColumn() !== 1) {
        throw new RuntimeException('Idle session expiration exceeded the absolute expiration.');
    }

    $testDb->exec('UPDATE zyrion_account_sessions SET idle_expires_at = UNIX_TIMESTAMP()');
    $testDb->beginTransaction();
    if (authorize_account_session($testDb, $session['token'], $rotatedCsrf) !== null
        || rotate_account_session_csrf($testDb, $session['token']) !== null) {
        throw new RuntimeException('An idle-expired session was accepted.');
    }
    $testDb->commit();

    $testDb->beginTransaction();
    $absoluteSession = create_account_session($testDb, $account['id']);
    $testDb->commit();
    $expireAbsolute = $testDb->prepare(
        'UPDATE zyrion_account_sessions SET expires_at = UNIX_TIMESTAMP(), '
        . 'idle_expires_at = UNIX_TIMESTAMP() WHERE token_hash = ?'
    );
    $expireAbsolute->execute([hash('sha256', $absoluteSession['token'], true)]);
    $testDb->beginTransaction();
    if (authorize_account_session($testDb, $absoluteSession['token'], $absoluteSession['csrf']) !== null) {
        throw new RuntimeException('An absolutely expired session was accepted.');
    }
    $testDb->commit();

    $testDb->beginTransaction();
    $logoutSession = create_account_session($testDb, $account['id']);
    $testDb->commit();
    if (cleanup_account_sessions($testDb) !== 2
        || (int)$testDb->query('SELECT COUNT(*) FROM zyrion_account_sessions')->fetchColumn() !== 1) {
        throw new RuntimeException('Session cleanup did not preserve the live session.');
    }
    $testDb->beginTransaction();
    if (revoke_account_session($testDb, $logoutSession['token'], str_repeat('0', 64))
        || !revoke_account_session($testDb, $logoutSession['token'], $logoutSession['csrf'])
        || authorize_account_session($testDb, $logoutSession['token'], $logoutSession['csrf']) !== null) {
        throw new RuntimeException('Session revocation failed.');
    }
    $testDb->commit();

    $testDb->beginTransaction();
    $rolledBack = create_account_session($testDb, $account['id']);
    $testDb->rollBack();
    $testDb->beginTransaction();
    if (authorize_account_session($testDb, $rolledBack['token'], $rolledBack['csrf']) !== null) {
        throw new RuntimeException('A rolled-back session was accepted.');
    }
    $testDb->commit();

    $testDb->beginTransaction();
    $disposable = create_account($testDb, 'Disposable', 'disposable@example.test', 'test-password-12');
    $disposableSession = create_account_session($testDb, $disposable['id']);
    $testDb->commit();
    $deleteAccount = $testDb->prepare('DELETE FROM zyrion_accounts WHERE id = ?');
    $deleteAccount->execute([$disposable['id']]);
    $testDb->beginTransaction();
    if (authorize_account_session($testDb, $disposableSession['token'], $disposableSession['csrf']) !== null
        || (int)$testDb->query('SELECT COUNT(*) FROM zyrion_account_sessions')->fetchColumn() !== 0) {
        throw new RuntimeException('Account deletion did not cascade to sessions.');
    }
    $testDb->commit();

    $previousIgnoreArgs = ini_set('zend.exception_ignore_args', '0');
    if ($previousIgnoreArgs === false) throw new RuntimeException('Could not enable exception trace arguments.');
    $testDb->beginTransaction();
    try {
        $missingId = '18446744073709551615';
        create_account_session($testDb, $missingId);
        throw new RuntimeException('A session for a missing account was accepted.');
    } catch (PDOException $error) {
        if ($error->getCode() !== '23000') throw $error;
        $trace = json_encode($error->getTrace(), JSON_PARTIAL_OUTPUT_ON_ERROR);
        if ($trace === false || str_contains($trace, $missingId)) {
            throw new RuntimeException('An exception trace exposed session data.');
        }
    } finally {
        $testDb->rollBack();
        ini_set('zend.exception_ignore_args', $previousIgnoreArgs);
    }

    echo "PASS: concurrent login limits and account sessions\n";
} finally {
    foreach ([$testDb ?? null, $secondDb ?? null] as $connection) {
        if ($connection instanceof PDO && $connection->inTransaction()) $connection->rollBack();
    }
    if ($created) $db->exec("DROP DATABASE `$database`");
}
