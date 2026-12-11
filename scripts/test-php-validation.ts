import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CORE_CONFIG } from '@/game/config/config';
import { validateLevelCatalog, getLevelCatalogIssues } from '@/game/levels';
import { ENEMY_ESCAPE_Y, enemyProfileFor, enemySpawnY } from '@/game/rules';
import type { Level, Wave } from '@/types/game-state';

const campaign: Level[] = validateLevelCatalog(JSON.parse(readFileSync('public/levels.json', 'utf8')));
const cases: { name: string; campaign: Level[]; valid: boolean }[] = [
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
      { at: 0, count: 40, kind },
      { at: boundary + offset, count: 21, kind: 'fighter' },
    ];
    cases.push({ name: `${kind} ${valid ? 'after' : 'at'} boundary`, campaign: fixture, valid });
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
  if (item.valid) assert.equal(result, null, `${item.name}: PHP`);
  else assert.match(String(result), /levels\[3\]\.waves\[1\]: overlapping waves/, `${item.name}: PHP`);
  console.log(`PASS: ${item.name}`);
}
