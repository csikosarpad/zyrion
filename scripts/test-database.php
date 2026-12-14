<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../api/lib/database.php';
require __DIR__ . '/../api/lib/login.php';

if ($argc !== 2 || !is_file($argv[1])) {
    fwrite(STDERR, "Usage: php scripts/test-database.php <private-config.php>\n");
    exit(1);
}

$config = require $argv[1];
if (!is_array($config) || ($config['database'] ?? null) !== 'zyrion_test') {
    throw new RuntimeException('The test requires the separate zyrion_test database.');
}

foreach ([
    ['host' => 'localhost;dbname=other'],
    ['host' => 'database.example.com'],
    ['port' => 0],
    ['database' => 'zyrion_test;charset=latin1'],
    ['password' => ''],
] as $invalid) {
    try {
        open_database(array_replace($config, $invalid));
        throw new RuntimeException('Invalid configuration was accepted.');
    } catch (InvalidArgumentException $expected) {
    }
}

try {
    open_database(array_replace($config, ['password' => $config['password'] . '-incorrect']));
    throw new RuntimeException('Incorrect credentials were accepted.');
} catch (PDOException $expected) {
    $trace = json_encode($expected->getTrace(), JSON_PARTIAL_OUTPUT_ON_ERROR);
    if ($trace === false || str_contains($trace, $config['password'])) {
        throw new RuntimeException('An exception trace exposed the database password.');
    }
}

$db = open_database($config);
if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'zyrion_test') {
    throw new RuntimeException('Connected to the wrong database.');
}
$db->exec('CREATE TEMPORARY TABLE zyrion_transaction_check (id INT PRIMARY KEY) ENGINE=InnoDB');
$db->beginTransaction();
$db->exec('INSERT INTO zyrion_transaction_check VALUES (1)');
$db->rollBack();
if ((int)$db->query('SELECT COUNT(*) FROM zyrion_transaction_check')->fetchColumn() !== 0) {
    throw new RuntimeException('InnoDB rollback failed.');
}

$statement = $db->prepare('SELECT ?');
$statement->execute(['test']);
if ($statement->fetchColumn() !== 'test') {
    throw new RuntimeException('Prepared statement failed.');
}

try {
    $db->query('SELECT 1; SELECT 2');
    throw new RuntimeException('Multiple statements were accepted.');
} catch (PDOException $expected) {
}

function create_temporary_migration(PDO $db, string $filename): void
{
    $migration = file_get_contents(__DIR__ . '/../api/migrations/' . $filename);
    if ($migration === false) {
        throw new RuntimeException('Could not read the migration.');
    }
    $temporaryMigration = preg_replace('/\ACREATE TABLE /', 'CREATE TEMPORARY TABLE ', $migration, 1, $replacements);
    if ($temporaryMigration === null || $replacements !== 1) {
        throw new RuntimeException('Unexpected migration format.');
    }
    $db->exec($temporaryMigration);
}
create_temporary_migration($db, '001-accounts.sql');
try {
    create_account($db, 'Pilot', 'pilot@example.test', 'test-password-12');
    throw new RuntimeException('Account creation without a transaction was accepted.');
} catch (LogicException $error) {
    if ($error->getMessage() !== 'Account creation requires a transaction.') throw $error;
}

$db->beginTransaction();
$account = create_account($db, 'Pilot', 'pilot@example.test', 'test-password-12');
$db->commit();
if (array_keys($account) !== ['id', 'username', 'email_verified']
    || !is_string($account['id']) || !ctype_digit($account['id']) || $account['id'] === '0'
    || $account['username'] !== 'Pilot' || $account['email_verified'] !== false) {
    throw new RuntimeException('Unexpected account creation result.');
}
$row = $db->query('SELECT email_verified, password_hash FROM zyrion_accounts')->fetch();
if ($row === false || (int)$row['email_verified'] !== 0
    || !verify_account_password('test-password-12', $row['password_hash'])) {
    throw new RuntimeException('Account state or password hash was not saved correctly.');
}
$dummyHash = hash_account_password('dummy-password-12');
if (authenticate_account($db, 'pILOt', 'test-password-12', $dummyHash) !== $account) {
    throw new RuntimeException('A valid unverified account could not authenticate.');
}
foreach ([
    ['Pilot', 'wrong-password'],
    ['Unknown', 'dummy-password-12'],
    ['bad user', 'dummy-password-12'],
    ['Pilot', str_repeat('a', 73)],
] as [$loginUsername, $loginPassword]) {
    if (authenticate_account($db, $loginUsername, $loginPassword, $dummyHash) !== null) {
        throw new RuntimeException('Invalid credentials were accepted.');
    }
}
try {
    authenticate_account($db, 'Pilot', 'test-password-12', 'invalid');
    throw new RuntimeException('An invalid dummy hash was accepted.');
} catch (InvalidArgumentException $error) {
    if ($error->getMessage() !== 'A current dummy password hash is required.') throw $error;
}
$db->prepare(
    'INSERT INTO zyrion_accounts (username, username_key, email, email_key, password_hash) VALUES (?, ?, ?, ?, ?)'
)->execute(['invalid', '', 'invalid@example.test', 'invalid@example.test', $dummyHash]);
if (authenticate_account($db, 'bad user', 'dummy-password-12', $dummyHash) !== null) {
    throw new RuntimeException('An invalid username matched malformed account data.');
}
$db->exec("DELETE FROM zyrion_accounts WHERE username_key = ''");

foreach ([
    ['Other', 'PILOT@example.test'],
    ['pILOt', 'other@example.test'],
] as [$duplicateUsername, $duplicateEmail]) {
    $db->beginTransaction();
    try {
        create_account($db, $duplicateUsername, $duplicateEmail, 'test-password-12');
        throw new RuntimeException('A duplicate account key was accepted.');
    } catch (PDOException $error) {
        if ($error->getCode() !== '23000' || ($error->errorInfo[1] ?? null) !== 1062) throw $error;
        $trace = json_encode($error->getTrace(), JSON_PARTIAL_OUTPUT_ON_ERROR);
        foreach ([$duplicateUsername, $duplicateEmail, 'test-password-12', '$2y$'] as $privateValue) {
            if ($trace === false || str_contains($trace, $privateValue)) {
                throw new RuntimeException('An exception trace exposed private account data.');
            }
        }
    } finally {
        $db->rollBack();
    }
}

$db->beginTransaction();
try {
    create_account($db, 'Other', 'other@example.test', 'short');
    throw new RuntimeException('An invalid password was accepted.');
} catch (InvalidArgumentException $error) {
    if ($error->getMessage() !== 'invalid_password') throw $error;
} finally {
    $db->rollBack();
}
if ((int)$db->query('SELECT COUNT(*) FROM zyrion_accounts')->fetchColumn() !== 1) {
    throw new RuntimeException('Invalid or duplicate accounts changed the database.');
}

$db->beginTransaction();
create_account($db, 'Other', 'other@example.test', 'test-password-12');
$db->rollBack();
if ((int)$db->query('SELECT COUNT(*) FROM zyrion_accounts')->fetchColumn() !== 1) {
    throw new RuntimeException('Account creation did not honor the caller transaction.');
}

create_temporary_migration($db, '002-login-rate-limits.sql');
$rateKey = str_repeat('k', 32);
for ($attempt = 0; $attempt < 2; $attempt++) {
    login_account($db, 'Pilot', 'wrong-password', '192.0.2.1', $dummyHash, $rateKey);
}
if (login_account($db, 'Pilot', 'test-password-12', '192.0.2.1', $dummyHash, $rateKey)['status'] !== 'success') {
    throw new RuntimeException('Valid login failed before the account limit.');
}
$sharedIpFailures = $db->query('SELECT failures FROM zyrion_login_rate_limits WHERE scope = 1')->fetchColumn();
if ((int)$sharedIpFailures !== 2
    || (int)$db->query('SELECT COUNT(*) FROM zyrion_login_rate_limits WHERE scope = 0')->fetchColumn() !== 0) {
    throw new RuntimeException('Successful login reset the wrong failure counters.');
}
for ($attempt = 0; $attempt < 5; $attempt++) {
    if (login_account($db, 'pILOt', 'wrong-password', '192.0.2.1', $dummyHash, $rateKey) !== ['status' => 'invalid']) {
        throw new RuntimeException('Failed account attempt was not counted.');
    }
}
$blocked = login_account($db, 'Pilot', 'test-password-12', '192.0.2.1', $dummyHash, $rateKey);
if ($blocked['status'] !== 'rate_limited' || $blocked['retry_after'] < 895 || $blocked['retry_after'] > 900) {
    throw new RuntimeException('The account limit was not enforced for 15 minutes.');
}
$db->exec('UPDATE zyrion_login_rate_limits SET expires_at = 0, blocked_until = 0 WHERE scope = 0');
$success = login_account($db, 'Pilot', 'test-password-12', '192.0.2.1', $dummyHash, $rateKey);
if ($success !== ['status' => 'success', 'account' => $account]) {
    throw new RuntimeException('The expired account limit was not cleared.');
}
if ((int)$db->query('SELECT COUNT(*) FROM zyrion_login_rate_limits WHERE scope = 0')->fetchColumn() !== 0) {
    throw new RuntimeException('Successful login did not clear the account failure count.');
}
for ($attempt = 0; $attempt < 5; $attempt++) {
    login_account($db, 'Pilot', 'wrong-password', '192.0.2.' . (10 + $attempt), $dummyHash, $rateKey);
}
if (login_account($db, 'Pilot', 'test-password-12', '192.0.2.15', $dummyHash, $rateKey)['status'] !== 'rate_limited') {
    throw new RuntimeException('The account limit was bypassed by switching IP addresses.');
}
$db->exec('UPDATE zyrion_login_rate_limits SET expires_at = 0, blocked_until = 0 WHERE scope = 0');
for ($attempt = 0; $attempt < 30; $attempt++) {
    if (login_account($db, "missing$attempt", 'wrong-password', '192.0.2.2', $dummyHash, $rateKey) !== ['status' => 'invalid']) {
        throw new RuntimeException('Failed IP attempt was not counted.');
    }
}
$blocked = login_account($db, 'Pilot', 'test-password-12', '192.0.2.2', $dummyHash, $rateKey);
if ($blocked['status'] !== 'rate_limited' || $blocked['retry_after'] < 895 || $blocked['retry_after'] > 900) {
    throw new RuntimeException('The IP limit was not enforced for 15 minutes.');
}
$expiredIpKey = hash_hmac('sha256', "ip\0" . inet_pton('192.0.2.2'), $rateKey, true);
$expireIp = $db->prepare('UPDATE zyrion_login_rate_limits SET expires_at = 0, blocked_until = 0 WHERE scope = 1 AND subject_key = ?');
$expireIp->execute([$expiredIpKey]);
if (login_account($db, 'Pilot', 'wrong-password', '192.0.2.2', $dummyHash, $rateKey) !== ['status' => 'invalid']
    || login_account($db, 'Pilot', 'test-password-12', '192.0.2.2', $dummyHash, $rateKey)['status'] !== 'success') {
    throw new RuntimeException('Login did not recover after the IP limit expired.');
}
login_account($db, 'unknown1', 'wrong-password', '::ffff:192.0.2.3', $dummyHash, $rateKey);
login_account($db, 'unknown2', 'wrong-password', '192.0.2.3', $dummyHash, $rateKey);
$ipKey = hash_hmac('sha256', "ip\0" . inet_pton('192.0.2.3'), $rateKey, true);
$check = $db->prepare('SELECT failures FROM zyrion_login_rate_limits WHERE scope = 1 AND subject_key = ?');
$check->execute([$ipKey]);
if ((int)$check->fetchColumn() !== 2) {
    throw new RuntimeException('Equivalent IP addresses used different limits.');
}
foreach ([
    ['not-an-ip', $rateKey],
    ['192.0.2.1', 'short'],
] as [$invalidIp, $invalidKey]) {
    try {
        login_account($db, 'Pilot', 'test-password-12', $invalidIp, $dummyHash, $invalidKey);
        throw new RuntimeException('Invalid login limit configuration was accepted.');
    } catch (InvalidArgumentException $expected) {
    }
}

$db->exec('DROP TEMPORARY TABLE zyrion_login_rate_limits');
try {
    login_account($db, 'Pilot', 'test-password-12', '192.0.2.1', $dummyHash, $rateKey);
    throw new RuntimeException('Missing rate-limit storage was ignored.');
} catch (PDOException $error) {
    if ($error->getCode() !== '42S02' || $db->inTransaction()) throw $error;
    $trace = json_encode($error->getTrace(), JSON_PARTIAL_OUTPUT_ON_ERROR);
    foreach (['Pilot', 'test-password-12', '192.0.2.1', $dummyHash, $rateKey] as $privateValue) {
        if ($trace === false || str_contains($trace, $privateValue)) {
            throw new RuntimeException('An exception trace exposed private login data.');
        }
    }
}

echo "PASS: database, account creation, authentication and login limits\n";
