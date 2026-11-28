import assert from 'node:assert/strict';
import { test } from 'node:test';
import { completedProgress, enemyLoadoutFor, enemyScalingFor, hostileWeaponFor, purchase, segmentHitsCircle, weaponFor } from './rules.ts';
import { Pool } from './Pool.ts';
import type { Progress } from '../types/game-state.ts';
import { format, levelName, text } from '../i18n.ts';

const progress: Progress = { credits: 400, unlockedLevel: 1, weapon: 0, armor: 0, generator: 0, skins: ['cyan'], skin: 'cyan' };

test('fast bullets hit crossed targets but not nearby misses', () => {
  assert.equal(segmentHitsCircle(0, 0, 0, 100, 0, 50, 5), true);
  assert.equal(segmentHitsCircle(0, 0, 0, 100, 6, 50, 5), false);
  assert.equal(segmentHitsCircle(0, 0, 0, 0, 0, 0, 5), true);
});

test('completion unlocks the next level and replay preserves upgrades', () => {
  const upgraded = purchase(progress, 'weapon');
  const completed = completedProgress(upgraded, 1, 2);
  assert.equal(completed.unlockedLevel, 2);
  assert.equal(completed.weapon, 1);
  assert.equal(completed.credits, 250);
  assert.deepEqual(completedProgress(completed, 1, 2), completed);
  assert.throws(() => completedProgress(progress, 2, 2), /Zárolt/);
});

test('purchases cannot overspend or exceed the upgrade cap', () => {
  assert.throws(() => purchase({ ...progress, credits: 149 }, 'weapon'), /kredit/);
  assert.throws(() => purchase({ ...progress, credits: 10000, weapon: 4 }, 'weapon'), /maximális/);
  assert.equal(progress.weapon, 0);
});

test('weapon upgrades select their firing sound at the triple-barrel transition', () => {
  for (const tier of [0, 1]) {
    assert.equal(weaponFor(tier).barrels, 2);
    assert.equal(weaponFor(tier).sound, 'plasma');
  }
  for (const tier of [2, 3, 4]) {
    assert.equal(weaponFor(tier).barrels, 3);
    assert.equal(weaponFor(tier).sound, 'triplePlasma');
  }
});

test('small enemies keep one weapon while the boss has two distinct firing patterns', () => {
  const scout = enemyLoadoutFor('scout');
  const fighter = enemyLoadoutFor('fighter');
  const turret = enemyLoadoutFor('turret');
  for (const loadout of [scout, fighter, turret]) assert.equal(loadout.secondary, null);
  assert.notEqual(hostileWeaponFor(scout.primary).projectile, hostileWeaponFor(fighter.primary).projectile);
  const boss = enemyLoadoutFor('boss');
  assert.ok(boss.secondary);
  const fan = hostileWeaponFor(boss.primary);
  const cannon = hostileWeaponFor(boss.secondary);
  assert.equal(fan.shots, 5);
  assert.equal(cannon.shots, 2);
  assert.notEqual(fan.projectile, cannon.projectile);
  assert.notEqual(fan.cooldown, cannon.cooldown);
  assert.ok(cannon.damage > fan.damage);
});

test('small enemies become stronger near the boss but their stage scaling is bounded', () => {
  const early = enemyScalingFor(progress, 0, 90, 'fighter');
  const middle = enemyScalingFor(progress, 45, 90, 'fighter');
  const late = enemyScalingFor(progress, 90, 90, 'fighter');
  assert.ok(early.healthMultiplier < middle.healthMultiplier && middle.healthMultiplier < late.healthMultiplier);
  assert.ok(early.damageMultiplier < late.damageMultiplier);
  assert.ok(late.cooldownMultiplier < early.cooldownMultiplier);
  assert.deepEqual(enemyScalingFor(progress, 180, 90, 'fighter'), late);
  assert.deepEqual(enemyScalingFor(progress, 0, 90, 'boss'), enemyScalingFor(progress, 90, 90, 'boss'));
});

test('loadout scaling lengthens max-tier boss combat without canceling upgrade benefits', () => {
  let previousTime = Infinity;
  for (let tier = 0; tier <= 4; tier++) {
    const loadout = { ...progress, weapon: tier, armor: tier, generator: tier };
    const scaling = enemyScalingFor(loadout, 90, 90, 'boss');
    const weapon = weaponFor(tier);
    const dps = weapon.damage * weapon.barrels * 60 / weapon.cooldown;
    const defeatTime = 2200 * scaling.healthMultiplier / dps;
    assert.ok(defeatTime < previousTime);
    assert.ok(scaling.healthMultiplier <= 2.25 && scaling.damageMultiplier <= 1.5);
    previousTime = defeatTime;
  }
  assert.ok(previousTime >= 15 && previousTime < 2200 / 60);
});

test('pool reuses released objects instead of allocating replacements', () => {
  const pool = new Pool(2, () => ({ active: false, health: 0 }));
  const first = pool.acquire();
  const second = pool.acquire();
  assert.ok(first);
  assert.ok(second);
  assert.notEqual(first, second);
  first.active = false;
  assert.equal(pool.acquire(), first);
});

test('English localization covers level names, formatted text, and errors', () => {
  assert.equal(levelName('en', 1), 'Neon Harbor');
  assert.equal(levelName('hu', 1), 'Neonkikötő');
  assert.equal(format('en', 'skinLabel', { color: text('en', 'violet') }), 'Violet paint');
  assert.equal(text('en', 'insufficientCredits'), 'Not enough credits.');
  assert.throws(() => levelName('en', 3), /Locked or unknown level/);
});

test('store saves rewards, boss completion, upgrades, and selected skins', async () => {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
    },
  });
  try {
    const { useGameStore } = await import('../store.ts');
    useGameStore.getState().reward(500);
    useGameStore.getState().finish({ won: false, level: 1, score: 1000 });
    assert.equal(useGameStore.getState().progress.unlockedLevel, 1);
    useGameStore.getState().finish({ won: true, level: 1, score: 1000 });
    useGameStore.getState().buy('weapon');
    useGameStore.getState().selectSkin('violet');
    const saved = data.get('zyrion.progress.v1');
    assert.ok(saved);
    assert.deepEqual(JSON.parse(saved), {
      credits: 250, unlockedLevel: 2, weapon: 1, armor: 0, generator: 0,
      skins: ['cyan', 'violet'], skin: 'violet',
    });
    assert.equal(useGameStore.getState().error, null);
    useGameStore.getState().setLanguage('en');
    assert.equal(data.get('zyrion.language'), 'en');
    assert.equal(useGameStore.getState().language, 'en');
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
