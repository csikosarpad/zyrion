import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playerSpecialHits, defaultWeapons, equipWeapon, purchaseWeapon, applyDefenseDamage, beamContact, bossCombatPhase, bossHoverOffset, circleContactFraction, completedProgress, enemyBaseHealth, enemyHorizontalOffset, enemyLoadoutFor, enemyScalingFor, gateActiveSeconds, gatePhase, gateSoundActive, GATE_DAMAGE_PER_SECOND, hostileShotAngle, hostileWeaponFor, purchase, segmentHitsCircle, spectralWaveHits, turnTowards, weaponFor } from './rules.ts';
import { Pool } from './Pool.ts';
import type { Progress } from '../types/game-state.ts';
import { biomeName, format, isLanguage, languages, levelName, normalizeLanguage, text } from '../i18n.ts';
import hu from '../locales/hu.ts';
import en from '../locales/en.ts';
import de from '../locales/de.ts';
import { isValidLevel, levels } from './levels.ts';

const progress: Progress = { credits: 400, unlockedLevel: 1, weapon: 0, armor: 0, generator: 0, skins: ['cyan'], skin: 'cyan' };

test('level validation rejects malformed or unordered wave schedules', () => {
  const level = levels[0];
  assert.ok(level);
  const wave = level.waves[0];
  assert.ok(wave);

  assert.equal(isValidLevel(level), true);
  assert.equal(isValidLevel(null), false);
  assert.equal(isValidLevel({ ...level, terrain: null }), false);
  assert.equal(isValidLevel({ ...level, duration: 0 }), false);
  assert.equal(isValidLevel({ ...level, name: { hu: 'Pálya', en: '', de: 'Level' } }), false);
  assert.equal(isValidLevel({ ...level, waves: [...level.waves].reverse() }), false);
  assert.equal(isValidLevel({ ...level, waves: [{ ...wave, at: level.duration }] }), false);
  assert.equal(isValidLevel({ ...level, waves: [{ ...wave, count: 0 }] }), false);
  assert.equal(isValidLevel({ ...level, waves: [{ ...wave, count: 41 }] }), false);
});

test('spectral rings catch swept crossings on every side without an escape gap', () => {
  for (const [x, y] of [[-100, 0], [100, 0], [0, -100], [0, 100]] as const) {
    assert.equal(spectralWaveHits(x, y, x, y, 50, 150), true);
  }
  assert.equal(spectralWaveHits(-50, 0, -150, 0, 100, 100), true);
  assert.equal(spectralWaveHits(-100, 0, -100, 0, 10, 20), false);
  assert.equal(spectralWaveHits(0, 0, 0, 0, 90, 110), false);
  assert.equal(spectralWaveHits(-100, 0, -106, 0, 100, 106), true);
});

test('player waves sweep both sides up to 320px and bombs use a 220px blast radius', () => {
  const wave = { kind: 'energyWave', x: 100, y: 400, previousDistance: 55, distance: 320 } as const;
  assert.equal(playerSpecialHits(wave, 250, 400, 250, 400, 27), true);
  assert.equal(playerSpecialHits(wave, -220, 400, -220, 400, 27), true);
  assert.equal(playerSpecialHits(wave, 447, 400, 447, 400, 27), true);
  assert.equal(playerSpecialHits(wave, 447.01, 400, 447.01, 400, 27), false);
  assert.equal(playerSpecialHits(wave, 200, 550, 200, 550, 27), false);
  assert.equal(playerSpecialHits(wave, 250, 300, 250, 500, 27), true);
  assert.equal(playerSpecialHits({ ...wave, previousDistance: 319 }, 440, 400, 450, 400, 27), true);
  const bomb = { ...wave, kind: 'bomb' } as const;
  assert.equal(playerSpecialHits(bomb, 347, 400, 347, 400, 27), true);
  assert.equal(playerSpecialHits(bomb, 347.01, 400, 347.01, 400, 27), false);
});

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

test('the three fleets keep one small-enemy weapon and two distinct boss weapons', () => {
  const bosses = new Set<string>();
  for (const level of levels) {
    for (const kind of ['scout', 'fighter', 'turret'] as const) {
      assert.equal(enemyLoadoutFor(kind, level.fleet).secondary, null);
    }
    const boss = enemyLoadoutFor('boss', level.fleet);
    assert.ok(boss.secondary);
    bosses.add(boss.primary);
    assert.notEqual(hostileWeaponFor(boss.primary).projectile, hostileWeaponFor(boss.secondary).projectile);
    assert.notEqual(hostileWeaponFor(boss.primary).cooldown, hostileWeaponFor(boss.secondary).cooldown);
  }
  assert.equal(bosses.size, 3);
  assert.equal(hostileWeaponFor(enemyLoadoutFor('fighter', 'fortress').primary).shots, 3);
  assert.equal(hostileWeaponFor(enemyLoadoutFor('turret', 'fortress').primary).shots, 2);
  const green = hostileWeaponFor(enemyLoadoutFor('scout', 'reactor').primary);
  assert.equal(green.projectile, 'greenLaser');
  assert.ok(green.speed > hostileWeaponFor('laser').speed);
  const reactorTurret = hostileWeaponFor(enemyLoadoutFor('turret', 'reactor').primary);
  assert.equal(reactorTurret.shots, 3);
  for (const [fleet, oldSpeed] of [['harbor', 3.8], ['fortress', 3.8], ['reactor', 2.8]] as const) {
    const turret = hostileWeaponFor(enemyLoadoutFor('turret', fleet).primary);
    assert.equal(turret.projectile, 'turretBolt');
    assert.ok(turret.speed >= oldSpeed * 2);
  }
  assert.equal(hostileWeaponFor('bossAssault').projectile, 'flak');
  assert.equal(hostileWeaponFor('bossAssault').speed, 3.8);
});

test('reactor reinforcements are assigned to compatible waves without changing other fleets', () => {
  const variants = new Set<string>();
  for (const level of levels) {
    for (const wave of level.waves) {
      if (!wave.variant) continue;
      assert.equal(level.fleet, 'reactor');
      assert.equal(wave.kind, wave.variant === 'dart' ? 'scout' : 'fighter');
      variants.add(wave.variant);
    }
  }
  assert.deepEqual([...variants].sort(), ['dart', 'gunship', 'winged']);
});

test('boss combat phases switch exactly at half and thirty percent of remaining armor', () => {
  assert.equal(bossCombatPhase(501, 1000), 0);
  assert.equal(bossCombatPhase(500, 1000), 1);
  assert.equal(bossCombatPhase(301, 1000), 1);
  assert.equal(bossCombatPhase(300, 1000), 2);
  const assault = hostileWeaponFor('bossAssault');
  assert.equal(assault.shots, 3);
  assert.equal(assault.projectile, 'flak');
});

test('continuous boss contact charges only the swept contact duration from either direction', () => {
  assert.equal(circleContactFraction(0, 0, 0, 0, 1), 1);
  assert.equal(circleContactFraction(2, 0, 2, 0, 1), 0);
  assert.equal(circleContactFraction(-2, 0, 2, 0, 1), 0.5);
  assert.equal(circleContactFraction(2, 0, -2, 0, 1), 0.5);
  assert.equal(circleContactFraction(-2, 1, 2, 1, 1), 0);
  assert.equal(circleContactFraction(-2, 0, 0, 0, 1), 0.5);
});

test('the ring fires eight evenly spaced rotating rays while aimed spreads track the player', () => {
  const ring = hostileWeaponFor(enemyLoadoutFor('boss', 'fortress').primary);
  assert.equal(ring.shots, 8);
  for (let index = 0; index < ring.shots; index++) {
    const angle = hostileShotAngle(ring, 0.7, 0, index);
    assert.ok(Math.abs(angle - index * Math.PI / 4) < 1e-10);
    assert.equal(hostileShotAngle(ring, 2.2, 0, index), angle);
    assert.ok(Math.abs(hostileShotAngle(ring, 0.7, 120, index) - angle - 1) < 1e-10);
  }
  for (const kind of ['tripleCannon', 'reactorFan', 'wideCannon'] as const) {
    const weapon = hostileWeaponFor(kind);
    const center = (weapon.shots - 1) / 2;
    assert.equal(hostileShotAngle(weapon, 0.7, 120, center), 0.7);
    assert.ok(Math.abs(hostileShotAngle(weapon, 0.7, 120, 0)
      + hostileShotAngle(weapon, 0.7, 120, weapon.shots - 1) - 1.4) < 1e-10);
  }
});

test('fortress fighters zigzag and reactor hover starts smoothly after boss arrival', () => {
  const quarter = 35 * Math.PI / 2;
  assert.equal(enemyHorizontalOffset('fighter', 'fortress', 0), 0);
  assert.ok(Math.abs(enemyHorizontalOffset('fighter', 'fortress', quarter) - 48) < 1e-10);
  assert.ok(Math.abs(enemyHorizontalOffset('fighter', 'fortress', quarter * 3) + 48) < 1e-10);
  for (let age = 0; age < 3600; age += 5) {
    assert.ok(Math.abs(enemyHorizontalOffset('fighter', 'fortress', age)) <= 48);
    assert.equal(enemyHorizontalOffset('turret', 'reactor', age), 0);
    assert.ok(Math.abs(bossHoverOffset('reactor', age)) <= 22);
    assert.equal(bossHoverOffset('harbor', age), 0);
    assert.equal(bossHoverOffset('fortress', age), 0);
  }
  assert.equal(bossHoverOffset('reactor', 179), 0);
  assert.equal(bossHoverOffset('reactor', 180), 0);
  assert.ok(bossHoverOffset('reactor', 180.01) > 0 && bossHoverOffset('reactor', 180.01) < 0.003);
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

test('later-stage small ships have more armor and 15 percent more base damage per level', () => {
  for (const kind of ['scout', 'fighter'] as const) {
    const early = enemyScalingFor(progress, 0, 90, kind, 1);
    for (const level of [2, 3]) {
      const later = enemyScalingFor(progress, 0, 90, kind, level);
      assert.ok(enemyBaseHealth(kind, level) > enemyBaseHealth(kind, level - 1));
      assert.ok(Math.abs(later.damageMultiplier / early.damageMultiplier - (1 + (level - 1) * 0.15)) < 1e-10);
    }
    const baseWeapon = weaponFor(0);
    const upgraded = { ...progress, weapon: 4 };
    const upgradedWeapon = weaponFor(4);
    const baseTime = enemyBaseHealth(kind, 3) * enemyScalingFor(progress, 0, 150, kind, 3).healthMultiplier
      / (baseWeapon.damage * baseWeapon.barrels / baseWeapon.cooldown);
    const upgradedTime = enemyBaseHealth(kind, 3) * enemyScalingFor(upgraded, 0, 150, kind, 3).healthMultiplier
      / (upgradedWeapon.damage * upgradedWeapon.barrels / upgradedWeapon.cooldown);
    assert.ok(upgradedTime < baseTime);
  }
  for (const kind of ['boss', 'turret'] as const) {
    assert.deepEqual(enemyScalingFor(progress, 0, 90, kind, 3), enemyScalingFor(progress, 0, 90, kind, 1));
  }
});

test('loadout scaling lengthens max-tier boss combat without canceling upgrade benefits', () => {
  let previousTime = Infinity;
  for (let tier = 0; tier <= 4; tier++) {
    const loadout = { ...progress, weapon: tier, armor: tier, generator: tier };
    const scaling = enemyScalingFor(loadout, 90, 90, 'boss');
    const weapon = weaponFor(tier);
    const dps = weapon.damage * weapon.barrels * 60 / weapon.cooldown;
    const defeatTime = 2200 * 1.25 * scaling.healthMultiplier / dps;
    assert.ok(defeatTime < previousTime);
    assert.ok(scaling.healthMultiplier <= 2.25 && scaling.damageMultiplier <= 1.5);
    previousTime = defeatTime;
  }
  assert.ok(previousTime >= 19 && previousTime < 46);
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

test('turret heads take the shortest turn across the angle boundary without overshooting', () => {
  const current = Math.PI - 0.05;
  const target = -Math.PI + 0.05;
  assert.ok(turnTowards(current, target, 0.04) > current);
  assert.ok(Math.abs(turnTowards(0, 0.02, 0.04) - 0.02) < 1e-10);
  const atThirtyFps = turnTowards(0, 1, 0.08);
  const atSixtyFps = turnTowards(turnTowards(0, 1, 0.04), 1, 0.04);
  assert.equal(atThirtyFps, atSixtyFps);
});

test('energy gates warn without damage, then activate for two seconds in each six-second cycle', () => {
  assert.equal(gatePhase('periodic', 2.99), 'off');
  assert.equal(gatePhase('periodic', 3), 'warning');
  assert.equal(gatePhase('periodic', 4), 'active');
  assert.equal(gatePhase('periodic', 6), 'off');
  assert.equal(gateActiveSeconds('periodic', 3, 4), 0);
  assert.ok(Math.abs(gateActiveSeconds('periodic', 3.99, 4.01) - 0.01) < 1e-10);
  assert.ok(Math.abs(gateActiveSeconds('periodic', 5.99, 6.01) - 0.01) < 1e-10);
  assert.equal(gateActiveSeconds('periodic', 0, 18), 6);
  assert.equal(gatePhase('constant', 2), 'active');
});

test('gate audio is active only for an active beam intersecting the viewport', () => {
  assert.equal(gateSoundActive('constant', 0, -12, 24), false);
  assert.equal(gateSoundActive('constant', 0, -11.99, 24), true);
  assert.equal(gateSoundActive('constant', 0, 1292, 24), false);
  assert.equal(gateSoundActive('constant', 0, 1291.99, 24), true);
  assert.equal(gateSoundActive('periodic', 3.99, 500, 24), false);
  assert.equal(gateSoundActive('periodic', 4, 500, 24), true);
  assert.equal(gateSoundActive('periodic', 6, 500, 24), false);
});
test('gate exposure catches crossings without damaging safe detours or charging an entire crossing frame', () => {
  assert.equal(beamContact(600, -100, 600, 100, 64, 426, 26), null);
  assert.deepEqual(beamContact(200, -100, 200, 100, 64, 426, 26), [0.37, 0.63]);
  assert.deepEqual(beamContact(200, 0, 200, 0, 64, 426, 26), [0, 1]);
  assert.equal(beamContact(200, 27, 200, 27, 64, 426, 26), null);
  const damageAt = (steps: number) => {
    let damage = 0;
    for (let i = 0; i < steps; i++) {
      const contact = beamContact(200, -100 + i * 200 / steps, 200, -100 + (i + 1) * 200 / steps, 64, 426, 26);
      if (contact) damage += GATE_DAMAGE_PER_SECOND * gateActiveSeconds('constant', (i + contact[0]) / steps, (i + contact[1]) / steps);
    }
    return damage;
  };
  for (const steps of [20, 30, 60, 120]) assert.ok(Math.abs(damageAt(steps) - 23.4) < 1e-9);
});

test('continuous gate damage drains shield first at 90 per second and boss overflow reaches armor', () => {
  for (const steps of [30, 60, 120]) {
    const player = { health: 100, maxHealth: 100, shield: 60, maxShield: 60 };
    for (let i = 0; i < steps; i++) applyDefenseDamage(player, GATE_DAMAGE_PER_SECOND / steps);
    assert.equal(player.shield, 0);
    assert.ok(Math.abs(player.health - 70) < 1e-9);
  }
  const boss = { health: 2200, maxHealth: 2200, shield: 550, maxShield: 550 };
  applyDefenseDamage(boss, 500);
  assert.equal(boss.health, 2200);
  applyDefenseDamage(boss, 100);
  assert.equal(boss.shield, 0);
  assert.equal(boss.health, 2150);
  applyDefenseDamage(boss, 10000);
  assert.equal(boss.health, 0);
});

test('English localization covers level names, formatted text, and errors', () => {
  const harbor = levels.find(level => level.id === 1);
  const reactor = levels.find(level => level.id === 3);
  assert.ok(harbor);
  assert.ok(reactor);
  assert.equal(levelName('en-US', harbor.name), 'Neon Harbor');
  assert.equal(levelName('hu-HU', harbor.name), 'Neonkikötő');
  assert.equal(levelName('en-US', reactor.name), 'Emerald Reactor');
  assert.equal(levelName('hu-HU', reactor.name), 'Smaragd-reaktor');
  assert.equal(biomeName('en-US', reactor.biome), 'REACTOR COMPLEX');
  assert.equal(format('en-US', 'sectors', { count: '03' }), '03 SECTORS');
  assert.equal(format('en-US', 'skinLabel', { color: text('en-US', 'violet') }), 'Violet paint');
  assert.equal(text('en-US', 'insufficientCredits'), 'Not enough credits.');
});

test('German localization covers the HUD, formatted text and errors with matching placeholders', () => {
  const harbor = levels.find(level => level.id === 1);
  const reactor = levels.find(level => level.id === 3);
  assert.ok(harbor);
  assert.ok(reactor);
  assert.equal(levelName('de-DE', harbor.name), 'Neonhafen');
  assert.equal(levelName('de-DE', reactor.name), 'Smaragdreaktor');
  assert.equal(text('de-DE', 'hull'), 'PANZERUNG');
  assert.equal(format('de-DE', 'skinLabel', { color: text('de-DE', 'violet') }), 'Lackierung: Violett');
  assert.equal(format('de-DE', 'result', { score: '1.234' }), 'Punktzahl: 1.234. Verdiente Credits bleiben erhalten.');
  const dictionaries = { hu, en, de };
  const source = new Map(Object.entries(hu));
  for (const [language, dictionary] of Object.entries(dictionaries)) {
    for (const [key, value] of Object.entries(dictionary)) {
      const placeholders = value.match(/\{[^}]+\}/g)?.sort() ?? [];
      const original = source.get(key);
      assert.ok(original);
      assert.deepEqual(placeholders, original.match(/\{[^}]+\}/g)?.sort() ?? [], `${language}.${key}`);
    }
  }
});

test('locale tags are canonical BCP 47 values with explicit casing', () => {
  assert.deepEqual(languages, ['hu-HU', 'en-US', 'de-DE']);
  assert.equal(isLanguage('en-US'), true);
  assert.equal(isLanguage('en-us'), false);
  assert.equal(normalizeLanguage('en-us'), 'en-US');
  assert.equal(normalizeLanguage('de-DE'), 'de-DE');
  assert.equal(normalizeLanguage('en-GB'), null);
  assert.equal(normalizeLanguage('invalid_locale'), null);
});

test('store saves rewards, boss completion, upgrades, and selected skins', async () => {
  const data = new Map<string, string>([['zyrion.language', 'de']]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
    },
  });
  try {
    const { useGameStore } = await import('../store.ts');
    assert.equal(useGameStore.getState().language, 'de-DE');
    assert.equal(data.get('zyrion.language'), 'de-DE');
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
      ...defaultWeapons,
    });
    assert.equal(useGameStore.getState().error, null);
    const oldModuleUrl = new URL('../store.ts?two-level-save', import.meta.url).href;
    const oldModule: typeof import('../store.ts') = await import(oldModuleUrl);
    const oldStore = oldModule.useGameStore;
    assert.deepEqual(oldStore.getState().progress, JSON.parse(saved));
    assert.equal(oldStore.getState().saveBlocked, false);
    oldStore.getState().finish({ won: true, level: 2, score: 2000 });
    const thirdLevelProgress = { ...JSON.parse(saved), unlockedLevel: 3 };
    assert.deepEqual(oldStore.getState().progress, thirdLevelProgress);
    oldStore.getState().finish({ won: true, level: 3, score: 3000 });
    oldStore.getState().finish({ won: true, level: 1, score: 1000 });
    assert.deepEqual(oldStore.getState().progress, thirdLevelProgress);
    const newModuleUrl = new URL('../store.ts?three-level-save', import.meta.url).href;
    const newModule: typeof import('../store.ts') = await import(newModuleUrl);
    assert.deepEqual(newModule.useGameStore.getState().progress, thirdLevelProgress);
    assert.equal(newModule.useGameStore.getState().saveBlocked, false);
    data.set('zyrion.progress.v1', JSON.stringify({
      ...thirdLevelProgress, primaryWeapon: undefined, secondaryWeapon: undefined, ownedWeapons: undefined,
    }));
    const legacyModule: typeof import('../store.ts') = await import(new URL('../store.ts?legacy-loadout', import.meta.url).href);
    assert.deepEqual(legacyModule.useGameStore.getState().progress, thirdLevelProgress);
    assert.equal(legacyModule.useGameStore.getState().saveBlocked, false);
    legacyModule.useGameStore.getState().reward(750);
    legacyModule.useGameStore.getState().buyWeapon('kinetic');
    legacyModule.useGameStore.getState().buyWeapon('energyWave');
    legacyModule.useGameStore.getState().selectWeapon('plasma');
    const purchased = legacyModule.useGameStore.getState().progress;
    assert.equal(purchased.credits, 200);
    assert.equal(purchased.weapon, 1);
    assert.equal(purchased.secondaryWeapon, 'energyWave');
    const equippedModule: typeof import('../store.ts') = await import(new URL('../store.ts?equipped-loadout', import.meta.url).href);
    assert.deepEqual(equippedModule.useGameStore.getState().progress, purchased);
    const originalError = console.error;
    const errors: unknown[][] = [];
    console.error = (...args: unknown[]) => { errors.push(args); };
    try {
      const invalid = [
        { primaryWeapon: undefined }, { primaryWeapon: 'bomb' }, { secondaryWeapon: 'bomb' },
        { ownedWeapons: ['plasma', 'unknown'] }, { ownedWeapons: ['plasma', 'plasma'] },
        { ownedWeapons: ['kinetic', 'energyWave'] },
      ];
      for (let i = 0; i < invalid.length; i++) {
        const raw = JSON.stringify({ ...purchased, ...invalid[i] });
        data.set('zyrion.progress.v1', raw);
        const module: typeof import('../store.ts') = await import(new URL(`../store.ts?invalid-loadout-${i}`, import.meta.url).href);
        assert.equal(module.useGameStore.getState().saveBlocked, true);
        assert.equal(module.useGameStore.getState().error, 'saveLoadError');
        module.useGameStore.getState().reward(10);
        assert.equal(data.get('zyrion.progress.v1'), raw);
      }
      assert.equal(errors.length, invalid.length);
    } finally { console.error = originalError; }
    useGameStore.getState().setLanguage('en-US');
    assert.equal(data.get('zyrion.language'), 'en-US');
    assert.equal(useGameStore.getState().language, 'en-US');
    useGameStore.getState().setLanguage('de-DE');
    assert.equal(data.get('zyrion.language'), 'de-DE');
    assert.equal(useGameStore.getState().language, 'de-DE');
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
