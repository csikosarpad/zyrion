<?php

declare(strict_types=1);

function normalize_account_identity(string $username, string $email): array
{
    if (!preg_match('/\A[a-zA-Z0-9_-]{3,32}\z/', $username)) {
        throw new InvalidArgumentException('invalid_username');
    }
    if (strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        throw new InvalidArgumentException('invalid_email');
    }

    return [
        'username' => $username,
        'username_key' => strtolower($username),
        'email' => $email,
        'email_key' => strtolower($email),
    ];
}

function hash_account_password(string $password): string
{
    $characters = preg_match_all('/./us', $password);
    if ($characters === false || $characters < 12 || strlen($password) > 72
        || str_contains($password, "\0")) {
        throw new InvalidArgumentException('invalid_password');
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    if ($hash === false) {
        throw new RuntimeException('Password hashing failed.');
    }
    return $hash;
}

function verify_account_password(string $password, string $hash): bool
{
    if (strlen($password) > 72 || str_contains($password, "\0")) {
        return false;
    }
    return password_verify($password, $hash);
}
