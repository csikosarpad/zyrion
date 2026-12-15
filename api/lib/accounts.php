<?php

declare(strict_types=1);

require_once __DIR__ . '/account-credentials.php';

function create_account(
    PDO $db,
    #[SensitiveParameter] string $username,
    #[SensitiveParameter] string $email,
    #[SensitiveParameter] string $password
): array
{
    if (!$db->inTransaction()) {
        throw new LogicException('Account creation requires a transaction.');
    }

    $identity = normalize_account_identity($username, $email);
    $hash = hash_account_password($password);

    $statement = $db->prepare(
        'INSERT INTO zyrion_accounts (username, username_key, email, email_key, password_hash) '
        . 'VALUES (:username, :username_key, :email, :email_key, :password_hash)'
    );
    foreach ($identity as $key => $value) {
        $statement->bindValue(':' . $key, $value, PDO::PARAM_STR);
    }
    $statement->bindValue(':password_hash', $hash, PDO::PARAM_STR);
    $statement->execute();

    $id = $db->lastInsertId();
    if ($id === false || $id === '0') {
        throw new RuntimeException('Could not retrieve the account ID.');
    }

    return ['id' => $id, 'username' => $identity['username'], 'email_verified' => false];
}

function authenticate_account(
    PDO $db,
    #[SensitiveParameter] string $username,
    #[SensitiveParameter] string $password,
    #[SensitiveParameter] string $dummyHash,
    bool $lock = false
): ?array
{
    if ($lock && !$db->inTransaction()) {
        throw new LogicException('Account authentication lock requires a transaction.');
    }
    if (password_needs_rehash($dummyHash, PASSWORD_DEFAULT)) {
        throw new InvalidArgumentException('A current dummy password hash is required.');
    }

    $validUsername = true;
    try {
        $usernameKey = normalize_account_username($username);
    } catch (InvalidArgumentException $error) {
        $validUsername = false;
        $usernameKey = '';
    }
    $statement = $db->prepare(
        'SELECT id, username, password_hash, email_verified FROM zyrion_accounts WHERE username_key = :username_key'
        . ($lock ? ' FOR UPDATE' : '')
    );
    $statement->bindValue(':username_key', $usernameKey, PDO::PARAM_STR);
    $statement->execute();
    $account = $statement->fetch(PDO::FETCH_ASSOC);
    if (!$validUsername) {
        $account = false;
    }
    $valid = verify_account_password($password, $account === false ? $dummyHash : $account['password_hash']);
    if ($account === false || !$valid) {
        return null;
    }

    return [
        'id' => (string)$account['id'],
        'username' => $account['username'],
        'email_verified' => (bool)$account['email_verified'],
    ];
}
