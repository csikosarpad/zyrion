<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../api/lib/database.php';
require __DIR__ . '/../api/lib/account-credentials.php';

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

$migration = file_get_contents(__DIR__ . '/../api/migrations/001-accounts.sql');
if ($migration === false) {
    throw new RuntimeException('Could not read the accounts migration.');
}
$temporaryMigration = preg_replace('/\ACREATE TABLE /', 'CREATE TEMPORARY TABLE ', $migration, 1, $replacements);
if ($temporaryMigration === null || $replacements !== 1) {
    throw new RuntimeException('Unexpected accounts migration format.');
}
$db->exec($temporaryMigration);
$insert = $db->prepare(
    'INSERT INTO zyrion_accounts (username, username_key, email, email_key, password_hash) VALUES (?, ?, ?, ?, ?)'
);
$first = normalize_account_identity('Pilot', 'pilot@example.test');
$insert->execute([...array_values($first), hash_account_password('test-password-12')]);
if ((int)$db->query('SELECT email_verified FROM zyrion_accounts')->fetchColumn() !== 0) {
    throw new RuntimeException('A new email address must start unverified.');
}
foreach ([
    normalize_account_identity('Other', 'PILOT@example.test'),
    normalize_account_identity('pILOt', 'other@example.test'),
] as $duplicate) {
    try {
        $insert->execute([...array_values($duplicate), 'test-hash']);
        throw new RuntimeException('A duplicate account key was accepted.');
    } catch (PDOException $error) {
        if ($error->getCode() !== '23000') throw $error;
    }
}
$insert->execute(['Other', 'other', 'other@example.test', 'other@example.test', 'test-hash']);

echo "PASS: database connection, transactions and account schema\n";
