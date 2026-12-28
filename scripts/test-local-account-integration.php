<?php

declare(strict_types=1);

require __DIR__ . '/../api/lib/database.php';
require __DIR__ . '/../api/lib/campaign-archive.php';
require __DIR__ . '/../api/lib/reward-rules-archive.php';

if (PHP_SAPI !== 'cli' || $argc !== 2 || !is_file($argv[1])) {
    throw new RuntimeException('An isolated local test database configuration is required.');
}
$config = require $argv[1];
if (!is_array($config) || ($config['database'] ?? null) !== 'zyrion_test'
    || ($config['host'] ?? null) !== '127.0.0.1') {
    throw new RuntimeException('An isolated local test database configuration is required.');
}
$admin = open_database($config);
$database = 'zyrion_test_' . bin2hex(random_bytes(12));
$created = false;
$server = null;
$configFile = null;
$serverLog = null;

function local_request(string $address, array $body, array &$cookies, ?string $csrf = null, ?string $origin = null): array
{
    $header = "Content-Type: application/json\r\nOrigin: " . ($origin ?? "http://$address") . "\r\n";
    if ($cookies !== []) {
        $parts = [];
        foreach ($cookies as $name => $value) $parts[] = "$name=$value";
        $header .= 'Cookie: ' . implode('; ', $parts) . "\r\n";
    }
    if ($csrf !== null) $header .= "X-CSRF-Token: $csrf\r\n";
    $context = stream_context_create(['http' => [
        'method' => 'POST', 'ignore_errors' => true, 'timeout' => 10,
        'header' => $header, 'content' => json_encode($body, JSON_THROW_ON_ERROR),
    ]]);
    $response = file_get_contents("http://$address/api/local-account.php", false, $context);
    $headers = function_exists('http_get_last_response_headers')
        ? http_get_last_response_headers() : (${'http_response_header'} ?? []);
    if ($response === false || !isset($headers[0])) throw new RuntimeException('Local account request failed.');
    foreach ($headers as $line) {
        if (preg_match('/\ASet-Cookie:\s*([^=]+)=([^;]*)/i', $line, $match)) {
            $cookies[$match[1]] = $match[2];
        }
    }
    return [$headers[0], json_decode($response, true, 16, JSON_THROW_ON_ERROR), $headers];
}

function expect_status(array $response, int $status): void
{
    if (!str_contains($response[0], " $status ")) {
        throw new RuntimeException("Unexpected local account response status; expected $status.");
    }
}

try {
    $admin->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4");
    $created = true;
    $db = open_database(array_replace($config, ['database' => $database]));
    foreach (['001-accounts.sql', '002-login-rate-limits.sql', '003-account-sessions.sql',
        '004-campaign-archive.sql', '005-reward-rules-archive.sql', '008-account-settings.sql',
        '009-account-progress.sql', '010-account-difficulties.sql', '011-account-levels.sql', '012-account-runs.sql',
        '013-account-equipment.sql'] as $file) {
        $sql = file_get_contents(__DIR__ . '/../api/migrations/' . $file);
        if ($sql === false) throw new RuntimeException('Could not read the migration.');
        $db->exec($sql);
    }
    $campaign = file_get_contents(__DIR__ . '/../public/levels.json');
    $rules = file_get_contents(__DIR__ . '/../public/reward-rules.json');
    if ($campaign === false || $rules === false) throw new RuntimeException('Could not read the test campaign and rewards.');
    $db->beginTransaction();
    $campaignHash = archive_campaign($db, $campaign);
    $rulesHash = archive_reward_rules($db, $rules);
    $db->commit();
    $levels = json_decode($campaign, true, 512, JSON_THROW_ON_ERROR)['levels'];
    $target = 'enemy:' . $levels[0]['waves'][0]['id'] . ':0';
    $configFile = tempnam(sys_get_temp_dir(), 'zyrion-account-config-');
    $serverLog = tempnam(sys_get_temp_dir(), 'zyrion-account-log-');
    if ($configFile === false || $serverLog === false) throw new RuntimeException('Could not create temporary files.');
    $configBody = '<?php return array_replace(require ' . var_export(realpath($argv[1]), true)
        . ', ' . var_export(['database' => $database], true) . ');';
    if (file_put_contents($configFile, $configBody) !== strlen($configBody)) {
        throw new RuntimeException('Could not prepare the test configuration.');
    }
    $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $errstr);
    if ($socket === false) throw new RuntimeException('Could not reserve a local port.');
    $address = stream_socket_get_name($socket, false);
    fclose($socket);
    if (!is_string($address)) throw new RuntimeException('Could not determine the local port.');
    $environment = getenv();
    $environment['ZYRION_LOCAL_ACCOUNT'] = '1';
    $environment['ZYRION_LOCAL_ACCOUNT_CONFIG'] = $configFile;
    $environment['ZYRION_LOCAL_ACCOUNT_RATE_KEY'] = bin2hex(random_bytes(32));
    $server = proc_open([PHP_BINARY, '-S', $address, __DIR__ . '/local-account-router.php'], [
        0 => ['pipe', 'r'], 1 => ['file', $serverLog, 'a'], 2 => ['file', $serverLog, 'a'],
    ], $pipes, null, $environment);
    if (!is_resource($server)) throw new RuntimeException('Could not start the local account server.');
    fclose($pipes[0]);
    $ready = false;
    for ($attempt = 0; $attempt < 50; $attempt++) {
        $connection = @stream_socket_client("tcp://$address", $errno, $errstr, 0.2);
        if ($connection !== false) { fclose($connection); $ready = true; break; }
        usleep(100000);
    }
    if (!$ready) throw new RuntimeException('Local account server did not start.');
    $blocked = @file_get_contents("http://$address/.env.deploy.local");
    if ($blocked !== false) throw new RuntimeException('The local server exposed an unrelated file.');

    $one = [];
    expect_status(local_request($address, ['action' => 'register'], $one, null, 'http://example.invalid'), 403);
    expect_status(local_request($address, [
        'action' => 'register', 'username' => 'bad:name', 'email' => 'pilot@example.test',
        'password' => 'a-strong-test-password',
    ], $one), 422);
    $registration = local_request($address, [
        'action' => 'register', 'username' => 'TestPilot', 'email' => 'pilot@example.test',
        'password' => 'a-strong-test-password',
    ], $one);
    expect_status($registration, 200);
    if (($registration[1]['username'] ?? null) !== 'TestPilot'
        || !isset($one['zyrion_local_session'], $one['zyrion_local_csrf'])
        || !preg_grep('/\ASet-Cookie: zyrion_local_session=.*HttpOnly.*SameSite=Strict/i', $registration[2])) {
        throw new RuntimeException('Registration did not issue the expected protected cookies.');
    }
    $csrf = $one['zyrion_local_csrf'];
    $duplicate = [];
    expect_status(local_request($address, [
        'action' => 'register', 'username' => 'testpilot', 'email' => 'other@example.test',
        'password' => 'a-strong-test-password',
    ], $duplicate), 409);
    expect_status(local_request($address, ['action' => 'session'], $one, str_repeat('0', 64)), 403);
    expect_status(local_request($address, ['action' => 'session'], $one, $csrf), 200);
    expect_status(local_request($address, ['action' => 'settings_read', 'expectedUsername' => 'Other'], $one, $csrf), 401);
    $run = [
        'id' => '00000000-0000-4000-8000-000000000001', 'campaignHash' => $campaignHash, 'rulesHash' => $rulesHash,
        'difficulty' => 'easy', 'level' => 1, 'score' => 100, 'won' => false, 'defeatedTargets' => [$target],
    ];
    $runRequest = ['action' => 'run_submit', 'expectedUsername' => 'TestPilot', 'run' => $run];
    expect_status(local_request($address, $runRequest, $one), 403);
    $runRequest['expectedUsername'] = 'Other';
    expect_status(local_request($address, $runRequest, $one, $csrf), 401);
    $runRequest['expectedUsername'] = 'TestPilot';
    $runRequest['run']['rulesHash'] = 'sha256:' . str_repeat('0', 64);
    $pending = local_request($address, $runRequest, $one, $csrf);
    expect_status($pending, 409);
    if (($pending[1]['error'] ?? null) !== 'unknown_version') throw new RuntimeException('Unknown run version was not pending.');
    $runRequest['run'] = $run;
    $firstRun = local_request($address, $runRequest, $one, $csrf);
    expect_status($firstRun, 200);
    $retry = local_request($address, $runRequest, $one, $csrf);
    if ($retry[1] !== $firstRun[1] || ($firstRun[1]['status'] ?? null) !== 'saved') {
        throw new RuntimeException('An account run HTTP retry was not idempotent.');
    }
    $runRequest['run']['score']++;
    $conflictingRun = local_request($address, $runRequest, $one, $csrf);
    expect_status($conflictingRun, 409);
    if (($conflictingRun[1]['error'] ?? null) !== 'run_conflict') throw new RuntimeException('Run ID conflict was not reported.');
    $runRequest['run'] = $run;
    $settings = ['language' => 'hu-HU', 'audio' => ['enabled' => false, 'musicVolume' => 0.1, 'effectsVolume' => 0.3]];
    $saved = local_request($address, [
        'action' => 'settings_write', 'expectedUsername' => 'TestPilot', 'revision' => null, 'settings' => $settings,
    ], $one, $csrf);
    expect_status($saved, 200);
    $revision = $saved[1]['revision'] ?? null;
    if (!is_string($revision)) throw new RuntimeException('Settings revision was not returned.');
    expect_status(local_request($address, [
        'action' => 'settings_write', 'expectedUsername' => 'TestPilot', 'revision' => null, 'settings' => $settings,
    ], $one, $csrf), 409);

    $two = [];
    expect_status(local_request($address, ['action' => 'login', 'username' => 'TestPilot', 'password' => 'wrong'], $two), 401);
    expect_status(local_request($address, [
        'action' => 'login', 'username' => 'testpilot', 'password' => 'a-strong-test-password',
    ], $two), 200);
    $secondDeviceRun = local_request($address, $runRequest, $two, $two['zyrion_local_csrf']);
    if ($secondDeviceRun[1] !== $firstRun[1]) {
        throw new RuntimeException('An account run retry from a second session did not match.');
    }
    $progressRequest = ['action' => 'progress_read', 'expectedUsername' => 'TestPilot'];
    expect_status(local_request($address, $progressRequest, $two), 403);
    $progress = local_request($address, $progressRequest, $two, $two['zyrion_local_csrf']);
    expect_status($progress, 200);
    if (($progress[1]['progress']['credits'] ?? null) !== $firstRun[1]['credits']
        || count($progress[1]['history'] ?? []) !== 1) throw new RuntimeException('Account progression was not restored.');
    if (($progress[1]['progress']['primaryWeapon'] ?? null) !== 'kinetic'
        || ($progress[1]['progress']['ownedWeapons'] ?? null) !== ['kinetic']) {
        throw new RuntimeException('New accounts must begin with the kinetic weapon.');
    }
    $equipmentRequest = [
        'action' => 'equipment_change', 'expectedUsername' => 'TestPilot',
        'revision' => $progress[1]['revision'], 'command' => ['kind' => 'upgrade', 'value' => 'armor'],
    ];
    $notEnough = local_request($address, $equipmentRequest, $two, $two['zyrion_local_csrf']);
    expect_status($notEnough, 422);
    if (($notEnough[1]['error'] ?? null) !== 'insufficientCredits') throw new RuntimeException('An unaffordable upgrade was accepted.');
    $victory = $runRequest;
    $victory['run']['id'] = '00000000-0000-4000-8000-000000000002';
    $victory['run']['won'] = true;
    $victory['run']['defeatedTargets'] = ['boss'];
    expect_status(local_request($address, $victory, $two, $two['zyrion_local_csrf']), 200);
    expect_status(local_request($address, $equipmentRequest, $two, $two['zyrion_local_csrf']), 409);
    $progress = local_request($address, $progressRequest, $two, $two['zyrion_local_csrf']);
    if (($progress[1]['progress']['campaignProgress']['difficulties']['easy']['unlockedLevel'] ?? null) !== $levels[1]['id']
        || !in_array('plasma', $progress[1]['progress']['ownedWeapons'] ?? [], true)
        || ($progress[1]['progress']['primaryWeapon'] ?? null) !== 'kinetic') {
        throw new RuntimeException('Account victory did not unlock the next level and weapon.');
    }
    $equipmentRequest['revision'] = $progress[1]['revision'];
    $upgraded = local_request($address, $equipmentRequest, $two, $two['zyrion_local_csrf']);
    expect_status($upgraded, 200);
    if (($upgraded[1]['progress']['armor'] ?? null) !== 1
        || ($upgraded[1]['progress']['credits'] ?? null) !== $progress[1]['progress']['credits'] - 150) {
        throw new RuntimeException('Account equipment upgrade did not deduct the server price.');
    }
    expect_status(local_request($address, $equipmentRequest, $one, $csrf), 409);
    $restoredProgress = local_request($address, $progressRequest, $one, $csrf);
    if ($restoredProgress[1] !== $upgraded[1]) throw new RuntimeException('Equipment was not restored in a separate session.');
    $fund = $db->prepare('UPDATE zyrion_account_economy SET credits = 20000 WHERE account_id = (SELECT id FROM zyrion_accounts WHERE username = ?)');
    $fund->execute(['TestPilot']);
    if ($fund->rowCount() !== 1) throw new RuntimeException('Could not fund the defense upgrade test.');
    $defense = local_request($address, $progressRequest, $two, $two['zyrion_local_csrf']);
    expect_status($defense, 200);
    foreach (['armor', 'generator'] as $upgrade) {
        for ($tier = $defense[1]['progress'][$upgrade]; $tier < 9; $tier++) {
            $equipmentRequest['revision'] = $defense[1]['revision'];
            $equipmentRequest['command']['value'] = $upgrade;
            $next = local_request($address, $equipmentRequest, $two, $two['zyrion_local_csrf']);
            expect_status($next, 200);
            if (($next[1]['progress'][$upgrade] ?? null) !== $tier + 1
                || ($next[1]['progress']['credits'] ?? null) !== $defense[1]['progress']['credits'] - 150 * ($tier + 1)) {
                throw new RuntimeException('Defense upgrades did not reach MK.10 at the expected price.');
            }
            $defense = $next;
        }
        $equipmentRequest['revision'] = $defense[1]['revision'];
        $capped = local_request($address, $equipmentRequest, $two, $two['zyrion_local_csrf']);
        expect_status($capped, 422);
        if (($capped[1]['error'] ?? null) !== 'maxUpgrade') throw new RuntimeException('Defense upgraded beyond MK.10.');
    }
    $restoredDefense = local_request($address, $progressRequest, $one, $csrf);
    expect_status($restoredDefense, 200);
    if ($restoredDefense[1] !== $defense[1]) throw new RuntimeException('MK.10 defenses were not restored in a separate session.');
    $read = local_request($address, ['action' => 'settings_read', 'expectedUsername' => 'TestPilot'], $two, $two['zyrion_local_csrf']);
    expect_status($read, 200);
    if (($read[1]['revision'] ?? null) !== $revision || ($read[1]['settings'] ?? null) !== $settings) {
        throw new RuntimeException('Settings were not restored in a separate session.');
    }
    $other = [];
    expect_status(local_request($address, [
        'action' => 'register', 'username' => 'OtherPilot', 'email' => 'other@example.test',
        'password' => 'another-test-password',
    ], $other), 200);
    $otherRead = local_request($address, [
        'action' => 'settings_read', 'expectedUsername' => 'OtherPilot',
    ], $other, $other['zyrion_local_csrf']);
    expect_status($otherRead, 200);
    if (($otherRead[1]['settings'] ?? null) !== null || ($otherRead[1]['revision'] ?? null) !== null) {
        throw new RuntimeException('Settings leaked across different accounts.');
    }
    expect_status(local_request($address, $runRequest, $other, $other['zyrion_local_csrf']), 401);
    $runRequest['expectedUsername'] = 'OtherPilot';
    $otherRun = local_request($address, $runRequest, $other, $other['zyrion_local_csrf']);
    expect_status($otherRun, 200);
    if (($otherRun[1]['credits'] ?? null) !== ($firstRun[1]['credits'] ?? null)) {
        throw new RuntimeException('Account runs were not isolated.');
    }
    expect_status(local_request($address, [
        'action' => 'settings_write', 'expectedUsername' => 'TestPilot', 'revision' => $revision, 'settings' => $settings,
    ], $other, $other['zyrion_local_csrf']), 401);
    $oldSession = $one;
    expect_status(local_request($address, ['action' => 'logout', 'expectedUsername' => 'TestPilot'], $one, $csrf), 200);
    expect_status(local_request($address, ['action' => 'session'], $oldSession, $csrf), 401);
    expect_status(local_request($address, ['action' => 'session'], $two, $two['zyrion_local_csrf']), 200);
    echo "PASS: local account HTTP, sessions, CSRF, account isolation, settings and runs\n";
    $uiEnvironment = getenv();
    $uiEnvironment['VITE_LOCAL_ACCOUNT'] = '1';
    $uiEnvironment['ZYRION_LOCAL_ACCOUNT_PORT'] = substr($address, strrpos($address, ':') + 1);
    $ui = proc_open(['node', __DIR__ . '/test-local-account-ui.mjs'], [
        0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w'],
    ], $uiPipes, dirname(__DIR__), $uiEnvironment);
    if (!is_resource($ui)) throw new RuntimeException('Could not start the account UI test.');
    fclose($uiPipes[0]);
    $output = stream_get_contents($uiPipes[1]);
    $errors = stream_get_contents($uiPipes[2]);
    fclose($uiPipes[1]);
    fclose($uiPipes[2]);
    $uiStatus = proc_close($ui);
    if ($uiStatus !== 0) throw new RuntimeException("Account UI test failed: $errors");
    echo $output;
} finally {
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    if (is_string($configFile) && is_file($configFile)) unlink($configFile);
    if (is_string($serverLog) && is_file($serverLog)) unlink($serverLog);
    if ($created) $admin->exec("DROP DATABASE `$database`");
}
