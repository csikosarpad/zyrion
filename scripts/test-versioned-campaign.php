<?php

require dirname(__DIR__) . DIRECTORY_SEPARATOR . 'api' . DIRECTORY_SEPARATOR . 'save-levels.php';

if (($argv[1] ?? '') === '--save-worker') {
    try {
        save_campaign_body($argv[2], 'worker save', $argv[3]);
        echo 'saved';
    } catch (CampaignConflict $error) {
        echo 'conflict';
    }
    exit;
}

$originalAutoload = getenv('ZYRION_COMPOSER_AUTOLOAD');
putenv('ZYRION_COMPOSER_AUTOLOAD=' . __DIR__ . DIRECTORY_SEPARATOR . 'missing-autoload.php');
try {
    canonical_campaign_json('[]');
    throw new LogicException('Missing canonicalization dependency was accepted.');
} catch (LogicException $error) {
    if ($error->getMessage() !== 'Campaign canonicalization dependencies are unavailable.') throw $error;
} finally {
    putenv($originalAutoload === false
        ? 'ZYRION_COMPOSER_AUTOLOAD' : 'ZYRION_COMPOSER_AUTOLOAD=' . $originalAutoload);
}
echo "PASS: missing canonicalization dependency fails closed\n";

$campaign = json_decode(file_get_contents(dirname(__DIR__) . DIRECTORY_SEPARATOR . 'public'
    . DIRECTORY_SEPARATOR . 'levels.json'), true, 512, JSON_THROW_ON_ERROR);
if (isset($campaign['levels'])) {
    $campaign = $campaign['levels'];
}
$levels = canonical_campaign_json(json_encode(
    $campaign, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR
));
$meta = [
    'schemaVersion' => 1,
    'editorVersion' => '1.0.0',
    'generatedBy' => 'Zyrion Level Editor',
    'validatedAt' => '2026-12-13T19:11:03.051Z',
    'contentHash' => 'sha256:' . hash('sha256', $levels),
];

function envelope(string $levels, array $meta): string
{
    return '{"meta":' . json_encode($meta, JSON_THROW_ON_ERROR) . ',"levels":' . $levels . '}';
}

function check_case(string $name, string $body, ?string $expected_error = null): void
{
    try {
        validate_versioned_campaign($body);
        if ($expected_error !== null) {
            throw new LogicException("$name: expected rejection containing $expected_error");
        }
    } catch (RuntimeException $error) {
        if ($expected_error === null || strpos($error->getMessage(), $expected_error) === false) {
            throw new LogicException("$name: unexpected rejection: " . $error->getMessage());
        }
    } catch (JsonException $error) {
        if ($expected_error !== 'Invalid JSON') {
            throw new LogicException("$name: unexpected invalid JSON: " . $error->getMessage());
        }
    }
    echo "PASS: $name\n";
}

check_case('valid envelope', envelope($levels, $meta));
$stored_body = file_get_contents(dirname(__DIR__) . DIRECTORY_SEPARATOR . 'public' . DIRECTORY_SEPARATOR . 'levels.json');
if ($stored_body === false) {
    throw new RuntimeException('Could not read the stored campaign.');
}
check_case('actual editor campaign', $stored_body);
$object_meta = json_encode($meta, JSON_THROW_ON_ERROR);
check_case(
    'escaped keys and whitespace',
    '{"lev\u0065ls" : '
        . $levels . ' , "meta":' . $object_meta . '}'
);
check_case('unknown root property', '{"decoy":{},"meta":' . $object_meta . ',"levels":' . $levels . '}', 'unexpected property');
$extra_meta = $meta;
$extra_meta['extra'] = true;
check_case('unknown metadata property', envelope($levels, $extra_meta), 'unexpected property');
$spaced_levels = " [ \n" . substr($levels, 1, -1) . "\n ] ";
check_case('hash ignores whitespace inside levels', '{"meta":' . json_encode($meta)
    . ',"levels":' . $spaced_levels . '}');
check_case('changed formatting preserves hash', envelope(str_replace('":', '" :', $levels), $meta));
check_case('changed content invalidates hash', envelope(str_replace('"bossHealth":', '"bossHealth":1,"unused":', $levels), $meta), 'digest does not match');
check_case('nested duplicate key rejected', envelope(str_replace('"bossHealth":', '"bossHealth":1,"bossHealth":', $levels), $meta), 'Duplicate');
check_case('duplicate levels', '{"levels":[],"lev\u0065ls":' . $levels . ',"meta":' . $object_meta . '}', 'Duplicate');
check_case('duplicate metadata', '{"levels":' . $levels . ',"meta":{"schemaVersion":1,"schema\u0056ersion":1}}', 'Duplicate');
check_case('missing levels', '{"meta":' . $object_meta . '}', 'levels:');
check_case('levels object', '{"meta":' . $object_meta . ',"levels":{}}', 'levels:');
check_case('bare campaign', $levels, 'envelope');
check_case('malformed JSON', '{"meta":', 'Invalid JSON');

foreach ([
    ['schemaVersion', 2, 'schemaVersion'],
    ['schemaVersion', '1', 'schemaVersion'],
    ['editorVersion', " \t", 'editorVersion'],
    ['editorVersion', "\u{00a0}\u{feff}", 'editorVersion'],
    ['editorVersion', 1, 'editorVersion'],
    ['generatedBy', 'other', 'generatedBy'],
    ['validatedAt', '2026-02-29T00:00:00Z', 'validatedAt'],
    ['validatedAt', '2026-01-01T24:00:00Z', 'validatedAt'],
    ['validatedAt', '2026-01-01T00:00:00+01:00', 'validatedAt'],
    ['validatedAt', 'yesterday', 'validatedAt'],
    ['contentHash', 'sha256:' . str_repeat('A', 64), 'contentHash'],
    ['contentHash', 'sha256:' . str_repeat('0', 63), 'contentHash'],
    ['contentHash', 'sha256:' . str_repeat('0', 64), 'digest does not match'],
] as [$field, $value, $expected]) {
    $bad_meta = $meta;
    $bad_meta[$field] = $value;
    check_case("$field invalid " . json_encode($value), envelope($levels, $bad_meta), $expected);
    unset($bad_meta[$field]);
    check_case("$field missing", envelope($levels, $bad_meta), $field);
}
$utc_meta = $meta;
$utc_meta['validatedAt'] = '2024-02-29T23:59:59Z';
check_case('UTC leap day', envelope($levels, $utc_meta));

$invalid_campaign = $campaign;
unset($invalid_campaign[0]['waves'][0]['id']);
$invalid_levels = json_encode($invalid_campaign, JSON_THROW_ON_ERROR);
$invalid_meta = $meta;
$invalid_meta['contentHash'] = 'sha256:' . hash('sha256', canonical_campaign_json($invalid_levels));
check_case('legacy wave ID rejected', envelope($invalid_levels, $invalid_meta), 'event ID is required');
$invalid_campaign = $campaign;
$invalid_campaign[0]['gates'][1]['id'] = $invalid_campaign[0]['gates'][0]['id'];
$invalid_levels = json_encode($invalid_campaign, JSON_THROW_ON_ERROR);
$invalid_meta['contentHash'] = 'sha256:' . hash('sha256', canonical_campaign_json($invalid_levels));
check_case('duplicate gate ID rejected', envelope($invalid_levels, $invalid_meta), 'duplicate event ID');
$invalid_campaign = $campaign;
$invalid_campaign[0]['bossHealth'] = 100000;
$invalid_levels = json_encode($invalid_campaign, JSON_THROW_ON_ERROR);
$invalid_meta['contentHash'] = 'sha256:' . hash('sha256', canonical_campaign_json($invalid_levels));
check_case('combat budget enforced', envelope($invalid_levels, $invalid_meta), 'combatBudget');

foreach ([null, '', 'sha256:' . str_repeat('A', 64), 'sha256:' . str_repeat('0', 63)] as $bad_base) {
    try {
        validate_campaign_base($bad_base);
        throw new LogicException('Invalid base header was accepted.');
    } catch (RuntimeException $error) {
        if (strpos($error->getMessage(), 'X-Campaign-Base') === false) {
            throw $error;
        }
    }
}
echo "PASS: base header validation\n";

$directory = getcwd() . DIRECTORY_SEPARATOR . '.campaign-test-' . bin2hex(random_bytes(8));
if (!mkdir($directory)) {
    throw new RuntimeException('Could not create test directory.');
}
$file = $directory . DIRECTORY_SEPARATOR . 'levels.json';
$lock = null;
try {
    $legacy = "original legacy bytes\n";
    file_put_contents($file, $legacy);
    $base = validate_campaign_base('sha256:' . hash('sha256', $legacy));
    try {
        @save_campaign_body($directory . DIRECTORY_SEPARATOR . 'missing' . DIRECTORY_SEPARATOR . 'levels.json', '', $base);
        throw new LogicException('Lock file failure was ignored.');
    } catch (RuntimeException $error) {
        if (strpos($error->getMessage(), 'lock file') === false) {
            throw $error;
        }
    }
    echo "PASS: lock file failure rejected\n";
    save_campaign_body($file, envelope($levels, $meta), $base);
    if (file_get_contents($file) !== envelope($levels, $meta) || file_get_contents($file . '.bak') !== $legacy) {
        throw new LogicException('Save did not preserve the exact body and legacy backup.');
    }
    try {
        save_campaign_body($file, 'stale save', $base);
        throw new LogicException('Stale save was accepted.');
    } catch (CampaignConflict $error) {
        if (file_get_contents($file) !== envelope($levels, $meta) || file_get_contents($file . '.bak') !== $legacy) {
            throw new LogicException('Stale save changed files.');
        }
    }
    echo "PASS: legacy migration, exact bytes and stale save\n";

    $lock = fopen($file . '.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX)) {
        throw new RuntimeException('Could not acquire test lock.');
    }
    $base = 'sha256:' . hash_file('sha256', $file);
    $pipes = [];
    $worker = proc_open([PHP_BINARY, __FILE__, '--save-worker', $file, $base], [
        0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w'],
    ], $pipes);
    if (!is_resource($worker)) {
        throw new RuntimeException('Could not start save worker.');
    }
    fclose($pipes[0]);
    usleep(300000);
    if (!proc_get_status($worker)['running']) {
        throw new LogicException('Save did not wait for the exclusive lock.');
    }
    file_put_contents($file, 'concurrent update');
    flock($lock, LOCK_UN);
    fclose($lock);
    $lock = null;
    $result = stream_get_contents($pipes[1]);
    $errors = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    $status = proc_close($worker);
    if ($status !== 0 || $result !== 'conflict' || $errors !== ''
        || file_get_contents($file) !== 'concurrent update' || file_get_contents($file . '.bak') !== $legacy) {
        throw new LogicException("Lock/check failed: $status $result $errors");
    }
    echo "PASS: concurrent save waits and checks base under lock\n";
} finally {
    if (is_resource($lock)) {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
    foreach (glob($directory . DIRECTORY_SEPARATOR . '*') as $path) {
        unlink($path);
    }
    rmdir($directory);
}
