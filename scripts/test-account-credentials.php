<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/../api/lib/account-credentials.php';

function expect_invalid(callable $operation, string $message): void
{
    try {
        $operation();
    } catch (InvalidArgumentException $error) {
        if ($error->getMessage() === $message) return;
        throw $error;
    }
    throw new RuntimeException("Expected $message.");
}

$identity = normalize_account_identity('Test_Pilot-1', 'Pilot.Name+ship@Example.COM');
if ($identity !== [
    'username' => 'Test_Pilot-1',
    'username_key' => 'test_pilot-1',
    'email' => 'Pilot.Name+ship@Example.COM',
    'email_key' => 'pilot.name+ship@example.com',
]) {
    throw new RuntimeException('Identity normalization failed.');
}

foreach (['ab', str_repeat('a', 33), 'space name', 'ékezet', 'pilot' . "\n"] as $username) {
    expect_invalid(fn() => normalize_account_identity($username, 'pilot@example.test'), 'invalid_username');
}
foreach (['abc', str_repeat('A', 32)] as $username) {
    if (normalize_account_identity($username, 'pilot@example.test')['username'] !== $username) {
        throw new RuntimeException('Valid username was altered.');
    }
}
foreach (['invalid', ' pilot@example.test', 'pilot@példa.test', str_repeat('a', 245) . '@example.test'] as $email) {
    expect_invalid(fn() => normalize_account_identity('pilot', $email), 'invalid_email');
}

foreach (['short', str_repeat('a', 11), str_repeat('a', 73), str_repeat('é', 37), "long\0password12", "\xffinvalid-pass"] as $password) {
    expect_invalid(fn() => hash_account_password($password), 'invalid_password');
}

foreach ([str_repeat('a', 12), str_repeat('a', 72), str_repeat('é', 12), str_repeat('é', 36)] as $password) {
    $hash = hash_account_password($password);
    if ($hash === $password || !verify_account_password($password, $hash)
        || verify_account_password($password . 'x', $hash)
        || verify_account_password($password . "\0", $hash)) {
        throw new RuntimeException('Password hashing or verification failed.');
    }
}

echo "PASS: account identity and password validation\n";
