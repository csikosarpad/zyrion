import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import canonicalize from 'canonicalize';
import { CORE_CONFIG } from '@/game/config/config';
import { getLevelCatalogIssues } from '@/game/levels';
import { createCampaign, validateCampaign } from '@/shared/campaignValidation';
import { ENEMY_ESCAPE_Y, enemyProfileFor, enemySpawnY } from '@/game/rules';
import { zonedWaveBounds } from '@/game/world/WaveSpawns';
import { spawnZones, type Level, type Wave } from '@/types/game-state';

const campaign: Level[] = (await validateCampaign(JSON.parse(readFileSync('public/levels.json', 'utf8')))).levels;
const cases: { name: string; campaign: Level[]; valid: boolean; serverValid?: boolean; error?: RegExp }[] = [
  { name: 'existing campaign', campaign, valid: true },
];
const weights: Record<Wave['kind'], number> = { scout: 1, fighter: 2, heavy: 4, bomber: 3, turret: 8, raider: 2, backstabber: 2, hook: 2 };
const timing = CORE_CONFIG.timing;

for (const kind of ['scout', 'fighter', 'heavy', 'bomber', 'turret', 'raider', 'backstabber'] as const) {
  const travel = kind === 'raider' || kind === 'backstabber'
    ? 10 : (ENEMY_ESCAPE_Y - enemySpawnY(1)) / enemyProfileFor(kind).speed / timing.framesPerSecond;
  const boundary = travel + 2 * timing.maximumDeltaTime / timing.framesPerSecond;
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

for (const [count, valid] of [[19, true], [20, false]] as const) {
  const fixture = structuredClone(campaign);
  const level = fixture[3]!;
  level.gates = [];
  level.bossHealth = (350 - count * weights.hook - 21 * weights.fighter) * 100;
  level.waves = [
    { id: 'persistent', at: 0, count, kind: 'hook' },
    { id: 'later', at: 100, count: 21, kind: 'fighter' },
  ];
  cases.push({ name: `persistent hooks ${valid ? 'fit' : 'overflow'} later`, campaign: fixture, valid });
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

for (const kind of ['scout', 'fighter', 'heavy', 'bomber', 'turret', 'raider', 'backstabber', 'hook'] as const) {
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

const canonicalInputs = [
  JSON.stringify(campaign, null, 2),
  '{"z":1.0,"a":1e-6,"x":1e+21,"negative":-0,"fraction":333333333.33333329}',
  '{"\\ufb33":"ש","\\ud83d\\ude02":"😂","text":"\\u2028\\u2029 / \\n","empty":{},"list":[]}',
];
const canonicalOutput: unknown = JSON.parse(execSync('php scripts/test-campaign-canonicalization.php', {
  input: JSON.stringify(canonicalInputs), encoding: 'utf8',
}));
assert.deepEqual(canonicalOutput, canonicalInputs.map(input => canonicalize(JSON.parse(input))));
console.log('PASS: PHP and JavaScript canonical JSON parity');

const unicodeCampaign = structuredClone(campaign);
unicodeCampaign[0]!.name.en = 'Harbor 😂 \u2028';
const fixture = await createCampaign(unicodeCampaign, 'parity-test');
const reverseKeys = (_key: string, value: unknown): unknown => {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value).reverse());
  }
  return value;
};
const envelopeInputs = [
  JSON.stringify(fixture, reverseKeys, 2).replace(/"id": 1(?=[,\r\n])/, '"id": 1e0'),
  JSON.stringify(fixture),
];
assert.ok(envelopeInputs[0]!.includes('"id": 1e0'));
const envelopeOutput: unknown = JSON.parse(execSync('php scripts/test-campaign-canonicalization.php --envelopes', {
  input: JSON.stringify(envelopeInputs), encoding: 'utf8',
}));
assert.deepEqual(envelopeOutput, envelopeInputs.map(() => canonicalize(fixture.levels)));
console.log('PASS: PHP accepts reordered, reformatted JavaScript-hashed campaigns');
