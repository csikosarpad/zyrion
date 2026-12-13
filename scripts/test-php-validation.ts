import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CORE_CONFIG } from '@/game/config/config';
import { getLevelCatalogIssues } from '@/game/levels';
import { validateCampaign } from '@/shared/campaignValidation';
import { ENEMY_ESCAPE_Y, enemyProfileFor, enemySpawnY } from '@/game/rules';
import { zonedWaveBounds } from '@/game/WaveSpawns';
import { spawnZones, type Level, type Wave } from '@/types/game-state';

const campaign: Level[] = (await validateCampaign(JSON.parse(readFileSync('public/levels.json', 'utf8')))).levels;
const cases: { name: string; campaign: Level[]; valid: boolean; serverValid?: boolean; error?: RegExp }[] = [
  { name: 'existing campaign', campaign, valid: true },
];
const weights: Record<Wave['kind'], number> = { scout: 1, fighter: 2, heavy: 4, bomber: 3, turret: 8 };
const timing = CORE_CONFIG.timing;

for (const kind of ['scout', 'fighter', 'heavy', 'bomber', 'turret'] as const) {
  const boundary = (ENEMY_ESCAPE_Y - enemySpawnY(1)) / enemyProfileFor(kind).speed
    / timing.framesPerSecond + 2 * timing.maximumDeltaTime / timing.framesPerSecond;
  for (const [offset, valid] of [[0, false], [0.001, true]] as const) {
    const fixture = structuredClone(campaign);
    const level = fixture[3]!;
    level.gates = [];
    level.bossHealth = Math.max(1, 350 - 40 * weights[kind] - 42) * 100;
    level.waves = [
      { id: 'first', at: 0, count: 40, kind },
      { id: 'second', at: boundary + offset, count: 21, kind: 'fighter' },
    ];
    cases.push({ name: `${kind} ${valid ? 'after' : 'at'} boundary`, campaign: fixture, valid });
  }
}

for (const kind of ['waves', 'gates'] as const) {
  const missing = structuredClone(campaign);
  delete missing[0]![kind][0]!.id;
  cases.push({ name: `${kind} legacy ID needs migration`, campaign: missing, valid: true,
    serverValid: false, error: /\.id: event ID is required/ });
  const duplicate = structuredClone(campaign);
  duplicate[0]![kind][1]!.id = duplicate[0]![kind][0]!.id;
  cases.push({ name: `${kind} duplicate ID`, campaign: duplicate, valid: false, error: /\.id: duplicate/ });
  const invalid = structuredClone(campaign);
  invalid[0]![kind][0]!.id = 'bad:id';
  cases.push({ name: `${kind} invalid ID`, campaign: invalid, valid: false, error: /\.id: invalid/ });
}

for (const [name, kind, count, zone, valid] of [
  ['left scouts fit', 'scout', 2, 'left', true],
  ['left scouts overflow', 'scout', 5, 'left', false],
  ['left turrets overflow', 'turret', 2, 'left', false],
  ['full turrets fit', 'turret', 2, 'full', true],
  ['invalid zone', 'scout', 1, 'unknown', false],
  ['null zone', 'scout', 1, null, false],
] as const) {
  const fixture = structuredClone(campaign);
  Object.assign(fixture[0]!.waves[0]!, { kind, count, zone });
  // Keep the combat budget unchanged so the case isolates spawn-zone validation.
  fixture[0]!.bossHealth += (5 - count * weights[kind]) * 100;
  cases.push({ name, campaign: fixture, valid, error: /levels\[0\]\.waves\[0\]\.zone/ });
}

for (const kind of ['scout', 'fighter', 'heavy', 'bomber', 'turret'] as const) {
  for (const zone of spawnZones) {
    let maximum = 0;
    for (let count = 1; count <= 40; count++) {
      const { min, max } = zonedWaveBounds(kind, count, zone);
      if (max > min) maximum = count;
    }
    for (const [count, valid] of [[maximum, true], [maximum + 1, false]] as const) {
      const fixture = structuredClone(campaign);
      Object.assign(fixture[3]!.waves[0]!, { kind, count, zone });
      fixture[3]!.bossHealth += (7 - count * weights[kind]) * 100;
      cases.push({
        name: `${kind} ${zone} ${valid ? 'maximum' : 'overflow'}`,
        campaign: fixture, valid, error: /levels\[3\]\.waves\[0\]\.zone/,
      });
    }
  }
}

for (const item of cases) {
  assert.equal(getLevelCatalogIssues(item.campaign).length === 0, item.valid, `${item.name}: TypeScript`);
}

const output = execSync('php scripts/test-level-validation.php', {
  input: JSON.stringify(cases.map(item => item.campaign)),
  encoding: 'utf8',
});
const results: unknown = JSON.parse(output);
assert.ok(Array.isArray(results));
assert.equal(results.length, cases.length);
for (const [index, item] of cases.entries()) {
  const result: unknown = results[index];
  if (item.serverValid ?? item.valid) assert.equal(result, null, `${item.name}: PHP`);
  else assert.match(String(result), item.error ?? /levels\[3\]\.waves\[1\]: overlapping waves/, `${item.name}: PHP`);
  console.log(`PASS: ${item.name}`);
}
