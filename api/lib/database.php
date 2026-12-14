<?php

declare(strict_types=1);

function open_database(#[SensitiveParameter] array $config): PDO
{
    $host = $config['host'] ?? null;
    $port = $config['port'] ?? null;
    $database = $config['database'] ?? null;
    $username = $config['username'] ?? null;
    $password = $config['password'] ?? null;

    if (!is_string($host) || !in_array($host, ['localhost', '127.0.0.1'], true)
        || !is_int($port) || $port < 1 || $port > 65535
        || !is_string($database) || !preg_match('/\A[a-zA-Z0-9_$-]{1,64}\z/', $database)
        || !is_string($username) || $username === '' || str_contains($username, "\0")
        || !is_string($password) || $password === '' || str_contains($password, "\0")) {
        throw new InvalidArgumentException('Invalid database configuration.');
    }

    if (!extension_loaded('pdo_mysql')) {
        throw new RuntimeException('The pdo_mysql PHP extension is required.');
    }

    $multiStatements = PHP_VERSION_ID >= 80400
        ? Pdo\Mysql::ATTR_MULTI_STATEMENTS
        : PDO::MYSQL_ATTR_MULTI_STATEMENTS;

    return new PDO(
        "mysql:host=$host;port=$port;dbname=$database;charset=utf8mb4",
        $username,
        $password,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            $multiStatements => false,
        ]
    );
}
