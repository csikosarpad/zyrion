<?php

declare(strict_types=1);

require __DIR__ . '/../api/lib/database.php';
require __DIR__ . '/../api/lib/campaign-archive.php';
require __DIR__ . '/../api/lib/reward-rules-archive.php';

if (PHP_SAPI !== 'cli' || $argc !== 2 || !is_file($argv[1])) {
    throw new RuntimeException('An isolated local account test configuration is required.');
}
$config = require $argv[1];
if (!is_array($config) || ($config['host'] ?? null) !== '127.0.0.1'
    || !preg_match('/\Azyrion_test_[a-zA-Z0-9_]+\z/', $config['database'] ?? '')) {
    throw new RuntimeException('Only a dedicated local zyrion_test_ database may be prepared.');
}
load_campaign_canonicalizer();
$db = open_database($config);
$migrations = [
    '001-accounts.sql' => 'zyrion_accounts',
    '002-login-rate-limits.sql' => 'zyrion_login_rate_limits',
    '003-account-sessions.sql' => 'zyrion_account_sessions',
    '004-campaign-archive.sql' => 'zyrion_campaign_archive',
    '005-reward-rules-archive.sql' => 'zyrion_reward_rules_archive',
    '008-account-settings.sql' => 'zyrion_account_settings',
    '009-account-progress.sql' => 'zyrion_account_economy',
    '010-account-difficulties.sql' => 'zyrion_account_difficulties',
    '011-account-levels.sql' => 'zyrion_account_levels',
    '012-account-runs.sql' => 'zyrion_account_runs',
    '013-account-equipment.sql' => 'zyrion_account_equipment',
];
$exists = $db->prepare('SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?');
foreach ($migrations as $file => $table) {
    $exists->execute([$table]);
    if ((int)$exists->fetchColumn() !== 0) continue;
    $sql = file_get_contents(__DIR__ . '/../api/migrations/' . $file);
    if ($sql === false) throw new RuntimeException('Could not read the migration.');
    $db->exec($sql);
    echo "Installed $file\n";
}
$campaign = file_get_contents(__DIR__ . '/../public/levels.json');
$rules = file_get_contents(__DIR__ . '/../public/reward-rules.json');
if ($campaign === false || $rules === false) throw new RuntimeException('Run versions are unavailable.');
$db->beginTransaction();
try {
    archive_campaign($db, $campaign);
    archive_reward_rules($db, $rules);
    $db->commit();
} catch (Throwable $error) {
    if ($db->inTransaction()) $db->rollBack();
    throw $error;
}
echo "Local account test database is ready; existing accounts and saves were preserved.\n";
