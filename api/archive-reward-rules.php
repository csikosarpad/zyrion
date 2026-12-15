<?php

declare(strict_types=1);

require_once __DIR__ . '/save-levels.php';
require_once __DIR__ . '/lib/reward-rules-archive.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, 'Only POST is supported.');
}
if (!request_is_https()) respond(400, 'HTTPS is required.');
if (!origin_matches_request_host()) respond(403, 'Same-origin requests only.');
if (!preg_match('/^application\/json(?:\s*;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) {
    respond(415, 'Content-Type must be application/json.');
}
if (isset($_SERVER['CONTENT_LENGTH']) && (int)$_SERVER['CONTENT_LENGTH'] > 8192) {
    respond(413, 'Reward rules exceed the maximum size.');
}

$config_file = __DIR__ . '/config.php';
if (!is_file($config_file)) respond(503, 'Online editor is not configured.');
$config = require $config_file;
$token = is_array($config) ? ($config['token'] ?? null) : null;
if (!is_string($token) || strlen($token) < 32 || strpos($token, 'REPLACE_WITH_RANDOM_TOKEN') !== false) {
    respond(503, 'Online editor token is not configured securely.');
}
if (!preg_match('/^Bearer\s+(.+)$/i', trim(request_authorization_header()), $matches)
    || !hash_equals($token, trim($matches[1]))) {
    respond(401, 'A valid editor token is required.');
}

$body = file_get_contents('php://input', false, null, 0, 8193);
if ($body === false) respond(400, 'Could not read the request body.');
if (strlen($body) > 8192) respond(413, 'Reward rules exceed the maximum size.');
try {
    validate_reward_rules($body);
} catch (InvalidArgumentException $error) {
    respond(422, $error->getMessage());
}

try {
    $db = open_campaign_archive_database($config, (string)($_SERVER['DOCUMENT_ROOT'] ?? ''));
    if ($db === null) respond(503, 'Archive is not configured.');
    $db->beginTransaction();
    $hash = archive_reward_rules($db, $body);
    $db->commit();
} catch (Throwable $error) {
    if (isset($db) && $db instanceof PDO && $db->inTransaction()) $db->rollBack();
    error_log('Zyrion reward rules archival failed.');
    respond(503, 'Reward rules archive is unavailable.');
}
header('X-Reward-Rules-Hash: ' . $hash);
respond(200, 'Reward rules archived.');
