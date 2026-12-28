<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../api/lib/database.php';
require __DIR__ . '/../api/lib/login.php';
require __DIR__ . '/../api/lib/account-settings.php';
require __DIR__ . '/../api/lib/campaign-archive.php';
require __DIR__ . '/../api/lib/reward-rules-archive.php';
require __DIR__ . '/../api/lib/run-reconciliation.php';
require __DIR__ . '/../api/lib/account-runs.php';
require __DIR__ . '/../api/lib/password-resets.php';
require __DIR__ . '/../api/lib/password-reset-limits.php';
require __DIR__ . '/../api/lib/password-recovery.php';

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

if (isset($argv[1]) && $argv[1] === '--reset-rate-worker') {
    if ($argc !== 6) throw new InvalidArgumentException('Invalid reset limit worker arguments.');
    $workerConfig = require $argv[2];
    if (!is_array($workerConfig) || ($workerConfig['database'] ?? null) !== 'zyrion_test'
        || ($workerConfig['host'] ?? null) !== '127.0.0.1'
        || !preg_match('/\Azyrion_test_[a-f0-9]{24}\z/', $argv[3])
        || !in_array($argv[4], ['account', 'ip'], true) || !ctype_digit($argv[5])) {
        throw new InvalidArgumentException('Invalid isolated test configuration.');
    }
    $workerConfig['database'] = $argv[3];
    $workerDb = open_database($workerConfig);
    $email = $argv[4] === 'account' ? 'race@example.test' : 'race' . $argv[5] . '@example.test';
    $workerDb->beginTransaction();
    $ip = $argv[4] === 'account' ? '198.51.100.' . (100 + (int)$argv[5]) : '192.0.2.121';
    $outcome = record_password_reset_request($workerDb, $email, $ip, str_repeat('k', 32));
    $workerDb->commit();
    echo $outcome['status'];
    exit;
}

$settingsOnly = $argc === 3 && $argv[2] === '--settings-only';
if (($argc !== 2 && !$settingsOnly) || !is_file($argv[1])) {
    fwrite(STDERR, "Usage: php scripts/test-backend-integration.php <private-config.php> [--settings-only]\n");
    exit(1);
}
$config = require $argv[1];
if (!is_array($config) || ($config['database'] ?? null) !== 'zyrion_test'
    || ($config['host'] ?? null) !== '127.0.0.1') {
    throw new RuntimeException('Concurrency testing requires the isolated local zyrion_test database.');
}
if (open_campaign_archive_database([], dirname(__DIR__)) !== null) {
    throw new RuntimeException('An unconfigured campaign archive was enabled.');
}
try {
    open_campaign_archive_database(
        ['campaign_archive_config' => __DIR__ . '/../api/database-config.example.php'],
        __DIR__ . '/../api'
    );
    throw new RuntimeException('A public campaign archive configuration was accepted.');
} catch (RuntimeException $error) {
    if ($error->getMessage() !== 'Campaign archive configuration must be outside the web root.') throw $error;
}
$archiveConnection = open_campaign_archive_database(['campaign_archive_config' => $argv[1]], dirname(__DIR__));
if ($archiveConnection === null || $archiveConnection->query('SELECT DATABASE()')->fetchColumn() !== 'zyrion_test') {
    throw new RuntimeException('Private campaign archive configuration failed.');
}

function run_login_workers(string $configPath, string $database, string $scenario, int $count, string $worker = '--worker'): array
{
    $workers = [];
    $startFailure = false;
    for ($index = 0; $index < $count; $index++) {
        $process = proc_open(
            [PHP_BINARY, __FILE__, $worker, $configPath, $database, $scenario, (string)$index],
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
        if ($exitCode !== 0 || !in_array($output, ['invalid', 'allowed', 'rate_limited'], true)) {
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
    foreach (['001-accounts.sql', '002-login-rate-limits.sql', '003-account-sessions.sql',
        '004-campaign-archive.sql', '005-reward-rules-archive.sql', '006-password-resets.sql',
        '007-password-reset-rate-limits.sql', '008-account-settings.sql', '009-account-progress.sql',
        '010-account-difficulties.sql', '011-account-levels.sql', '012-account-runs.sql', '013-account-equipment.sql'] as $file) {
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
    $otherDevice = create_account_session($testDb, $account['id']);
    $testDb->commit();
    $settings = ['language' => 'hu-HU', 'audio' => ['enabled' => false, 'musicVolume' => 0.0, 'effectsVolume' => 0.6]];
    $testDb->beginTransaction();
    if (read_account_settings($testDb, $session['token'], str_repeat('0', 64)) !== ['status' => 'unauthorized']
        || write_account_settings($testDb, $session['token'], str_repeat('0', 64), null, $settings) !== ['status' => 'unauthorized']
        || read_account_settings($testDb, $session['token'], $rotatedCsrf)
            !== ['status' => 'ok', 'revision' => null, 'settings' => null]) {
        throw new RuntimeException('Account settings authorization or empty state failed.');
    }
    $createdSettings = write_account_settings($testDb, $session['token'], $rotatedCsrf, null, $settings);
    $testDb->commit();
    if ($createdSettings['status'] !== 'ok') throw new RuntimeException('Account settings creation failed.');
    $secondDb->beginTransaction();
    $loadedSettings = read_account_settings($secondDb, $otherDevice['token'], $otherDevice['csrf']);
    $secondDb->commit();
    if ($loadedSettings['status'] !== 'ok' || $loadedSettings['revision'] !== $createdSettings['revision']
        || $loadedSettings['settings'] !== $settings) {
        throw new RuntimeException('Account settings were not restored on another session.');
    }
    $changedSettings = ['language' => 'de-DE', 'audio' => ['enabled' => true, 'musicVolume' => 0.3, 'effectsVolume' => 1.0]];
    $secondDb->beginTransaction();
    $updatedSettings = write_account_settings($secondDb, $otherDevice['token'], $otherDevice['csrf'], $createdSettings['revision'], $changedSettings);
    $secondDb->commit();
    $testDb->beginTransaction();
    $stale = write_account_settings($testDb, $session['token'], $rotatedCsrf, $createdSettings['revision'], $settings);
    $noBase = write_account_settings($testDb, $session['token'], $rotatedCsrf, null, $settings);
    $current = read_account_settings($testDb, $session['token'], $rotatedCsrf);
    $testDb->commit();
    if ($updatedSettings['status'] !== 'ok' || $updatedSettings['revision'] === $createdSettings['revision']
        || $stale !== ['status' => 'conflict', 'revision' => $updatedSettings['revision']]
        || $noBase !== $stale || $current['settings'] !== $changedSettings) {
        throw new RuntimeException('Account settings conflict handling failed.');
    }
    foreach ([
        ['language' => 'en-US', 'audio' => ['enabled' => true, 'musicVolume' => 1.1, 'effectsVolume' => 0]],
        ['language' => 'en', 'audio' => ['enabled' => true, 'musicVolume' => 0, 'effectsVolume' => 0]],
        ['language' => 'en-US', 'audio' => ['enabled' => true, 'musicVolume' => 0]],
    ] as $invalidSettings) {
        try {
            validate_account_settings($invalidSettings);
            throw new RuntimeException('Invalid account settings were accepted.');
        } catch (InvalidArgumentException $error) {
            if (!str_starts_with($error->getMessage(), 'Invalid account')) throw $error;
        }
    }
    $testDb->beginTransaction();
    $rolledBackSettings = write_account_settings($testDb, $session['token'], $rotatedCsrf, $updatedSettings['revision'], $settings);
    $testDb->rollBack();
    $testDb->beginTransaction();
    $current = read_account_settings($testDb, $session['token'], $rotatedCsrf);
    $testDb->commit();
    if ($rolledBackSettings['status'] !== 'ok' || $current['revision'] !== $updatedSettings['revision']
        || $current['settings'] !== $changedSettings) {
        throw new RuntimeException('Rolled-back account settings were retained.');
    }
    $testDb->beginTransaction();
    write_account_settings($testDb, $session['token'], $rotatedCsrf, $updatedSettings['revision'], $settings);
    $secondDb->beginTransaction();
    try {
        write_account_settings($secondDb, $otherDevice['token'], $otherDevice['csrf'], $updatedSettings['revision'], $changedSettings);
        throw new RuntimeException('Account settings lock did not protect concurrent sessions.');
    } catch (PDOException $error) {
        if (($error->errorInfo[1] ?? null) !== 1205) throw $error;
    } finally {
        $secondDb->rollBack();
        $testDb->rollBack();
    }
    $testDb->beginTransaction();
    $separateAccount = create_account($testDb, 'SettingsPilot', 'settings@example.test', 'test-password-12');
    $separateSession = create_account_session($testDb, $separateAccount['id']);
    $separateRead = read_account_settings($testDb, $separateSession['token'], $separateSession['csrf']);
    $crossAccount = write_account_settings($testDb, $separateSession['token'], $separateSession['csrf'], $updatedSettings['revision'], $settings);
    if ($separateRead !== ['status' => 'ok', 'revision' => null, 'settings' => null]
        || $crossAccount !== ['status' => 'conflict', 'revision' => null]) {
        throw new RuntimeException('Account settings were visible across accounts.');
    }
    if (write_account_settings($testDb, $separateSession['token'], $separateSession['csrf'], null, $settings)['status'] !== 'ok') {
        throw new RuntimeException('Could not save separate account settings.');
    }
    $deleteSeparate = $testDb->prepare('DELETE FROM zyrion_accounts WHERE id = ?');
    $deleteSeparate->execute([$separateAccount['id']]);
    if ((int)$testDb->query('SELECT COUNT(*) FROM zyrion_account_settings')->fetchColumn() !== 1) {
        throw new RuntimeException('Account deletion did not remove its settings.');
    }
    if (!revoke_account_session($testDb, $otherDevice['token'], $otherDevice['csrf'])) {
        throw new RuntimeException('Could not revoke the second settings session.');
    }
    $testDb->commit();

    if ($settingsOnly) {
        echo "PASS: account settings authorization, persistence, conflicts, validation and locking\n";
        return;
    }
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
    if (write_account_settings($testDb, $disposableSession['token'], $disposableSession['csrf'], null, $settings)['status'] !== 'ok') {
        throw new RuntimeException('Could not save disposable account settings.');
    }
    $testDb->commit();
    $deleteAccount = $testDb->prepare('DELETE FROM zyrion_accounts WHERE id = ?');
    $deleteAccount->execute([$disposable['id']]);
    $testDb->beginTransaction();
    if (authorize_account_session($testDb, $disposableSession['token'], $disposableSession['csrf']) !== null
        || (int)$testDb->query('SELECT COUNT(*) FROM zyrion_account_sessions')->fetchColumn() !== 0
        || (int)$testDb->query('SELECT COUNT(*) FROM zyrion_account_settings')->fetchColumn() !== 1) {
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

    $dummyHash = hash_account_password('dummy-test-password');
    $rateKey = str_repeat('k', 32);
    $loginIp = '192.0.2.120';
    if (login_account($testDb, 'Pilot', 'wrong-password', $loginIp, $dummyHash, $rateKey, true) !== ['status' => 'invalid']
        || (int)$testDb->query('SELECT COUNT(*) FROM zyrion_account_sessions')->fetchColumn() !== 0) {
        throw new RuntimeException('An invalid login created a session.');
    }
    for ($attempt = 0; $attempt < 5; $attempt++) {
        login_account($testDb, 'BlockedPilot', 'wrong-password', '192.0.2.121', $dummyHash, $rateKey, true);
    }
    $blockedLogin = login_account($testDb, 'BlockedPilot', 'wrong-password', '192.0.2.121', $dummyHash, $rateKey, true);
    if ($blockedLogin['status'] !== 'rate_limited'
        || (int)$testDb->query('SELECT COUNT(*) FROM zyrion_account_sessions')->fetchColumn() !== 0) {
        throw new RuntimeException('A rate-limited login created a session.');
    }

    $testDb->exec('RENAME TABLE zyrion_account_sessions TO zyrion_session_test_unavailable');
    try {
        try {
            login_account($testDb, 'Pilot', 'test-password-12', $loginIp, $dummyHash, $rateKey, true);
            throw new RuntimeException('Login succeeded without session storage.');
        } catch (PDOException $error) {
            if (($error->errorInfo[1] ?? null) !== 1146 || $testDb->inTransaction()) throw $error;
        }
    } finally {
        $testDb->exec('RENAME TABLE zyrion_session_test_unavailable TO zyrion_account_sessions');
    }
    $accountKey = hash_hmac('sha256', "account\0pilot", $rateKey, true);
    $failures = $testDb->prepare('SELECT failures FROM zyrion_login_rate_limits WHERE scope = 0 AND subject_key = ?');
    $failures->execute([$accountKey]);
    if ((int)$failures->fetchColumn() !== 1) {
        throw new RuntimeException('Session creation failure did not roll back login state.');
    }

    $login = login_account($testDb, 'Pilot', 'test-password-12', $loginIp, $dummyHash, $rateKey, true);
    if ($login['status'] !== 'success' || $login['account'] !== $account || !isset($login['session'])) {
        throw new RuntimeException('Successful login did not create a session.');
    }
    $testDb->beginTransaction();
    if (authorize_account_session($testDb, $login['session']['token'], $login['session']['csrf']) !== $account
        || !revoke_account_session($testDb, $login['session']['token'], $login['session']['csrf'])) {
        throw new RuntimeException('Login session could not be authorized and revoked.');
    }
    $testDb->commit();

    $testDb->beginTransaction();
    $resetAccount = create_account($testDb, 'ResetPilot', 'reset@example.test', 'old-password-12');
    $resetSession = create_account_session($testDb, $resetAccount['id']);
    $token = create_password_reset($testDb, $resetAccount['id']);
    $testDb->commit();
    $storedToken = $testDb->query('SELECT token_hash FROM zyrion_password_resets')->fetchColumn();
    $secondsLeft = (int)$testDb->query('SELECT expires_at - UNIX_TIMESTAMP() FROM zyrion_password_resets')->fetchColumn();
    if (!is_string($storedToken) || !hash_equals(hash('sha256', $token, true), $storedToken)
        || str_contains($storedToken, $token) || $secondsLeft < 3570 || $secondsLeft > 3600) {
        throw new RuntimeException('Password reset token hashing or 60-minute expiry is incorrect.');
    }
    $testDb->beginTransaction();
    $replacement = create_password_reset($testDb, $resetAccount['id']);
    if (consume_password_reset($testDb, $token, 'new-password-12')) {
        throw new RuntimeException('A replaced password reset token was accepted.');
    }
    $testDb->rollBack();
    $testDb->beginTransaction();
    if (consume_password_reset($testDb, $replacement, 'new-password-12')
        || !consume_password_reset($testDb, $token, 'new-password-12')) {
        throw new RuntimeException('Password reset token rotation or rollback failed.');
    }
    $testDb->rollBack();
    $testDb->beginTransaction();
    if (authorize_account_session($testDb, $resetSession['token'], $resetSession['csrf']) === null) {
        throw new RuntimeException('Rolled-back reset revoked an existing session.');
    }
    $expiry = $testDb->prepare('UPDATE zyrion_password_resets SET expires_at = UNIX_TIMESTAMP() WHERE account_id = ?');
    $expiry->execute([$resetAccount['id']]);
    if (consume_password_reset($testDb, $token, 'new-password-12')) {
        throw new RuntimeException('An expired reset token was accepted.');
    }
    $testDb->rollBack();
    $testDb->beginTransaction();
    try {
        consume_password_reset($testDb, $token, 'short');
        throw new RuntimeException('An invalid reset password was accepted.');
    } catch (InvalidArgumentException $error) {
        if ($error->getMessage() !== 'invalid_password') throw $error;
    }
    if (!consume_password_reset($testDb, $token, 'new-password-12')
        || consume_password_reset($testDb, $token, 'new-password-12')
        || consume_password_reset($testDb, str_repeat('0', 64), 'new-password-12')
        || authorize_account_session($testDb, $resetSession['token'], $resetSession['csrf']) !== null) {
        throw new RuntimeException('Password reset did not consume the token and revoke sessions.');
    }
    $testDb->commit();
    if (authenticate_account($testDb, 'ResetPilot', 'old-password-12', $dummyHash) !== null
        || authenticate_account($testDb, 'ResetPilot', 'new-password-12', $dummyHash) !== $resetAccount) {
        throw new RuntimeException('Password reset did not update the account password.');
    }
    $testDb->beginTransaction();
    $lock = $testDb->prepare('SELECT id FROM zyrion_accounts WHERE id = ? FOR UPDATE');
    $lock->execute([$resetAccount['id']]);
    $otherDb = open_database(array_replace($config, ['database' => $database]));
    $otherDb->exec('SET innodb_lock_wait_timeout = 1');
    $otherDb->beginTransaction();
    try {
        authenticate_account($otherDb, 'ResetPilot', 'new-password-12', $dummyHash, true);
        throw new RuntimeException('Locked authentication did not wait for the account row.');
    } catch (PDOException $error) {
        if (($error->errorInfo[1] ?? null) !== 1205) throw $error;
    } finally {
        $otherDb->rollBack();
        $testDb->rollBack();
    }
    $testDb->beginTransaction();
    create_password_reset($testDb, $resetAccount['id']);
    $deleteAccount = $testDb->prepare('DELETE FROM zyrion_accounts WHERE id = ?');
    $deleteAccount->execute([$resetAccount['id']]);
    $remainingReset = $testDb->prepare('SELECT COUNT(*) FROM zyrion_password_resets WHERE account_id = ?');
    $remainingReset->execute([$resetAccount['id']]);
    if ((int)$remainingReset->fetchColumn() !== 0) {
        throw new RuntimeException('Deleting an account did not remove its reset token.');
    }
    $testDb->commit();
    $resetRateKey = str_repeat('k', 32);
    $resetResults = run_login_workers($argv[1], $database, 'account', 8, '--reset-rate-worker');
    if (($resetResults['allowed'] ?? 0) !== 5 || ($resetResults['rate_limited'] ?? 0) !== 3) {
        throw new RuntimeException('Concurrent password reset account limit was exceeded.');
    }
    for ($index = 0; $index < 26; $index++) {
        $testDb->beginTransaction();
        $outcome = record_password_reset_request($testDb, 'seed' . $index . '@example.test', '192.0.2.121', $resetRateKey);
        $testDb->commit();
        if ($outcome['status'] !== 'allowed') throw new RuntimeException('Reset IP limit blocked too early.');
    }
    $resetIpResults = run_login_workers($argv[1], $database, 'ip', 8, '--reset-rate-worker');
    if (($resetIpResults['allowed'] ?? 0) !== 4 || ($resetIpResults['rate_limited'] ?? 0) !== 4) {
        throw new RuntimeException('Concurrent password reset IP limit was exceeded.');
    }
    for ($index = 0; $index < 30; $index++) {
        $testDb->beginTransaction();
        $ip = $index % 2 === 0 ? '192.0.2.122' : '::ffff:192.0.2.122';
        $outcome = record_password_reset_request($testDb, 'ip' . $index . '@example.test', $ip, $resetRateKey);
        $testDb->commit();
        if ($outcome['status'] !== 'allowed') throw new RuntimeException('Reset IP limit blocked too early.');
    }
    $testDb->beginTransaction();
    $outcome = record_password_reset_request($testDb, 'another@example.test', '192.0.2.122', $resetRateKey);
    $testDb->commit();
    if ($outcome['status'] !== 'rate_limited' || $outcome['retry_after'] < 1 || $outcome['retry_after'] > 900) {
        throw new RuntimeException('Reset IP limit did not block the 31st request.');
    }
    $blockedEmailHash = hash_hmac('sha256', "reset-email\0another@example.test", $resetRateKey, true);
    $blockedEmail = $testDb->prepare(
        'SELECT COUNT(*) FROM zyrion_password_reset_rate_limits WHERE scope = 0 AND subject_key = ?'
    );
    $blockedEmail->execute([$blockedEmailHash]);
    if ((int)$blockedEmail->fetchColumn() !== 0) {
        throw new RuntimeException('A blocked IP created an unnecessary email limit row.');
    }
    $emailHash = hash_hmac('sha256', "reset-email\0race@example.test", $resetRateKey, true);
    $selectResetLimit = $testDb->prepare(
        'SELECT requests, expires_at FROM zyrion_password_reset_rate_limits WHERE scope = 0 AND subject_key = ?'
    );
    $selectResetLimit->execute([$emailHash]);
    $beforeLimit = $selectResetLimit->fetch();
    $testDb->beginTransaction();
    $outcome = record_password_reset_request($testDb, 'RACE@EXAMPLE.TEST', '198.51.100.1', $resetRateKey);
    $testDb->commit();
    $selectResetLimit->execute([$emailHash]);
    if ($outcome['status'] !== 'rate_limited' || $selectResetLimit->fetch() !== $beforeLimit) {
        throw new RuntimeException('Case-insensitive reset limit did not preserve its fixed window.');
    }
    $expireResetLimit = $testDb->prepare(
        'UPDATE zyrion_password_reset_rate_limits SET expires_at = 0 WHERE scope = 0 AND subject_key = ?'
    );
    $expireResetLimit->execute([$emailHash]);
    $testDb->beginTransaction();
    $outcome = record_password_reset_request($testDb, 'race@example.test', '198.51.100.1', $resetRateKey);
    $testDb->commit();
    if ($outcome['status'] !== 'allowed') throw new RuntimeException('Expired reset limit was not renewed.');
    $expireResetLimit->execute([$emailHash]);
    purge_password_reset_limits($testDb);
    $selectResetLimit->execute([$emailHash]);
    if ($selectResetLimit->fetch() !== false) throw new RuntimeException('Expired reset limit was not purged.');
    $testDb->beginTransaction();
    record_password_reset_request($testDb, 'rollback@example.test', '203.0.113.1', $resetRateKey);
    $testDb->rollBack();
    $rollbackHash = hash_hmac('sha256', "reset-email\0rollback@example.test", $resetRateKey, true);
    $selectResetLimit->execute([$rollbackHash]);
    if ($selectResetLimit->fetch() !== false) throw new RuntimeException('Rolled-back reset limit persisted.');

    $testDb->beginTransaction();
    $recoveryAccount = create_account($testDb, 'RecoverPilot', 'Recover@example.test', 'old-password-12');
    $testDb->commit();
    $recoveryIp = '203.0.113.5';
    if (prepare_password_recovery($testDb, 'missing@example.test', $recoveryIp, $resetRateKey) !== null
        || prepare_password_recovery($testDb, 'invalid', $recoveryIp, $resetRateKey) !== null) {
        throw new RuntimeException('Unknown or invalid recovery address produced delivery details.');
    }
    for ($index = 0; $index < 5; $index++) {
        $delivery = prepare_password_recovery($testDb, 'RECOVER@EXAMPLE.TEST', $recoveryIp, $resetRateKey);
        if ($delivery === null || $delivery['email'] !== 'Recover@example.test'
            || !preg_match('/\A[0-9a-f]{64}\z/', $delivery['token']) || $testDb->inTransaction()) {
            throw new RuntimeException('Recovery request did not commit private delivery details.');
        }
    }
    $selectRecoveryToken = $testDb->prepare('SELECT token_hash FROM zyrion_password_resets WHERE account_id = ?');
    $selectRecoveryToken->execute([$recoveryAccount['id']]);
    $lastRecoveryHash = $selectRecoveryToken->fetchColumn();
    if (!is_string($lastRecoveryHash) || !hash_equals(hash('sha256', $delivery['token'], true), $lastRecoveryHash)
        || prepare_password_recovery($testDb, 'recover@example.test', $recoveryIp, $resetRateKey) !== null) {
        throw new RuntimeException('Recovery token or account limit was not enforced.');
    }
    $selectRecoveryToken->execute([$recoveryAccount['id']]);
    if ($selectRecoveryToken->fetchColumn() !== $lastRecoveryHash) {
        throw new RuntimeException('A blocked recovery request rotated the token.');
    }
    $recoveryIpHash = hash_hmac('sha256', "reset-ip\0" . inet_pton($recoveryIp), $resetRateKey, true);
    $selectRecoveryIp = $testDb->prepare(
        'SELECT requests FROM zyrion_password_reset_rate_limits WHERE scope = 1 AND subject_key = ?'
    );
    $selectRecoveryIp->execute([$recoveryIpHash]);
    if ((int)$selectRecoveryIp->fetchColumn() !== 8) {
        throw new RuntimeException('Unknown and blocked recovery requests were not counted.');
    }
    $testDb->exec('RENAME TABLE zyrion_password_resets TO zyrion_reset_test_unavailable');
    try {
        try {
            prepare_password_recovery($testDb, 'Recover@example.test', '203.0.113.6', str_repeat('z', 32));
            throw new RuntimeException('Recovery succeeded without reset storage.');
        } catch (PDOException $error) {
            if (($error->errorInfo[1] ?? null) !== 1146 || $testDb->inTransaction()) throw $error;
        }
    } finally {
        $testDb->exec('RENAME TABLE zyrion_reset_test_unavailable TO zyrion_password_resets');
    }
    $failedRecoveryHash = hash_hmac('sha256', "reset-email\0recover@example.test", str_repeat('z', 32), true);
    $selectResetLimit->execute([$failedRecoveryHash]);
    if ($selectResetLimit->fetch() !== false) throw new RuntimeException('Failed recovery did not roll back its limit.');

    $rules = file_get_contents(__DIR__ . '/../public/reward-rules.json');
    if ($rules === false) throw new RuntimeException('Could not read the generated reward rules.');
    $rulesHash = 'sha256:' . hash('sha256', $rules);
    try {
        archive_reward_rules($testDb, $rules);
        throw new RuntimeException('Reward rules archival without a transaction was accepted.');
    } catch (LogicException $error) {
        if ($error->getMessage() !== 'Reward rules archival requires a transaction.') throw $error;
    }
    $testDb->beginTransaction();
    if (archive_reward_rules($testDb, $rules) !== $rulesHash) {
        throw new RuntimeException('Reward rules archival returned the wrong hash.');
    }
    $testDb->rollBack();
    if (archived_reward_rules($testDb, $rulesHash) !== null) {
        throw new RuntimeException('Rolled-back reward rules were archived.');
    }
    $testDb->beginTransaction();
    $rulesObject = json_decode($rules, false, 32, JSON_THROW_ON_ERROR);
    $rulesObject->repeatCreditPercent = ($rulesObject->repeatCreditPercent + 1) % 101;
    $changedRules = json_encode($rulesObject, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES) . "\n";
    if (archive_reward_rules($testDb, $rules) !== $rulesHash
        || archive_reward_rules($testDb, $rules) !== $rulesHash
        || archive_reward_rules($testDb, $changedRules) === $rulesHash) {
        throw new RuntimeException('Reward rules versions were not archived independently.');
    }
    $testDb->commit();
    if (archived_reward_rules($testDb, $rulesHash) !== $rules
        || archived_reward_rules($testDb, 'sha256:' . str_repeat('0', 64)) !== null
        || (int)$testDb->query('SELECT COUNT(*) FROM zyrion_reward_rules_archive')->fetchColumn() !== 2) {
        throw new RuntimeException('Archived reward rules were not preserved exactly.');
    }
    $rulesObject->repeatXpPercent = -1;
    $invalidPercent = json_encode($rulesObject, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES) . "\n";
    foreach ([
        str_replace('"version":2', '"version":3', $rules),
        str_replace('"version":2', '"version":2,"version":2', $rules),
        $invalidPercent,
    ] as $invalidRules) {
        try {
            validate_reward_rules($invalidRules);
            throw new RuntimeException('Invalid reward rules were accepted.');
        } catch (InvalidArgumentException $error) {
            // Expected.
        }
    }
    $testDb->beginTransaction();
    $testDb->exec("UPDATE zyrion_reward_rules_archive SET rules_json = 'corrupt'");
    try {
        archived_reward_rules($testDb, $rulesHash);
        throw new RuntimeException('Corrupt archived reward rules were accepted.');
    } catch (RuntimeException $error) {
        if ($error->getMessage() !== 'Archived reward rules do not match their hash.') throw $error;
    } finally {
        $testDb->rollBack();
    }

    $campaign = file_get_contents(__DIR__ . '/../public/levels.json');
    if ($campaign === false) throw new RuntimeException('Could not read the test campaign.');
    $campaignMeta = json_decode($campaign, true, 512, JSON_THROW_ON_ERROR)['meta'];
    $campaignHash = $campaignMeta['contentHash'];
    $levelsJson = validate_versioned_campaign($campaign);
    try {
        archive_campaign($testDb, $campaign);
        throw new RuntimeException('Campaign archival without a transaction was accepted.');
    } catch (LogicException $error) {
        if ($error->getMessage() !== 'Campaign archival requires a transaction.') throw $error;
    }

    $testDb->beginTransaction();
    if (archive_campaign($testDb, $campaign) !== $campaignHash) {
        throw new RuntimeException('Campaign archival returned the wrong hash.');
    }
    $testDb->rollBack();
    if (archived_campaign_levels($testDb, $campaignHash) !== null) {
        throw new RuntimeException('A rolled-back campaign was archived.');
    }

    $testDb->beginTransaction();
    $campaignMeta['editorVersion'] = 'archive-test';
    $metadataChange = '{"meta":' . json_encode($campaignMeta, JSON_THROW_ON_ERROR) . ',"levels":'
        . json_object_values(ltrim($campaign, " \t\r\n"))[':levels'] . '}';
    $canonicalCampaign = '{"meta":' . json_encode($campaignMeta, JSON_THROW_ON_ERROR) . ',"levels":' . $levelsJson . '}';
    $legacyInsert = $testDb->prepare('INSERT INTO zyrion_campaign_archive (content_hash, levels_json) VALUES (?, ?)');
    $legacyInsert->execute([hex2bin(substr($campaignHash, 7)), $levelsJson]);
    if (archive_campaign($testDb, $campaign) !== $campaignHash
        || archive_campaign($testDb, $metadataChange) !== $campaignHash
        || archive_campaign($testDb, $canonicalCampaign) !== $campaignHash) {
        throw new RuntimeException('Identical campaign levels did not share an archive entry.');
    }
    $testDb->commit();
    if (archived_campaign_levels($testDb, $campaignHash) !== $levelsJson
        || archived_campaign_levels($testDb, 'sha256:' . str_repeat('0', 64)) !== null
        || (int)$testDb->query('SELECT COUNT(*) FROM zyrion_campaign_archive')->fetchColumn() !== 1) {
        throw new RuntimeException('Archived campaign levels were not preserved exactly.');
    }
    $level = json_decode($levelsJson, true, 512, JSON_THROW_ON_ERROR)[0];
    $scout = 'enemy:' . $level['waves'][0]['id'] . ':0';
    $fighter = 'enemy:' . $level['waves'][2]['id'] . ':0';
    $gate = 'gate:' . $level['gates'][0]['id'];
    $total = 1 + count($level['gates']);
    foreach ($level['waves'] as $wave) $total += $wave['count'];
    try {
        reconcile_run_rewards($testDb, $campaignHash, $rulesHash, 1, 'easy', [], [], false);
        throw new RuntimeException('Reconciliation without a transaction was accepted.');
    } catch (LogicException $error) {
        if ($error->getMessage() !== 'Run reconciliation requires a transaction.') throw $error;
    }
    $testDb->beginTransaction();
    $result = reconcile_run_rewards(
        $testDb, $campaignHash, $rulesHash, 1, 'normal', [$scout, $fighter, $gate], [$scout], false
    );
    if ($result !== [
        'status' => 'ready', 'credits' => 60, 'xp' => 60,
        'claims' => [$scout, $fighter, $gate], 'defeated' => 3, 'total' => $total,
    ]) {
        throw new RuntimeException('Server reconciliation disagrees with the current reward rules.');
    }
    $completed = reconcile_run_rewards($testDb, $campaignHash, $rulesHash, 1, 'normal', ['boss'], [$scout], true);
    if ($completed['credits'] !== 0 || $completed['xp'] !== 0 || $completed['claims'] !== [$scout]) {
        throw new RuntimeException('A completed level awarded or claimed rewards.');
    }
    $newRulesHash = 'sha256:' . hash('sha256', $changedRules);
    $historic = reconcile_run_rewards($testDb, $campaignHash, $rulesHash, 1, 'normal', ['boss'], ['boss'], false);
    $changed = reconcile_run_rewards($testDb, $campaignHash, $newRulesHash, 1, 'normal', ['boss'], ['boss'], false);
    if ($historic['credits'] !== 60 || $changed['credits'] !== 61 || $changed['xp'] !== 60) {
        throw new RuntimeException('Reconciliation did not use the requested historical rule version.');
    }
    if (reconcile_run_rewards($testDb, $campaignHash, 'sha256:' . str_repeat('0', 64), 1, 'easy', [], [], false)
        !== ['status' => 'unknown_version']
        || reconcile_run_rewards($testDb, 'sha256:' . str_repeat('0', 64), $rulesHash, 1, 'easy', [], [], false)
        !== ['status' => 'unknown_version']) {
        throw new RuntimeException('An unknown campaign or rule version was not left pending.');
    }
    foreach ([[$scout, $scout], ['enemy:not-scheduled:0'], ['enemy:' . $level['waves'][0]['id'] . ':999']] as $invalid) {
        try {
            reconcile_run_rewards($testDb, $campaignHash, $rulesHash, 1, 'easy', $invalid, [], false);
            throw new RuntimeException('Invalid defeated target was accepted.');
        } catch (InvalidArgumentException $error) {
            if ($error->getMessage() !== 'Invalid defeated target.') throw $error;
        }
    }
    try {
        reconcile_run_rewards($testDb, $campaignHash, $rulesHash, 1, 'easy', [], ['1'], false);
        throw new RuntimeException('Invalid server reward claims were accepted.');
    } catch (InvalidArgumentException $error) {
        if ($error->getMessage() !== 'Invalid server reward claims.') throw $error;
    }
    $testDb->rollBack();
    $currentRules = json_decode($rules, false, 32, JSON_THROW_ON_ERROR);
    $testDb->beginTransaction();
    $runAccount = create_account($testDb, 'RunPilot', 'run@example.test', 'test-password-12');
    $otherRunAccount = create_account($testDb, 'RunOther', 'runother@example.test', 'test-password-12');
    $testDb->commit();
    $run = [
        'id' => '00000000-0000-4000-8000-000000000001',
        'campaignHash' => $campaignHash,
        'rulesHash' => $rulesHash,
        'difficulty' => 'easy',
        'level' => 1,
        'score' => 100,
        'won' => false,
        'defeatedTargets' => [$scout],
    ];
    try {
        submit_account_run($testDb, $runAccount['id'], $run);
        throw new RuntimeException('An account run without a transaction was accepted.');
    } catch (LogicException $error) {
        if ($error->getMessage() !== 'Account progression requires a transaction.') throw $error;
    }
    $testDb->beginTransaction();
    $unknown = $run;
    $unknown['rulesHash'] = 'sha256:' . str_repeat('0', 64);
    if (submit_account_run($testDb, $runAccount['id'], $unknown) !== ['status' => 'unknown_version']) {
        throw new RuntimeException('An unknown account run version was not left pending.');
    }
    $testDb->commit();
    if ((int)$testDb->query('SELECT COUNT(*) FROM zyrion_account_economy')->fetchColumn() !== 0) {
        throw new RuntimeException('An unknown account run initialized progression.');
    }
    $testDb->beginTransaction();
    $first = submit_account_run($testDb, $runAccount['id'], $run);
    if ($first !== submit_account_run($testDb, $runAccount['id'], $run)) {
        throw new RuntimeException('An account run retry was not idempotent.');
    }
    $secondDb->beginTransaction();
    try {
        submit_account_run($secondDb, $runAccount['id'], $run);
        throw new RuntimeException('Concurrent account runs did not wait for the account lock.');
    } catch (PDOException $error) {
        if (($error->errorInfo[1] ?? null) !== 1205) throw $error;
    } finally {
        $secondDb->rollBack();
    }
    $testDb->commit();
    $secondDb->beginTransaction();
    if ($first !== submit_account_run($secondDb, $runAccount['id'], $run)) {
        throw new RuntimeException('A concurrent retry did not return the committed result.');
    }
    $secondDb->commit();
    $base = $currentRules->baseRewards->{$level['waves'][0]['kind']};
    if ($first['credits'] !== $base || $first['xp'] !== $base || $first['official']
        || $first['defeated'] !== 1 || $first['total'] !== $total) {
        throw new RuntimeException('The first account run was not reconciled correctly.');
    }
    $testDb->beginTransaction();
    $delete = $testDb->prepare('DELETE FROM zyrion_account_difficulties WHERE account_id = ? AND difficulty = ?');
    $delete->execute([$runAccount['id'], 'normal']);
    $corruptRun = $run;
    $corruptRun['id'] = '00000000-0000-4000-8000-000000000007';
    try {
        submit_account_run($testDb, $runAccount['id'], $corruptRun);
        throw new RuntimeException('Partial stored account progression was silently repaired.');
    } catch (RuntimeException $error) {
        if ($error->getMessage() !== 'Invalid stored account progression.') throw $error;
    }
    $testDb->rollBack();
    $testDb->beginTransaction();
    $rolledBackRun = $run;
    $rolledBackRun['id'] = '00000000-0000-4000-8000-000000000006';
    submit_account_run($testDb, $runAccount['id'], $rolledBackRun);
    $testDb->rollBack();
    $select = $testDb->prepare('SELECT COUNT(*) FROM zyrion_account_runs WHERE account_id = ? AND run_id = ?');
    $select->execute([$runAccount['id'], $rolledBackRun['id']]);
    if ((int)$select->fetchColumn() !== 0) throw new RuntimeException('A rolled-back account run was retained.');
    $testDb->beginTransaction();
    $conflict = $run;
    $conflict['score']++;
    try {
        submit_account_run($testDb, $runAccount['id'], $conflict);
        throw new RuntimeException('A conflicting account run ID was accepted.');
    } catch (DomainException $error) {
        if ($error->getMessage() !== 'Run ID already belongs to a different result.') throw $error;
    }
    $testDb->rollBack();
    $testDb->beginTransaction();
    $locked = $run;
    $locked['id'] = '00000000-0000-4000-8000-000000000002';
    $locked['level'] = 2;
    $locked['defeatedTargets'] = [];
    try {
        submit_account_run($testDb, $runAccount['id'], $locked);
        throw new RuntimeException('A locked account level was accepted.');
    } catch (DomainException $error) {
        if ($error->getMessage() !== 'Level is not unlocked.') throw $error;
    }
    $testDb->rollBack();
    $testDb->beginTransaction();
    $repeat = $run;
    $repeat['id'] = '00000000-0000-4000-8000-000000000003';
    $partial = submit_account_run($testDb, $runAccount['id'], $repeat);
    if ($partial['credits'] !== intdiv($base * $currentRules->repeatCreditPercent, 100)
        || $partial['xp'] !== intdiv($base * $currentRules->repeatXpPercent, 100)) {
        throw new RuntimeException('A repeat account claim was not reduced.');
    }
    $testDb->commit();
    $testDb->beginTransaction();
    $win = $run;
    $win['id'] = '00000000-0000-4000-8000-000000000004';
    $win['won'] = true;
    $win['defeatedTargets'] = ['boss'];
    $victory = submit_account_run($testDb, $runAccount['id'], $win);
    $testDb->commit();
    if (!$victory['official'] || $victory['credits'] !== $currentRules->baseRewards->boss) {
        throw new RuntimeException('The first account victory was not official.');
    }
    $testDb->beginTransaction();
    $win['id'] = '00000000-0000-4000-8000-000000000005';
    $replay = submit_account_run($testDb, $runAccount['id'], $win);
    $levelTwo = submit_account_run($testDb, $runAccount['id'], $locked);
    $isolated = submit_account_run($testDb, $otherRunAccount['id'], $run);
    $testDb->commit();
    if ($replay['official'] || $replay['credits'] !== 0 || $replay['xp'] !== 0
        || $levelTwo['status'] !== 'saved' || $isolated['credits'] !== $base) {
        throw new RuntimeException('Account replay, progression or isolation failed.');
    }
    $select = $testDb->prepare(
        'SELECT official_run_id FROM zyrion_account_levels WHERE account_id = ? AND difficulty = ? AND level_id = ?'
    );
    $select->execute([$runAccount['id'], 'easy', 1]);
    if ($select->fetchColumn() !== $victory['id']) {
        throw new RuntimeException('A replay changed the official account result.');
    }
    $select = $testDb->prepare('SELECT credits, xp FROM zyrion_account_economy WHERE account_id = ?');
    $select->execute([$runAccount['id']]);
    $balance = $select->fetch(PDO::FETCH_ASSOC);
    if ((int)$balance['credits'] !== $first['credits'] + $partial['credits'] + $victory['credits']
        || (int)$balance['xp'] !== $first['xp'] + $partial['xp'] + $victory['xp']) {
        throw new RuntimeException('Account rewards were not committed exactly once.');
    }
    $delete = $testDb->prepare('DELETE FROM zyrion_accounts WHERE id IN (?, ?)');
    $delete->execute([$runAccount['id'], $otherRunAccount['id']]);
    if ((int)$testDb->query('SELECT COUNT(*) FROM zyrion_account_runs')->fetchColumn() !== 0) {
        throw new RuntimeException('Deleting an account did not remove its runs.');
    }
    try {
        archived_campaign_levels($testDb, 'invalid');
        throw new RuntimeException('An invalid campaign hash was accepted.');
    } catch (InvalidArgumentException $error) {
        if ($error->getMessage() !== 'Invalid campaign hash.') throw $error;
    }
    $changedLevels = preg_replace_callback(
        '/"bossHealth":([0-9]+)/',
        static fn (array $match): string => '"bossHealth":' . ((int)$match[1] + 1),
        $levelsJson,
        1,
        $changes
    );
    if ($changedLevels === null || $changes !== 1) throw new RuntimeException('Could not prepare an updated campaign.');
    $tamperedCampaign = '{"meta":' . json_encode($campaignMeta, JSON_THROW_ON_ERROR)
        . ',"levels":' . $changedLevels . '}';
    $testDb->beginTransaction();
    try {
        archive_campaign($testDb, $tamperedCampaign);
        throw new RuntimeException('A campaign with a mismatched hash was archived.');
    } catch (RuntimeException $error) {
        if (!str_contains($error->getMessage(), 'digest does not match')) throw $error;
    } finally {
        $testDb->rollBack();
    }
    $testDb->beginTransaction();
    $testDb->exec("UPDATE zyrion_campaign_archive SET levels_json = 'corrupt'");
    try {
        archived_campaign_levels($testDb, $campaignHash);
        throw new RuntimeException('Corrupt archived campaign was accepted.');
    } catch (RuntimeException $error) {
        if ($error->getMessage() !== 'Archived campaign content does not match its hash.') throw $error;
    } finally {
        $testDb->rollBack();
    }

    $campaignMeta['contentHash'] = 'sha256:' . hash('sha256', $changedLevels);
    $updatedCampaign = '{"meta":' . json_encode($campaignMeta, JSON_THROW_ON_ERROR)
        . ',"levels":' . $changedLevels . '}';
    $directory = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'zyrion-archive-' . bin2hex(random_bytes(12));
    if (!mkdir($directory, 0700)) throw new RuntimeException('Could not create the campaign test directory.');
    $levelsFile = $directory . DIRECTORY_SEPARATOR . 'levels.json';
    try {
        if (file_put_contents($levelsFile, $campaign) !== strlen($campaign)) {
            throw new RuntimeException('Could not prepare the test campaign file.');
        }
        $baseHash = 'sha256:' . hash('sha256', $campaign);
        try {
            save_campaign_body($levelsFile, $tamperedCampaign, $baseHash, $testDb);
            throw new RuntimeException('An invalid campaign was saved.');
        } catch (RuntimeException $error) {
            if (!str_contains($error->getMessage(), 'digest does not match')) throw $error;
        }
        if (file_get_contents($levelsFile) !== $campaign || is_file($levelsFile . '.bak')
            || $testDb->inTransaction()) {
            throw new RuntimeException('Invalid campaign archival changed the file or left a transaction open.');
        }
        $testDb->exec('RENAME TABLE zyrion_campaign_archive TO zyrion_archive_test_unavailable');
        try {
            try {
                save_campaign_body($levelsFile, $updatedCampaign, $baseHash, $testDb);
                throw new RuntimeException('Campaign save succeeded without an archive.');
            } catch (PDOException $error) {
                if (($error->errorInfo[1] ?? null) !== 1146 || $testDb->inTransaction()) throw $error;
            }
        } finally {
            $testDb->exec('RENAME TABLE zyrion_archive_test_unavailable TO zyrion_campaign_archive');
        }
        if (file_get_contents($levelsFile) !== $campaign || is_file($levelsFile . '.bak')) {
            throw new RuntimeException('Archive failure changed the campaign.');
        }
        save_campaign_body($levelsFile, $updatedCampaign, $baseHash, $testDb);
        if (file_get_contents($levelsFile) !== $updatedCampaign
            || file_get_contents($levelsFile . '.bak') !== $campaign
            || archived_campaign_levels($testDb, $campaignHash) !== $levelsJson
            || archived_campaign_levels($testDb, $campaignMeta['contentHash']) !== $changedLevels) {
            throw new RuntimeException('Campaign save did not preserve both archived versions.');
        }
        $testDb->beginTransaction();
        $beforeEdit = reconcile_run_rewards($testDb, $campaignHash, $rulesHash, 1, 'normal', [$scout], [$scout], false);
        $afterEdit = reconcile_run_rewards(
            $testDb, $campaignMeta['contentHash'], $rulesHash, 1, 'normal', [$scout], [$scout], false
        );
        if ($beforeEdit !== $afterEdit || $afterEdit['credits'] !== 3) {
            throw new RuntimeException('Campaign editing changed a persistent target claim.');
        }
        $testDb->rollBack();

        $apiDir = $directory . DIRECTORY_SEPARATOR . 'api';
        $libDir = $apiDir . DIRECTORY_SEPARATOR . 'lib';
        if (!mkdir($apiDir) || !mkdir($libDir)) throw new RuntimeException('Could not create HTTP test directories.');
        $httpFiles = [
            $apiDir . DIRECTORY_SEPARATOR . 'save-levels.php' => __DIR__ . '/../api/save-levels.php',
            $apiDir . DIRECTORY_SEPARATOR . 'archive-reward-rules.php' => __DIR__ . '/../api/archive-reward-rules.php',
            $libDir . DIRECTORY_SEPARATOR . 'database.php' => __DIR__ . '/../api/lib/database.php',
            $libDir . DIRECTORY_SEPARATOR . 'campaign-archive.php' => __DIR__ . '/../api/lib/campaign-archive.php',
            $libDir . DIRECTORY_SEPARATOR . 'reward-rules-archive.php' => __DIR__ . '/../api/lib/reward-rules-archive.php',
        ];
        $privateConfig = $directory . '-private.php';
        $editorConfig = $apiDir . DIRECTORY_SEPARATOR . 'config.php';
        $router = $directory . DIRECTORY_SEPARATOR . 'router.php';
        $serverLog = $directory . DIRECTORY_SEPARATOR . 'server.log';
        $server = null;
        try {
            foreach ($httpFiles as $target => $source) {
                if (!copy($source, $target)) throw new RuntimeException('Could not prepare an HTTP test file.');
            }
            $privateBody = '<?php return array_replace(require ' . var_export(realpath($argv[1]), true)
                . ', ' . var_export(['database' => $database], true) . ');';
            $editorBody = '<?php return ' . var_export([
                'token' => str_repeat('t', 32), 'campaign_archive_config' => $privateConfig,
            ], true) . ';';
            $routerBody = '<?php clearstatcache(true, __DIR__ . "/api/config.php"); '
                . 'if (function_exists("opcache_invalidate")) opcache_invalidate(__DIR__ . "/api/config.php", true); '
                . '$_SERVER["HTTPS"] = "on"; $name = parse_url($_SERVER["REQUEST_URI"], PHP_URL_PATH) '
                . '=== "/api/archive-reward-rules.php" ? "archive-reward-rules.php" : "save-levels.php"; '
                . '$_SERVER["SCRIPT_FILENAME"] = realpath(__DIR__ . "/api/" . $name); require $_SERVER["SCRIPT_FILENAME"];';
            foreach ([$privateConfig => $privateBody, $editorConfig => $editorBody, $router => $routerBody] as $file => $body) {
                if (file_put_contents($file, $body) !== strlen($body)) {
                    throw new RuntimeException('Could not prepare HTTP test configuration.');
                }
            }
            $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $errstr);
            if ($socket === false) throw new RuntimeException('Could not reserve a local HTTP test port.');
            $address = stream_socket_get_name($socket, false);
            fclose($socket);
            if (!is_string($address)) throw new RuntimeException('Could not determine the HTTP test port.');
            $serverEnv = getenv();
            $serverEnv['ZYRION_COMPOSER_AUTOLOAD'] = getenv('ZYRION_COMPOSER_AUTOLOAD')
                ?: realpath(__DIR__ . '/../api/vendor/autoload.php');
            if (!is_string($serverEnv['ZYRION_COMPOSER_AUTOLOAD'])) {
                throw new RuntimeException('Could not locate the Composer autoloader.');
            }
            $server = proc_open(
                [PHP_BINARY, '-S', $address, '-t', $directory, $router],
                [0 => ['pipe', 'r'], 1 => ['file', $serverLog, 'a'], 2 => ['file', $serverLog, 'a']],
                $pipes,
                null,
                $serverEnv
            );
            if (!is_resource($server)) throw new RuntimeException('Could not start the local HTTP test server.');
            fclose($pipes[0]);
            $ready = false;
            for ($attempt = 0; $attempt < 50; $attempt++) {
                $connection = @stream_socket_client('tcp://' . $address, $errno, $errstr, 0.2);
                if ($connection !== false) {
                    fclose($connection);
                    $ready = true;
                    break;
                }
                usleep(100000);
            }
            if (!$ready) throw new RuntimeException('Local HTTP test server did not start.');
            $post = static function (string $body, string $base, string $token = '', bool $archiveOnly = false) use ($address): array {
                if ($token === '') $token = str_repeat('t', 32);
                $archiveHeader = $archiveOnly ? "X-Campaign-Archive-Only: 1\r\n" : '';
                $context = stream_context_create(['http' => [
                    'method' => 'POST', 'ignore_errors' => true, 'timeout' => 10,
                    'header' => "Content-Type: application/json\r\nAuthorization: Bearer "
                        . $token . "\r\nX-Campaign-Base: $base\r\nX-Require-Campaign-Archive: 1\r\n" . $archiveHeader,
                    'content' => $body,
                ]]);
                $response = file_get_contents('http://' . $address . '/api/save-levels.php', false, $context);
                $headers = function_exists('http_get_last_response_headers')
                    ? http_get_last_response_headers() : (${'http_response_header'} ?? []);
                if ($response === false || !isset($headers[0])) {
                    throw new RuntimeException('Local HTTP campaign request failed.');
                }
                return [$headers[0], $response];
            };
            $probe = static function () use ($address): array {
                $context = stream_context_create(['http' => [
                    'method' => 'GET', 'ignore_errors' => true, 'timeout' => 10,
                    'header' => "Authorization: Bearer " . str_repeat('t', 32) . "\r\n",
                ]]);
                $response = file_get_contents('http://' . $address . '/api/save-levels.php', false, $context);
                $headers = function_exists('http_get_last_response_headers')
                    ? http_get_last_response_headers() : (${'http_response_header'} ?? []);
                if ($response === false || !isset($headers[0])) {
                    throw new RuntimeException('Local HTTP archive check failed.');
                }
                return $headers;
            };
            $postRules = static function (string $body, string $token = '') use ($address): array {
                if ($token === '') $token = str_repeat('t', 32);
                $context = stream_context_create(['http' => [
                    'method' => 'POST', 'ignore_errors' => true, 'timeout' => 10,
                    'header' => "Content-Type: application/json\r\nAuthorization: Bearer " . $token . "\r\n",
                    'content' => $body,
                ]]);
                $response = file_get_contents('http://' . $address . '/api/archive-reward-rules.php', false, $context);
                $headers = function_exists('http_get_last_response_headers')
                    ? http_get_last_response_headers() : (${'http_response_header'} ?? []);
                if ($response === false || !isset($headers[0])) {
                    throw new RuntimeException('Local HTTP reward rules request failed.');
                }
                return $headers;
            };
            $testDb->exec('DELETE FROM zyrion_reward_rules_archive');
            $headers = $postRules($rules, str_repeat('x', 32));
            if (!str_contains($headers[0], ' 401 ') || archived_reward_rules($testDb, $rulesHash) !== null) {
                throw new RuntimeException('Unauthorized reward rules archival was accepted.');
            }
            $headers = $postRules(str_replace('"version":2', '"version":3', $rules));
            if (!str_contains($headers[0], ' 422 ')) {
                throw new RuntimeException('Unknown reward rules version was accepted.');
            }
            $headers = $postRules($rules);
            if (!str_contains($headers[0], ' 200 ')
                || !in_array('X-Reward-Rules-Hash: ' . $rulesHash, $headers, true)
                || archived_reward_rules($testDb, $rulesHash) !== $rules) {
                throw new RuntimeException('HTTP reward rules archival failed.');
            }
            $headers = $probe();
            if (!str_contains($headers[0], ' 200 ') || !in_array('X-Campaign-Archive: required', $headers, true)) {
                throw new RuntimeException('HTTP archive check failed.');
            }
            $httpBase = 'sha256:' . hash('sha256', $updatedCampaign);
            $removeArchive = $testDb->prepare('DELETE FROM zyrion_campaign_archive WHERE content_hash = ?');
            $removeArchive->execute([hash('sha256', $changedLevels, true)]);
            [$status] = $post($updatedCampaign, $httpBase, '', true);
            if (!str_contains($status, ' 200 ') || file_get_contents($levelsFile) !== $updatedCampaign
                || file_get_contents($levelsFile . '.bak') !== $campaign
                || archived_campaign_levels($testDb, $campaignMeta['contentHash']) !== $changedLevels) {
                throw new RuntimeException('HTTP bootstrap did not archive the current campaign without replacing it.');
            }
            [$status] = $post($campaign, $httpBase, '', true);
            if (!str_contains($status, ' 409 ') || file_get_contents($levelsFile) !== $updatedCampaign) {
                throw new RuntimeException('HTTP bootstrap accepted content that was not current.');
            }
            [$status] = $post($campaign, $httpBase);
            if (!str_contains($status, ' 200 ') || file_get_contents($levelsFile) !== $campaign) {
                throw new RuntimeException('HTTP campaign save did not archive and replace the file.');
            }
            [$status] = $post($updatedCampaign, $httpBase);
            if (!str_contains($status, ' 409 ') || file_get_contents($levelsFile) !== $campaign) {
                throw new RuntimeException('A stale HTTP campaign save was not rejected.');
            }
            [$status] = $post($updatedCampaign, 'sha256:' . hash('sha256', $campaign), str_repeat('x', 32));
            if (!str_contains($status, ' 401 ') || file_get_contents($levelsFile) !== $campaign) {
                throw new RuntimeException('An unauthorized HTTP campaign save was not rejected.');
            }
            $disabledBody = '<?php return ' . var_export(['token' => str_repeat('t', 32)], true) . ';';
            if (file_put_contents($editorConfig, $disabledBody) !== strlen($disabledBody)) {
                throw new RuntimeException('Could not disable the test archive.');
            }
            $headers = $probe();
            [$status] = $post($updatedCampaign, 'sha256:' . hash('sha256', $campaign));
            if (!str_contains($headers[0], ' 503 ') || !str_contains($status, ' 503 ')
                || file_get_contents($levelsFile) !== $campaign) {
                throw new RuntimeException('An unconfigured archive did not block the HTTP update: '
                    . $headers[0] . ', ' . $status);
            }
            $headers = $postRules($changedRules);
            if (!str_contains($headers[0], ' 503 ')) {
                throw new RuntimeException('Unconfigured reward rules archival was accepted.');
            }
            if (file_put_contents($editorConfig, $editorBody) !== strlen($editorBody)) {
                throw new RuntimeException('Could not restore the test archive.');
            }
            $testDb->exec('RENAME TABLE zyrion_campaign_archive TO zyrion_archive_test_unavailable');
            try {
                [$status] = $post($updatedCampaign, 'sha256:' . hash('sha256', $campaign));
                if (!str_contains($status, ' 500 ') || file_get_contents($levelsFile) !== $campaign) {
                    throw new RuntimeException('HTTP save did not block an unavailable archive.');
                }
            } finally {
                $testDb->exec('RENAME TABLE zyrion_archive_test_unavailable TO zyrion_campaign_archive');
            }
            $testDb->exec('RENAME TABLE zyrion_reward_rules_archive TO zyrion_rules_test_unavailable');
            try {
                $headers = $postRules($rules);
                if (!str_contains($headers[0], ' 503 ')) {
                    throw new RuntimeException('Unavailable reward rules archive was accepted.');
                }
            } finally {
                $testDb->exec('RENAME TABLE zyrion_rules_test_unavailable TO zyrion_reward_rules_archive');
            }
        } finally {
            if (is_resource($server)) {
                proc_terminate($server);
                proc_close($server);
            }
            foreach (array_merge(array_keys($httpFiles), [$privateConfig, $editorConfig, $router, $serverLog]) as $file) {
                if (is_file($file) && !unlink($file)) throw new RuntimeException('Could not clean up an HTTP test file.');
            }
            foreach ([$libDir, $apiDir] as $dir) {
                if (is_dir($dir) && !rmdir($dir)) throw new RuntimeException('Could not clean up an HTTP test directory.');
            }
        }
    } finally {
        foreach ([$levelsFile, $levelsFile . '.bak', $levelsFile . '.lock'] as $file) {
            if (is_file($file) && !unlink($file)) throw new RuntimeException('Could not clean up the campaign test file.');
        }
        if (!rmdir($directory)) throw new RuntimeException('Could not clean up the campaign test directory.');
    }

    echo "PASS: concurrent login and reset limits, sessions, password resets, archives and reconciliation\n";
} finally {
    foreach ([$testDb ?? null, $secondDb ?? null] as $connection) {
        if ($connection instanceof PDO && $connection->inTransaction()) $connection->rollBack();
    }
    if ($created) $db->exec("DROP DATABASE `$database`");
}
