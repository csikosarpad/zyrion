<?php

declare(strict_types=1);

// This endpoint is deliberately restricted to an explicitly enabled local test server.
if (getenv('ZYRION_LOCAL_ACCOUNT') !== '1'
    || !in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)
    || !preg_match('/\A(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?\z/i', $_SERVER['HTTP_HOST'] ?? '')) {
    http_response_code(404);
    exit;
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function account_response(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data, JSON_THROW_ON_ERROR);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    account_response(405, ['error' => 'method']);
}
$host = $_SERVER['HTTP_HOST'];
if (($_SERVER['HTTP_ORIGIN'] ?? '') !== 'http://' . $host) {
    account_response(403, ['error' => 'origin']);
}
if (!preg_match('/\Aapplication\/json(?:\s*;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) {
    account_response(415, ['error' => 'content_type']);
}
$maxBody = 262144;
if (isset($_SERVER['CONTENT_LENGTH']) && (int)$_SERVER['CONTENT_LENGTH'] > $maxBody) {
    account_response(413, ['error' => 'size']);
}
$body = file_get_contents('php://input', false, null, 0, $maxBody + 1);
if ($body === false || strlen($body) > $maxBody) account_response(413, ['error' => 'size']);
try {
    $input = json_decode($body, true, 16, JSON_THROW_ON_ERROR);
} catch (JsonException $error) {
    account_response(400, ['error' => 'invalid_request']);
}
if (!is_array($input) || !isset($input['action']) || !is_string($input['action'])) {
    account_response(400, ['error' => 'invalid_request']);
}
if ($input['action'] !== 'run_submit' && strlen($body) > 4096) account_response(413, ['error' => 'size']);

require_once __DIR__ . '/lib/database.php';
require_once __DIR__ . '/lib/login.php';
require_once __DIR__ . '/lib/account-settings.php';
require_once __DIR__ . '/lib/account-runs.php';
require_once __DIR__ . '/lib/account-progress.php';

$configPath = getenv('ZYRION_LOCAL_ACCOUNT_CONFIG');
$rateKey = getenv('ZYRION_LOCAL_ACCOUNT_RATE_KEY');
if (!is_string($configPath) || !is_file($configPath) || !is_string($rateKey) || strlen($rateKey) < 32) {
    error_log('Local account test configuration is unavailable.');
    account_response(503, ['error' => 'unavailable']);
}

function account_cookie(string $name, string $value, bool $httpOnly, int $expires): void
{
    if (!setcookie($name, $value, [
        'expires' => $expires, 'path' => '/', 'secure' => false,
        'httponly' => $httpOnly, 'samesite' => 'Strict',
    ])) {
        throw new RuntimeException('Could not set the local account cookie.');
    }
}

function account_issue_cookies(array $session): void
{
    $expires = time() + ACCOUNT_SESSION_MAX_SECONDS;
    account_cookie('zyrion_local_session', $session['token'], true, $expires);
    account_cookie('zyrion_local_csrf', $session['csrf'], false, $expires);
}

function account_csrf(): string
{
    $cookie = $_COOKIE['zyrion_local_csrf'] ?? '';
    $header = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($cookie) || !is_string($header) || !preg_match('/\A[0-9a-f]{64}\z/', $cookie)
        || !hash_equals($cookie, $header)) {
        account_response(403, ['error' => 'csrf']);
    }
    return $header;
}

function account_token(): string
{
    $token = $_COOKIE['zyrion_local_session'] ?? '';
    return is_string($token) ? $token : '';
}

try {
    $config = require $configPath;
    if (!is_array($config) || !in_array($config['host'] ?? null, ['127.0.0.1', 'localhost'], true)
        || !str_starts_with((string)($config['database'] ?? ''), 'zyrion_test_')) {
        throw new RuntimeException('Invalid local test database configuration.');
    }
    $db = open_database($config);
    switch ($input['action']) {
        case 'register':
            if (!is_string($input['username'] ?? null) || !is_string($input['email'] ?? null)
                || !is_string($input['password'] ?? null)) {
                account_response(400, ['error' => 'invalid_request']);
            }
            $db->beginTransaction();
            try {
                $account = create_account($db, $input['username'], $input['email'], $input['password']);
                $session = create_account_session($db, $account['id']);
                $db->commit();
            } catch (Throwable $error) {
                if ($db->inTransaction()) $db->rollBack();
                throw $error;
            }
            account_issue_cookies($session);
            account_response(200, ['status' => 'ok', 'username' => $account['username']]);

        case 'login':
            if (!is_string($input['username'] ?? null) || !is_string($input['password'] ?? null)) {
                account_response(400, ['error' => 'invalid_request']);
            }
            $dummyHash = password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT);
            if ($dummyHash === false) throw new RuntimeException('Could not create dummy hash.');
            $result = login_account($db, $input['username'], $input['password'], $_SERVER['REMOTE_ADDR'], $dummyHash, $rateKey, true);
            if ($result['status'] === 'rate_limited') {
                account_response(429, ['error' => 'rate_limited', 'retryAfter' => $result['retry_after']]);
            }
            if ($result['status'] !== 'success') account_response(401, ['error' => 'invalid_login']);
            account_issue_cookies($result['session']);
            account_response(200, ['status' => 'ok', 'username' => $result['account']['username']]);

        case 'session':
        case 'logout':
        case 'settings_read':
        case 'settings_write':
        case 'run_submit':
        case 'progress_read':
        case 'equipment_change':
            $csrf = account_csrf();
            $token = account_token();
            $db->beginTransaction();
            try {
                if ($input['action'] !== 'session') {
                    $expected = $input['expectedUsername'] ?? null;
                    $account = authorize_account_session($db, $token, $csrf);
                    if ($account === null || !is_string($expected)
                        || !hash_equals($account['username'], $expected)) {
                        $db->rollBack();
                        account_response(401, ['error' => 'unauthorized']);
                    }
                }
                if ($input['action'] === 'logout') {
                    $result = revoke_account_session($db, $token, $csrf)
                        ? ['status' => 'ok'] : ['status' => 'unauthorized'];
                } elseif ($input['action'] === 'session') {
                    $account = authorize_account_session($db, $token, $csrf);
                    $result = $account === null ? ['status' => 'unauthorized']
                        : ['status' => 'ok', 'username' => $account['username']];
                } elseif ($input['action'] === 'settings_read') {
                    $result = read_account_settings($db, $token, $csrf);
                } elseif ($input['action'] === 'run_submit') {
                    if (!is_array($input['run'] ?? null)) throw new InvalidArgumentException('invalid_request');
                    $result = submit_account_run($db, $account['id'], $input['run']);
                } elseif ($input['action'] === 'progress_read') {
                    $campaign = file_get_contents(__DIR__ . '/../public/levels.json');
                    $rules = file_get_contents(__DIR__ . '/../public/reward-rules.json');
                    if ($campaign === false || $rules === false) throw new RuntimeException('Run versions are unavailable.');
                    archive_campaign($db, $campaign);
                    archive_reward_rules($db, $rules);
                    $result = read_account_progress($db, $account['id']);
                } elseif ($input['action'] === 'equipment_change') {
                    if (!is_string($input['revision'] ?? null) || !is_array($input['command'] ?? null)) {
                        throw new InvalidArgumentException('invalid_request');
                    }
                    $result = change_account_equipment($db, $account['id'], $input['revision'], $input['command']);
                } else {
                    if (!array_key_exists('revision', $input) || !is_array($input['settings'] ?? null)
                        || (!is_string($input['revision']) && $input['revision'] !== null)) {
                        throw new InvalidArgumentException('invalid_request');
                    }
                    $result = write_account_settings($db, $token, $csrf, $input['revision'], $input['settings']);
                }
                $db->commit();
            } catch (Throwable $error) {
                if ($db->inTransaction()) $db->rollBack();
                throw $error;
            }
            if ($result['status'] === 'unauthorized') account_response(401, ['error' => 'unauthorized']);
            if ($result['status'] === 'conflict') account_response(409, ['error' => 'conflict']);
            if ($result['status'] === 'unknown_version') account_response(409, ['error' => 'unknown_version']);
            if ($input['action'] === 'logout') {
                account_cookie('zyrion_local_session', '', true, time() - 3600);
                account_cookie('zyrion_local_csrf', '', false, time() - 3600);
            }
            account_response(200, $result);
        default:
            account_response(400, ['error' => 'invalid_request']);
    }
} catch (InvalidArgumentException $error) {
    $reason = $error->getMessage();
    account_response(422, ['error' => in_array($reason, ['invalid_username', 'invalid_email', 'invalid_password'], true)
        ? $reason : 'invalid_request']);
} catch (DomainException $error) {
    $reasons = [
        'Run ID already belongs to a different result.' => 'run_conflict',
        'Level is not unlocked.' => 'locked',
    ];
    if (isset($reasons[$error->getMessage()])) account_response(409, ['error' => $reasons[$error->getMessage()]]);
    if (in_array($error->getMessage(), [
        'weaponNotOwned', 'weaponOwned', 'weaponLevelLocked', 'maxUpgrade',
        'weaponUpgradeLocked', 'skinCreditsError', 'insufficientCredits',
    ], true)) account_response(422, ['error' => $error->getMessage()]);
    error_log('Local account run request failed.');
    account_response(503, ['error' => 'unavailable']);
} catch (PDOException $error) {
    if (($error->errorInfo[1] ?? null) === 1062) account_response(409, ['error' => 'duplicate']);
    error_log('Local account database request failed.');
    account_response(503, ['error' => 'unavailable']);
} catch (Throwable $error) {
    error_log('Local account request failed.');
    account_response(503, ['error' => 'unavailable']);
}
