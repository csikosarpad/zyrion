<?php

declare(strict_types=1);

function normalize_account_username(#[SensitiveParameter] string $username): string
{
    if (!preg_match('/\A[a-zA-Z0-9_-]{3,32}\z/', $username)) {
        throw new InvalidArgumentException('invalid_username');
    }
    return strtolower($username);
}

function normalize_account_identity(#[SensitiveParameter] string $username, #[SensitiveParameter] string $email): array
{
    $usernameKey = normalize_account_username($username);
    $emailKey = normalize_account_email($email);
    return [
        'username' => $username,
        'username_key' => $usernameKey,
        'email' => $email,
        'email_key' => $emailKey,
    ];
}

function normalize_account_email(#[SensitiveParameter] string $email): string
{
    if (strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        throw new InvalidArgumentException('invalid_email');
    }
    return strtolower($email);
}

function hash_account_password(#[SensitiveParameter] string $password): string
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

function verify_account_password(#[SensitiveParameter] string $password, #[SensitiveParameter] string $hash): bool
{
    if (strlen($password) > 72 || str_contains($password, "\0")) {
        return false;
    }
    return password_verify($password, $hash);
}
