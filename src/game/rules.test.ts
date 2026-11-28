import assert from 'node:assert/strict';
import { test } from 'node:test';
import { completedProgress, purchase, segmentHitsCircle, weaponFor } from './rules.ts';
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
