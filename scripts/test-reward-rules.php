<?php

declare(strict_types=1);

require __DIR__ . '/../api/lib/run-reconciliation.php';

$body = file_get_contents(__DIR__ . '/../public/reward-rules.json');
if ($body === false) throw new RuntimeException('Could not read the generated reward rules.');
validate_reward_rules($body);
$legacyBody = '{"version":1,"algorithm":"scaled-floor-then-repeat-floor","completedRewards":"none",'
    . '"baseRewards":{"scout":10,"fighter":15,"heavy":25,"bomber":30,"turret":35,"boss":150,"gate":35},'
    . '"difficultyPercent":{"easy":100,"normal":115,"hard":130,"nightmare":150},'
    . '"repeatCreditPercent":35,"repeatXpPercent":35}' . "\n";
validate_reward_rules($legacyBody);
$legacy = json_decode($legacyBody, true, 32, JSON_THROW_ON_ERROR);

$new = $legacy;
$new['version'] = 2;
$new['baseRewards']['raider'] = 20;
$new['baseRewards']['backstabber'] = 25;
$new['baseRewards']['hook'] = 30;
$encode = static fn (array $rules): string =>
    json_encode($rules, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
validate_reward_rules($encode($new));

$invalid = [];
$missing = $new;
unset($missing['baseRewards']['hook']);
$invalid[] = $missing;
$extra = $legacy;
$extra['baseRewards']['raider'] = 20;
$invalid[] = $extra;
$wrongVersion = $new;
$wrongVersion['version'] = 3;
$invalid[] = $wrongVersion;
$badReward = $new;
$badReward['baseRewards']['backstabber'] = -1;
$invalid[] = $badReward;
foreach ($invalid as $rules) {
    try {
        validate_reward_rules($encode($rules));
        throw new LogicException('Invalid reward rules were accepted.');
    } catch (InvalidArgumentException $error) {
        // Expected.
    }
}

$level = [
    'waves' => [
        ['id' => 'old', 'kind' => 'scout', 'count' => 1],
        ['id' => 'new', 'kind' => 'raider', 'count' => 2],
        ['id' => 'ambush', 'kind' => 'backstabber', 'count' => 1],
        ['id' => 'intercept', 'kind' => 'hook', 'count' => 1],
    ],
    'gates' => [['id' => 'gate-one']],
];
$expected = [
    'boss' => $new['baseRewards']['boss'],
    'enemy:old:0' => $new['baseRewards']['scout'],
    'enemy:new:0' => 20,
    'enemy:new:1' => 20,
    'enemy:ambush:0' => 25,
    'enemy:intercept:0' => 30,
    'gate:gate-one' => $new['baseRewards']['gate'],
];
if (reward_targets_for_level($level, $new['baseRewards']) !== $expected) {
    throw new LogicException('Version 2 target rewards are incorrect.');
}
try {
    reward_targets_for_level($level, $legacy['baseRewards']);
    throw new LogicException('Incompatible campaign and rules were accepted.');
} catch (InvalidArgumentException $error) {
    if ($error->getMessage() !== 'Campaign and reward rules are incompatible.') throw $error;
}
$level['waves'] = [$level['waves'][0]];
if (reward_targets_for_level($level, $legacy['baseRewards']) !== [
    'boss' => $legacy['baseRewards']['boss'],
    'enemy:old:0' => $legacy['baseRewards']['scout'],
    'gate:gate-one' => $legacy['baseRewards']['gate'],
]) {
    throw new LogicException('Legacy target rewards changed.');
}
echo "PASS: versioned reward rules and campaign compatibility\n";
