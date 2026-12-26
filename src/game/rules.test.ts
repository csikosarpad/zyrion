import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { LoadoutSummary } from '@/LoadoutSummary';
import { Container, DOMAdapter, Graphics, Sprite, Texture, TextureSource, type Renderer } from 'pixi.js';
import { EnergyGates } from '@/game/world/EnergyGates';
import { EnemySimulation, type EnemyActor } from '@/game/enemies/EnemySimulation';
import { EnemySpawner } from '@/game/enemies/EnemySpawner';
import { EnemyCombat, type EnemyDamageTarget } from '@/game/enemies/EnemyCombat';
import { EnemyDefense } from '@/game/enemies/EnemyDefense';
import { EnemyFire } from '@/game/enemies/EnemyFire';
import { AmbushWarnings } from '@/game/enemies/AmbushWarnings';
import { resetSpecialEnemyMotion, specialEnemyCanFire, specialEnemyEscaped, updateSpecialEnemyMotion, type SpecialEnemyMotion } from '@/game/enemies/SpecialEnemyMotion';
import { ProjectileSystem } from '@/game/combat/ProjectileSystem';
import { RunLifecycle } from '@/game/RunLifecycle';
import { gateRewardId, RunRewards, waveRewardId } from '@/game/progression/RunRewards';
import { rewardRulesSnapshot, serializeRewardRules } from '@/game/progression/RewardRules';
import { RunDefeats } from '@/game/progression/RunDefeats';
import { summarizeRunHistory } from '@/game/progression/RunHistory';
import { createPlaytestSession, playtestPresets } from '@/game/PlaytestSession';
import { defaultLevelId, difficultyAvailability, levelRewardEligibility, newCampaignProgress } from '@/game/progression/CampaignProgress';
import { startAutoScroll } from '@/autoScroll';
import { PlayerSimulation } from '@/game/PlayerSimulation';
import { chooseDemoSkill, DemoPilot, demoLoadout, type DemoWorld } from '@/game/DemoPilot';
import { HostileBombSystem } from '@/game/combat/HostileBombSystem';
import { PlayerSpecials } from '@/game/combat/PlayerSpecials';
import { SpecialHitSystem } from '@/game/combat/SpecialHitSystem';
import { OutroPresentation } from '@/game/OutroPresentation';
import { ExplosionSystem } from '@/game/ExplosionSystem';
import { BlockEffects } from '@/game/BlockEffects';
import { WreckSystem } from '@/game/WreckSystem';
import { SpectralWaves } from '@/game/combat/SpectralWaves';
import { applyEnemyDamage, damageGatePole, frontlineCalibrationUnlocked, kineticOverdriveCooldown, loadoutDps, playerDamageMultiplier, playerDefenseFor, playerSpecialHits, playerWeaponPower, playerWeaponPowerFraction, primaryWeaponForProgress, secondaryWeaponFor, secondaryWeaponForProgress, defaultWeapons, equipWeapon, purchaseWeapon, applyDefenseDamage, applyPickup, isPickupUseful, bossCombatPhase, bossHoverOffset, completedProgress, enemyBaseHealth, enemyHorizontalOffset, enemyLoadoutFor, enemyProfileFor, enemyScalingFor, enemySpriteScale, EXPLOSION_FRAME_TIME, gateActiveSeconds, gatePhase, gateSoundActive, GATE_DAMAGE_PER_SECOND, HEIGHT, hostileShotAngle, hostileWeaponFor, MAX_ENEMY_POOL_SIZE, purchase, spectralPatternsFor, spectralWaveHits, steerBomberBomb, TERRAIN_SCROLL_SPEED, weaponFor } from '@/game/rules';
import { grantCampaignWeapons, primaryDamageMultiplier, primaryShotAngle, primaryShotWidth, unlockedWeaponUpgrade, weaponAvailable } from '@/game/rules';
import { beamContact, circleContactFraction, segmentCircleEntry, segmentHitsCircle, turnTowards } from '@/game/shared/geometry';
import { Pool } from '@/game/shared/Pool';
import { PickupSystem } from '@/game/PickupSystem';
import { WaveScheduler } from '@/game/world/WaveScheduler';
import { WaveSpawns } from '@/game/world/WaveSpawns';
import { retainAssetsUnlessDisposed, SharedSheetOwner } from '@/game/assets/AssetLifecycle';
import { Input } from '@/game/Input';
import { acquireSaveSession } from '@/game/SaveSession';
import { nextWaveOrientation, waveDirections } from '@/game/waveDirections';
import { CORE_CONFIG } from '@/game/config/config';
import { spawnZones, type DifficultyProgress, type LocalRunRecord, type Progress, type RunCampaign, type Wave } from '@/types/game-state';
import type { PlayerSpecial, ProjectileKind } from '@/types/weapon';
import { HitGlow, type ProjectileVisual } from '@/game/visuals';
import { biomeName, format, formatDefeats, isLanguage, languages, levelName, normalizeLanguage, text } from '@/i18n';
import { calculateLevelCombatPoints, combatBudgetRange } from '@/game/level-budget';
import hu from '@/locales/hu';
import en from '@/locales/en';
import de from '@/locales/de';
import levelData from '../../public/levels.json' with { type: 'json' };
import { campaignNeedsEventIds, getCampaignContentHash, getLevelCatalogIssues, isValidLevel, levels, loadLevelCatalog, validateLevelCatalog } from '@/game/levels';
import { canonicalCampaignData, campaignContentHash, createCampaign, serializeCampaign, validateCampaign } from '@/shared/campaignValidation';

levels.push(...(await validateCampaign(levelData)).levels);

const progress: Progress = { credits: 400, xp: 0, campaignProgress: newCampaignProgress(), armor: 0, generator: 0, skins: ['cyan'], skin: 'cyan', ...defaultWeapons };
const easyRun: RunCampaign = { difficulty: 'easy', levelIds: levels.map(level => level.id), contentHash: levelData.meta.contentHash };
const easyRunFor = (count: number): RunCampaign => ({ ...easyRun, levelIds: easyRun.levelIds.slice(0, count) });

test('special enemy motion enters from either side and follows the player before leaving', () => {
  const motion: SpecialEnemyMotion = { kind: 'raider', side: 1, age: 0, originX: 0, x: 0, y: 0, rotation: 0 };
  for (const side of [-1, 1] as const) {
    resetSpecialEnemyMotion(motion, 'raider', side, side === 1 ? 250 : 720 - 250, 600);
    const startX = motion.x;
    updateSpecialEnemyMotion(motion, 10, 800);
    assert.equal(motion.x, startX + side * 40);
    assert.equal(motion.y, 620);
    assert.equal(specialEnemyEscaped(motion), false);
    updateSpecialEnemyMotion(motion, 300, 800);
    assert.equal(specialEnemyEscaped(motion), true);
  }
});

test('backstabber accelerates upward consistently across delta sizes and resets on reuse', () => {
  const first: SpecialEnemyMotion = { kind: 'raider', side: 1, age: 0, originX: 0, x: 0, y: 0, rotation: 0 };
  const second = { ...first };
  resetSpecialEnemyMotion(first, 'backstabber', 1, 300, 600);
  resetSpecialEnemyMotion(second, 'backstabber', 1, 300, 600);
  updateSpecialEnemyMotion(first, 200, 600);
  for (let i = 0; i < 200; i++) updateSpecialEnemyMotion(second, 1, 600);
  assert.equal(first.y, second.y);
  assert.ok(first.y < HEIGHT);
  assert.equal(specialEnemyEscaped(first), false);
  updateSpecialEnemyMotion(first, 200, 600);
  assert.equal(specialEnemyEscaped(first), true);
  resetSpecialEnemyMotion(first, 'backstabber', -1, 500, 300);
  assert.deepEqual([first.age, first.x, first.y, first.rotation], [0, 500, HEIGHT + 70, Math.PI]);
});

test('hook continuously returns after its lower and upper turns from either side', () => {
  for (const side of [-1, 1] as const) {
    const motion: SpecialEnemyMotion = { kind: 'hook', side, age: 0, originX: 0, x: 0, y: 0, rotation: 0 };
    resetSpecialEnemyMotion(motion, 'hook', side, side === 1 ? 150 : 570, 0);
    updateSpecialEnemyMotion(motion, 1, 0);
    assert.equal(motion.y, -61);
    assert.equal(specialEnemyCanFire(motion, 0, 0), false);
    assert.equal(specialEnemyEscaped(motion), false);
    const approach = (HEIGHT * 2 / 3 + 70) / 9;
    updateSpecialEnemyMotion(motion, approach - 1 + Math.PI * 70 / 18, 0);
    assert.ok(Math.abs(motion.y - (HEIGHT * 2 / 3 + 70)) < 1e-8);
    assert.ok(Math.abs(motion.x - (motion.originX + side * 70)) < 1e-8);
    updateSpecialEnemyMotion(motion, Math.PI * 70 / 18 + 1, 0);
    assert.ok(motion.y < HEIGHT * 2 / 3);
    assert.equal(specialEnemyCanFire(motion, 0, 0), true);
    assert.equal(specialEnemyEscaped(motion), false);
    updateSpecialEnemyMotion(motion, approach - 1 + Math.PI * 70 / 18, 0);
    assert.ok(Math.abs(motion.y + 140) < 1e-8);
    assert.equal(specialEnemyCanFire(motion, 0, 0), false);
    updateSpecialEnemyMotion(motion, Math.PI * 70 / 18 + 1, 0);
    assert.ok(Math.abs(motion.y + 61) < 1e-8);
    assert.ok(Math.abs(motion.x - motion.originX) < 1e-8);
    assert.equal(specialEnemyEscaped(motion), false);
  }
});

test('fast interceptor keeps its health and fires on repeated passes during normal simulation', () => {
  const enemy = simulationEnemy('hook', 0, -70);
  resetSpecialEnemyMotion(enemy.specialMotion, 'hook', 1, 150, 1000);
  const shots: number[] = [];
  const simulation = new EnemySimulation('harbor', {
    moveEvasive: (_enemy, x) => x,
    fireWeapon: target => shots.push(target.sprite.y),
    launchBomberBomb: () => assert.fail('interceptor cannot launch bombs'),
    launchSpectralWave: () => assert.fail('interceptor cannot launch spectral waves'),
    damagePlayer: () => assert.fail('distant interceptor must not collide with the player'),
    removeEnemy: target => { target.active = false; },
    shouldStop: () => false,
  });
  enemy.health = 42;
  for (let frame = 0; frame < 800 && enemy.active; frame++) {
    simulation.update([enemy], 1, frame, { x: 700, y: 1100 }, 700, 1100);
  }
  assert.equal(enemy.active, true);
  assert.equal(enemy.health, 42);
  assert.ok(shots.length >= 3);
  assert.ok(shots.every(y => y > 100 && y < HEIGHT * 2 / 3));
});

test('interceptor survives player contact and keeps its existing health', () => {
  const enemy = simulationEnemy('hook', 0, 0);
  resetSpecialEnemyMotion(enemy.specialMotion, 'hook', 1, 150, 1000);
  updateSpecialEnemyMotion(enemy.specialMotion, 40, 1000);
  enemy.sprite.position.set(enemy.specialMotion.x, enemy.specialMotion.y);
  enemy.health = 32;
  let contacts = 0;
  const simulation = new EnemySimulation('harbor', {
    moveEvasive: (_enemy, x) => x,
    fireWeapon: () => {},
    launchBomberBomb: () => assert.fail('unexpected bomb'),
    launchSpectralWave: () => assert.fail('unexpected wave'),
    damagePlayer: () => { contacts++; },
    removeEnemy: () => assert.fail('contact must not remove the interceptor'),
    shouldStop: () => false,
  });
  simulation.update([enemy], 1, 1, { x: enemy.sprite.x, y: enemy.sprite.y }, enemy.sprite.x, enemy.sprite.y);
  assert.equal(contacts, 1);
  assert.equal(enemy.active, true);
  assert.equal(enemy.health, 32);
});

test('special enemy warning and travel fit the campaign pool reservation', () => {
  for (const kind of ['raider', 'backstabber'] as const) {
    for (const x of [70, 359, 360, 650]) {
      const motion: SpecialEnemyMotion = { kind, side: 1, age: 0, originX: 0, x: 0, y: 0, rotation: 0 };
      resetSpecialEnemyMotion(motion, kind, x < 360 ? 1 : -1, x, 700);
      let frames = kind === 'backstabber' ? 48 : 0;
      while (!specialEnemyEscaped(motion) && frames <= 600) {
        updateSpecialEnemyMotion(motion, 1, 700);
        frames++;
      }
      assert.ok(frames <= 600, `${kind} at ${x} exceeded the 10-second reservation`);
    }
  }
});

test('ambush warning remains fixed for 0.8 seconds and clears without spawning', () => {
  const warnings = new AmbushWarnings();
  const spawned: { x: number; id: string }[] = [];
  const spawn = (x: number, id: string) => spawned.push({ x, id });
  try {
    warnings.schedule(260, 'enemy:ambush:0');
    const marker = warnings.children[0]!;
    assert.equal(marker.x, 260);
    assert.equal(marker.visible, true);
    warnings.update(47, spawn);
    assert.equal(marker.x, 260);
    assert.equal(spawned.length, 0);
    warnings.update(1, spawn);
    assert.deepEqual(spawned, [{ x: 260, id: 'enemy:ambush:0' }]);
    assert.equal(marker.visible, false);
    warnings.schedule(400, 'enemy:cancelled:0');
    warnings.clear();
    warnings.update(100, spawn);
    assert.equal(spawned.length, 1);
    assert.equal(marker.visible, false);
  } finally {
    warnings.destroy({ children: true });
  }
});

function withEasy(value: Progress, changes: Partial<DifficultyProgress>): Progress {
  const campaign = value.campaignProgress;
  return { ...value, campaignProgress: { ...campaign, difficulties: {
    ...campaign.difficulties, easy: { ...campaign.difficulties.easy, ...changes },
  } } };
}
function asLegacy(value: Progress) {
  const { campaignProgress, ...shared } = value;
  return { ...shared, ...campaignProgress.difficulties.easy };
}

test('hangar shows equipment and upgrades together without a separate upgrades tab', async () => {
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  });
  let server: Awaited<ReturnType<typeof createServer>> | undefined;
  try {
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
    const catalog: typeof import('@/game/levels') = await server.ssrLoadModule('/src/game/levels.ts');
    catalog.levels.push(...levels);
    const { App } = await server.ssrLoadModule('/src/App.tsx');
    const html = renderToStaticMarkup(createElement(App));
    const rightColumn = html.slice(html.indexOf('<div class="right-column">'));
    const tabs = rightColumn.match(/<div class="panel-tabs"[^>]*>(.*?)<\/div>/)?.[1];
    const hangar = rightColumn.match(/<details class="sidebar-block" open="">([\s\S]*?)<\/details>/)?.[1];
    const mobile = html.match(/<nav class="mobile-navigation"[^>]*>(.*?)<\/nav>/)?.[1];
    assert.ok(tabs && hangar && mobile);
    assert.match(tabs, />HANGÁR<\/button>/);
    assert.match(tabs, />BEÁLLÍTÁSOK<\/button>/);
    assert.doesNotMatch(tabs, />FEJLESZTÉSEK<\/button>/);
    assert.match(hangar, /class="weapon-slot"/);
    assert.match(hangar, /class="hangar-upgrades-heading"/);
    assert.match(hangar, /Lövedék fejlesztése/);
    assert.doesNotMatch(hangar, /<div hidden=""/);
    assert.doesNotMatch(mobile, />FEJLESZTÉSEK<\/span>/);
    assert.equal((mobile.match(/<svg\b[^>]*aria-hidden="true"/g) ?? []).length, 4);
    for (const label of ['HANGÁR', 'KÜLDETÉSEK', 'BEÁLLÍTÁSOK']) {
      assert.ok(mobile.includes(`<span>${label}</span></button>`));
    }
    const audio = rightColumn.match(/<details class="sidebar-block audio-controls" open="">([\s\S]*?)<\/details>/)?.[1];
    const controls = rightColumn.match(/<details class="sidebar-block controls" open="">([\s\S]*?)<\/details>/)?.[1];
    assert.ok(audio && controls);
    assert.equal((audio.match(/<input type="range"/g) ?? []).length, 2);
    assert.equal((audio.match(/<output aria-hidden="true">\d+%<\/output>/g) ?? []).length, 2);
    assert.match(controls, /<ul class="control-list">/);
    for (const key of ['W A S D', 'CTRL', 'P', 'SPACE', 'T', 'V', 'M']) {
      assert.ok(controls.includes(`<kbd>${key}</kbd>`));
    }
  } finally {
    await server?.close();
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('loadout summary reflects equipped weapons, independent tiers and language', () => {
  const render = (loadout: Progress, language: 'hu-HU' | 'en-US' | 'de-DE') =>
    renderToStaticMarkup(createElement(LoadoutSummary, { loadout, language }));
  for (const language of languages) {
    const empty = render(progress, language);
    assert.ok(empty.includes(text(language, progress.primaryWeapon)));
    assert.ok(empty.includes('MK.1'));
    assert.ok(!empty.includes('schematic-secondary'));
    assert.equal((empty.match(/<path\b/g) ?? []).length, 1);
    assert.equal((empty.match(/<circle\b/g) ?? []).length, 1);

    const equipped = render({
      ...progress, primaryWeapon: 'laser', secondaryWeapon: 'bomb',
      weaponTiers: { ...progress.weaponTiers, laser: 2, bomb: 4 },
    }, language);
    assert.ok(equipped.includes(`class="schematic-callout schematic-primary"><dt>${text(language, 'primaryWeapon')}</dt><dd>${text(language, 'laser')} · MK.3`));
    assert.ok(equipped.includes(`class="schematic-callout schematic-secondary"><dt>${text(language, 'secondaryWeapon')}</dt><dd>${text(language, 'bomb')} · MK.5`));
    assert.equal((equipped.match(/<path\b/g) ?? []).length, 2);
    assert.equal((equipped.match(/<circle\b/g) ?? []).length, 2);
    assert.ok(!equipped.includes(text(language, 'noWeapon')));
  }
});

test('quick stats count all available history, including replays but not defeats', () => {
  const record: LocalRunRecord = {
    id: 'record', difficulty: 'easy', contentHash: easyRun.contentHash, won: true, official: true,
    level: 1, score: 100, defeats: { defeated: 1, total: 2 }, credits: 10, xp: 10,
  };
  const history = [
    record,
    { ...record, id: 'replay', official: false },
    ...Array.from({ length: 21 }, (_, index) => ({ ...record, id: `defeat-${index}`, won: false, official: false })),
  ];
  assert.deepEqual(summarizeRunHistory([]), { runs: 0, victories: 0 });
  assert.deepEqual(summarizeRunHistory(history), { runs: 23, victories: 2 });
});

test('information auto-scroll waits, moves slowly and stops on manual input or cleanup', () => {
  const originalRequest = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame');
  const originalCancel = Object.getOwnPropertyDescriptor(globalThis, 'cancelAnimationFrame');
  const frames = new Map<number, FrameRequestCallback>();
  let nextId = 0;
  Object.defineProperty(globalThis, 'requestAnimationFrame', { configurable: true, value: (callback: FrameRequestCallback) => {
    const id = ++nextId;
    frames.set(id, callback);
    return id;
  } });
  Object.defineProperty(globalThis, 'cancelAnimationFrame', { configurable: true, value: (id: number) => frames.delete(id) });
  const advance = (time: number): void => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback(time));
  };
  const dialog = new EventTarget() as HTMLElement;
  const content = Object.assign(new EventTarget(), { scrollTop: 0, scrollHeight: 1000, clientHeight: 200 }) as HTMLElement;
  try {
    let stop = startAutoScroll(dialog, content);
    for (let time = 0; time <= 2000; time += 100) advance(time);
    assert.equal(content.scrollTop, 0);
    for (let time = 2100; time <= 3000; time += 100) advance(time);
    assert.ok(Math.abs(content.scrollTop - 7) < 0.001);
    content.dispatchEvent(new Event('wheel'));
    assert.equal(frames.size, 0);
    content.scrollTop = 90;
    advance(3100);
    assert.equal(content.scrollTop, 90);
    stop();

    stop = startAutoScroll(dialog, content);
    const key = new Event('keydown');
    Object.defineProperty(key, 'key', { value: 'PageDown' });
    dialog.dispatchEvent(key);
    assert.equal(frames.size, 0);
    stop = startAutoScroll(dialog, content);
    content.dispatchEvent(new Event('pointerdown'));
    assert.equal(frames.size, 0);
    stop = startAutoScroll(dialog, content);
    content.scrollTop = 100;
    content.dispatchEvent(new Event('scroll'));
    assert.equal(frames.size, 0);
    stop = startAutoScroll(dialog, content);
    stop();
    assert.equal(frames.size, 0);
  } finally {
    if (originalRequest) Object.defineProperty(globalThis, 'requestAnimationFrame', originalRequest);
    else Reflect.deleteProperty(globalThis, 'requestAnimationFrame');
    if (originalCancel) Object.defineProperty(globalThis, 'cancelAnimationFrame', originalCancel);
    else Reflect.deleteProperty(globalThis, 'cancelAnimationFrame');
  }
});

function simulationDisplay(x: number, y: number): EnemyActor['sprite'] {
  const position: EnemyActor['sprite']['position'] = {
    x, y,
    set(nextX, nextY) { this.x = nextX; this.y = nextY; },
    copyFrom(point) { this.x = point.x; this.y = point.y; },
  };
  return {
    get x() { return position.x; },
    set x(value) { position.x = value; },
    get y() { return position.y; },
    set y(value) { position.y = value; },
    rotation: 0,
    visible: true,
    alpha: 1,
    position,
    scale: { x: 1, y: 1, copyFrom(scale) { this.x = scale.x; this.y = scale.y; } },
    texture: { orig: { height: 100 } },
  };
}

function simulationEnemy(kind: EnemyActor['kind'], x: number, y: number): EnemyActor {
  const sprite = simulationDisplay(x, y);
  return {
    active: true, spawnId: 1, previousX: x, previousY: y, kind, weapon: 'laser', secondaryWeapon: null,
    specialMotion: { kind: 'raider', side: 1, age: 0, originX: 0, x: 0, y: 0, rotation: 0 },
    radius: 24, age: 0, originX: x, cooldown: 1, secondaryCooldown: 0, assaultCooldown: 1, spectrumCooldown: 1,
    evadeCooldown: 0, evadeRemaining: 0, evadeDirection: 0,
    health: 100, maxHealth: 100, shield: 0, maxShield: 0, damageMultiplier: 1, cooldownMultiplier: 1,
    sprite, paint: simulationDisplay(x, y), head: simulationDisplay(x, y), headPaint: simulationDisplay(x, y),
    shadow: simulationDisplay(x, y), baseLight: simulationDisplay(x, y),
    hitGlow: { position: simulationDisplay(x, y).position, rotation: 0, update() {}, reset() {} },
  };
}

function damageTarget(kind: EnemyActor['kind'], x: number, y: number): EnemyDamageTarget {
  const actor = simulationEnemy(kind, x, y);
  return {
    ...actor,
    sprite: { ...actor.sprite, texture: Texture.WHITE },
    hitGlow: { ...actor.hitGlow, flash() {} },
  };
}

function projectileVisuals(): Record<ProjectileKind, ProjectileVisual> {
  const visual = { core: Texture.WHITE, glow: Texture.WHITE, color: 0xff3348 };
  return {
    playerPlasma: visual, playerKinetic: visual, playerLaser: visual,
    laser: visual, greenLaser: visual, plasma: visual, heavyPlasma: visual, flak: visual, turretBolt: visual,
  };
}

test('shared sprite-sheet ownership releases views once without destroying cached sources', () => {
  const destructions: boolean[] = [];
  const sheet = { destroy: (destroySource?: boolean) => { destructions.push(destroySource ?? true); } };
  const owner = new SharedSheetOwner([sheet, sheet]);
  owner.destroy();
  owner.destroy();
  assert.deepEqual(destructions, [false]);
});

test('late sprite loads are destroyed after their owning screen is disposed', async () => {
  let resolve!: (assets: { destroy(): void }) => void;
  let destructions = 0;
  let disposed = false;
  const pending = new Promise<{ destroy(): void }>(done => { resolve = done; });
  const adoption = retainAssetsUnlessDisposed(pending, () => disposed);
  disposed = true;
  resolve({ destroy: () => { destructions++; } });
  assert.equal(await adoption, null);
  assert.equal(destructions, 1);
});

test('sprite loads remain available to their active screen', async () => {
  let destructions = 0;
  const assets = { destroy: () => { destructions++; } };
  assert.equal(await retainAssetsUnlessDisposed(Promise.resolve(assets), () => false), assets);
  assert.equal(destructions, 0);
});

test('explosions advance and fade, scroll only on the ground, and reset when reused', () => {
  const layer = new Container();
  const frames = Array.from({ length: 16 }, (_, index) => index % 2 ? Texture.EMPTY : Texture.WHITE);
  const system = new ExplosionSystem({ ship: frames, terrain: frames }, layer);
  const ground = layer.children[0];
  const air = layer.children[1];
  assert.ok(ground instanceof Sprite);
  assert.ok(air instanceof Sprite);
  try {
    system.spawn(10, 20, 2, 'terrain', true);
    system.spawn(30, 40);
    system.update(EXPLOSION_FRAME_TIME);
    assert.equal(ground.texture, frames[1]);
    assert.equal(ground.alpha, 1);
    assert.equal(ground.y, 20 + EXPLOSION_FRAME_TIME * TERRAIN_SCROLL_SPEED);
    assert.equal(air.y, 40);

    system.update(9 * EXPLOSION_FRAME_TIME);
    assert.equal(ground.alpha, 0.25);
    system.update(6 * EXPLOSION_FRAME_TIME);
    assert.equal(ground.visible, false);
    assert.equal(air.visible, false);

    system.spawn(50, 60, 1);
    assert.equal(ground.visible, true);
    assert.equal(ground.texture, frames[0]);
    assert.equal(ground.alpha, 1);
    assert.equal(ground.scale.x, 0.5);
    system.update(EXPLOSION_FRAME_TIME);
    assert.equal(ground.y, 60);
  } finally {
    layer.destroy({ children: true });
  }
  assert.equal(Texture.WHITE.source.destroyed, false);
});

test('wrecks keep body and paint aligned, scroll offscreen, and reuse their sprites', () => {
  const layer = new Container();
  const appearance = { body: Texture.WHITE, mask: Texture.WHITE };
  const system = new WreckSystem(1, appearance, 0xabcdef, layer);
  const body = layer.children[0];
  const paint = layer.children[1];
  assert.ok(body instanceof Sprite);
  assert.ok(paint instanceof Sprite);
  try {
    system.spawn(100, HEIGHT, appearance, 32, 32, 0.75);
    assert.equal(paint.tint, 0xabcdef);
    assert.equal(paint.rotation, 0.75);
    assert.equal(paint.scale.x, body.scale.x);
    system.update(2);
    assert.equal(body.y, HEIGHT + 2 * TERRAIN_SCROLL_SPEED);
    assert.equal(paint.y, body.y);
    system.update(100);
    assert.equal(body.visible, false);
    assert.equal(paint.visible, false);

    system.spawn(200, 30, appearance, 16, 16);
    assert.equal(body.visible, true);
    assert.equal(paint.visible, true);
    assert.equal(body.x, 200);
    assert.equal(paint.x, body.x);
    assert.equal(paint.y, body.y);
    assert.equal(body.rotation, 0);
    assert.equal(paint.rotation, 0);
    assert.equal(paint.scale.x, body.scale.x);
  } finally {
    layer.destroy({ children: true });
  }
  assert.equal(Texture.WHITE.source.destroyed, false);
});

test('enemy firing preserves turret muzzle, parallel barrels, damage, and shot sound order', () => {
  const projectiles: { x: number; y: number; vx: number; vy: number; kind: ProjectileKind; damage: number }[] = [];
  const events: string[] = [];
  const firing = new EnemyFire({
    projectile: (x, y, vx, vy, kind, damage) => { projectiles.push({ x, y, vx, vy, kind, damage }); events.push('projectile'); },
    shot: sound => events.push(sound),
  });
  const turret = simulationEnemy('turret', 100, 100);
  turret.head.texture = { orig: { height: 100 }, trim: { y: 10 } };
  turret.head.scale.y = 0.5;
  turret.damageMultiplier = 1.25;
  firing.fire(turret, 'doubleFlak', { x: 100, y: 500 });

  assert.equal(projectiles.length, 2);
  assert.deepEqual(events, ['projectile', 'projectile', 'turretCannon']);
  assert.ok(Math.abs(projectiles[0].x - 109) < 1e-9);
  assert.ok(Math.abs(projectiles[1].x - 91) < 1e-9);
  for (const shot of projectiles) {
    assert.ok(Math.abs(shot.y - 80) < 1e-9);
    assert.ok(Math.abs(shot.vx) < 1e-9);
    assert.equal(shot.vy, -7.6);
    assert.equal(shot.kind, 'turretBolt');
    assert.equal(shot.damage, 18);
  }
});

test('enemy firing preserves aimed and radial origins, directions, and configured sounds', () => {
  const projectiles: { x: number; y: number; vx: number; vy: number; kind: ProjectileKind; damage: number }[] = [];
  const sounds: string[] = [];
  const firing = new EnemyFire({
    projectile: (x, y, vx, vy, kind, damage) => projectiles.push({ x, y, vx, vy, kind, damage }),
    shot: sound => sounds.push(sound),
  });
  const enemy = simulationEnemy('boss', 100, 200);
  enemy.damageMultiplier = 1.5;
  firing.fire(enemy, 'laser', { x: 100, y: 500 });
  assert.deepEqual(projectiles[0], { x: 100, y: 235, vx: 0, vy: 4.5, kind: 'laser', damage: 18 });

  projectiles.length = 0;
  firing.fire(enemy, 'laserRing', { x: 500, y: 200 });
  assert.equal(projectiles.length, 8);
  assert.deepEqual(projectiles[0], { x: 100, y: 200, vx: 0, vy: 3.8, kind: 'laser', damage: 27 });
  assert.ok(Math.abs(projectiles[2].vx - 3.8) < 1e-9);
  assert.ok(Math.abs(projectiles[2].vy) < 1e-9);
  assert.deepEqual(sounds, ['enemyLaser', 'bossLaser']);
});

test('raider fires horizontal lasers and interceptor fires from its returning nose', () => {
  const shots: { x: number; y: number; vx: number; vy: number }[] = [];
  const fire = new EnemyFire({
    projectile: (x, y, vx, vy) => shots.push({ x, y, vx, vy }),
    shot: () => {},
  });
  const raider = simulationEnemy('raider', 200, 400);
  fire.fire(raider, 'raiderLaser', { x: 100, y: 800 });
  assert.ok(Math.abs(shots[0]!.vx + 7) < 1e-8);
  assert.ok(Math.abs(shots[0]!.vy) < 1e-8);
  assert.equal(shots[0]!.y, 400);
  const hook = simulationEnemy('hook', 200, 400);
  hook.sprite.rotation = Math.PI;
  fire.fire(hook, 'laser', { x: 200, y: 100 });
  assert.ok(Math.abs(shots[1]!.y - 365) < 1e-8);
  assert.ok(shots[1]!.vy < 0);
});

test('wave scheduler emits due events once, in order, and catches up after a long frame', () => {
  const waves = [
    { at: 0, count: 1, kind: 'scout' },
    { at: 0.5, count: 2, kind: 'fighter' },
    { at: 1, count: 1, kind: 'turret' },
    { at: 1.25, count: 3, kind: 'bomber' },
  ] as const;
  const scheduler = new WaveScheduler();
  const emitted: Wave[] = [];
  const capture = (wave: Wave): void => { emitted.push(wave); };
  scheduler.advance(waves, 0, capture);
  assert.deepEqual(emitted, [waves[0]]);
  scheduler.advance(waves, 0.5, capture);
  assert.deepEqual(emitted, [waves[0], waves[1]]);
  scheduler.advance(waves, 0.99, capture);
  assert.deepEqual(emitted, [waves[0], waves[1]]);
  scheduler.advance(waves, 2, capture);
  scheduler.advance(waves, 2, capture);
  assert.deepEqual(emitted, [...waves]);
});

test('seeded zones keep complete formations in bounds and preserve the original spawn pattern', () => {
  const positions = (spawns: WaveSpawns, wave: Wave): number[] => {
    const result: number[] = [];
    spawns.forEach(wave, x => result.push(x));
    return result;
  };
  for (const kind of ['scout', 'fighter', 'heavy', 'bomber', 'turret'] as const) {
    for (const zone of spawnZones) {
      const wave: Wave = { at: 1, count: 1, kind, zone };
      const first = positions(new WaveSpawns(1), wave);
      assert.deepEqual(first, positions(new WaveSpawns(1), wave));
      assert.notDeepEqual(first, positions(new WaveSpawns(2), wave));
      const width = enemyProfileFor(kind).width;
      const left = zone === 'center' ? 240 : zone === 'right' ? 480 : 0;
      const right = zone === 'left' ? 240 : zone === 'center' ? 480 : 720;
      assert.ok(first[0]! - width / 2 >= left && first[0]! + width / 2 <= right);
    }
  }
  const grouped: Wave = { at: 1, count: 3, kind: 'scout', zone: 'center' };
  for (let seed = 0; seed < 32; seed++) {
    const group = positions(new WaveSpawns(seed), grouped);
    assert.ok(group[0]! - 28 >= 240 && group[2]! + 28 <= 480);
    assert.equal(group[1]! - group[0]!, 68);
    assert.equal(group[2]! - group[1]!, 68);
  }

  const legacy: Wave = { at: 1, count: 3, kind: 'turret' };
  const spawns = new WaveSpawns(42);
  assert.deepEqual(positions(spawns, legacy), [150, 360, 570]);
  assert.deepEqual(positions(spawns, grouped), positions(new WaveSpawns(42), grouped));
  assert.deepEqual(positions(new WaveSpawns(42), { at: 1, count: 1, kind: 'scout' }), [70]);
});

test('campaign waves with spawn zones use seeded variation', () => {
  let zonedWaves = 0;
  for (const level of levels) {
    const first = new WaveSpawns(1);
    const second = new WaveSpawns(2);
    for (const wave of level.waves.filter(item => item.zone)) {
      zonedWaves++;
      const a: number[] = [];
      const b: number[] = [];
      first.forEach(wave, x => a.push(x));
      second.forEach(wave, x => b.push(x));
      assert.notDeepEqual(a, b);
    }
  }
  assert.ok(zonedWaves > 0);
});

test('campaign validation rejects invalid zones and formations that cannot move within a zone', () => {
  const campaign = structuredClone(levels);
  const wave = campaign[0]!.waves[0]!;
  Object.assign(wave, { zone: 'unknown' });
  assert.ok(getLevelCatalogIssues(campaign).some(issue => issue.code === 'wave-zone'));
  Object.assign(wave, { zone: null });
  assert.ok(getLevelCatalogIssues(campaign).some(issue => issue.code === 'wave-zone'));
  Object.assign(wave, { zone: 'left' });
  assert.ok(getLevelCatalogIssues(campaign).some(issue => issue.code === 'wave-zone-capacity'));
  wave.count = 2;
  assert.ok(!getLevelCatalogIssues(campaign).some(issue => issue.code === 'wave-zone-capacity'));
});

test('run lifecycle gates phase transitions, freezes elapsed time on pause, and completes outro once', () => {
  const lifecycle = new RunLifecycle();
  lifecycle.advance(12);
  assert.equal(lifecycle.elapsed, 12);
  assert.equal(lifecycle.beginBoss(), true);
  assert.equal(lifecycle.beginBoss(), false);
  assert.equal(lifecycle.beginOutro(true), true);
  assert.equal(lifecycle.beginOutro(false), false);
  assert.equal(lifecycle.outroWon, true);

  lifecycle.setPaused(true);
  lifecycle.advance(4);
  assert.equal(lifecycle.elapsed, 12);
  assert.equal(lifecycle.advanceOutro(8), false);
  assert.equal(lifecycle.outroElapsed, 0);

  lifecycle.setPaused(false);
  lifecycle.advance(0.5);
  assert.equal(lifecycle.elapsed, 12.5);
  assert.equal(lifecycle.advanceOutro(8), true);
  assert.equal(lifecycle.outroElapsed, 8);
  assert.equal(lifecycle.finish(true), true);
  assert.equal(lifecycle.finish(false), false);
  lifecycle.advance(5);
  assert.equal(lifecycle.elapsed, 12.5);
});

test('outro presentation clears run entities and completes the visual sequence at its boundary', () => {
  const stage = new Container();
  const world = new Container();
  const effectLayer = new Container();
  world.addChild(effectLayer);
  stage.addChild(world);
  const events: string[] = [];
  const fades: number[] = [];
  const ship = { visible: true, alpha: 0.4, y: 1000 };
  const enemy = simulationEnemy('scout', 200, 300);
  let enemyGlowResets = 0;
  enemy.hitGlow.reset = () => { enemyGlowResets++; };
  const presentation = new OutroPresentation({
    stage, world, effectLayer, ship, playerHitGlow: { reset: () => events.push('player-glow') },
    input: { reset: () => events.push('input') },
    hud: {
      clearPickupNotice: () => events.push('hud-notice'),
      fade: alpha => fades.push(alpha),
    },
    gates: { clear: () => events.push('gates') },
    spectralWaves: { clear: () => events.push('spectral') },
    playerSpecials: { clear: () => events.push('specials') },
    pickups: { clear: () => events.push('pickups') },
    enemies: [enemy],
    projectiles: { clear: () => events.push('projectiles') },
    hostileBombs: null,
    callbacks: {
      hideDanger: () => events.push('danger'),
      clearPickupNotice: () => events.push('notice-state'),
      explode: (_x, _y, size) => events.push(`explode:${size}`),
      updateExplosions: dt => events.push(`update:${dt}`),
      complete: won => events.push(`complete:${won}`),
    },
  });
  try {
    presentation.begin(250, 400, false);
    assert.deepEqual(events, [
      'danger', 'player-glow', 'gates', 'spectral', 'specials', 'notice-state',
      'hud-notice', 'pickups', 'input', 'projectiles', 'explode:4',
    ]);
    assert.equal(ship.visible, false);
    assert.equal(enemy.active, false);
    assert.equal(enemy.sprite.visible, false);
    assert.equal(enemyGlowResets, 1);

    presentation.update(8, 8, false, true);
    assert.ok(world.position.x !== 0 || world.position.y !== 0);
    assert.ok(events.includes('explode:1.5'));
    assert.ok(events.includes('update:8'));

    presentation.update(3, 180, false, false);
    assert.ok(Math.abs(world.position.x) < Number.EPSILON);
    assert.ok(Math.abs(world.position.y) < Number.EPSILON);
    assert.equal(fades[fades.length - 1], 1);
    assert.ok(events.includes('complete:false'));
  } finally {
    stage.destroy({ children: true, context: true });
  }
});

test('player simulation preserves normalized keyboard and capped pointer movement', () => {
  const player = new PlayerSimulation(progress);
  const position = { x: 200, y: 300 };
  player.move(position, 1, { pointer: null, horizontal: 1, vertical: 1 });
  assert.ok(Math.abs(position.x - (200 + 7 / Math.sqrt(2))) < 1e-9);
  assert.ok(Math.abs(position.y - (300 + 7 / Math.sqrt(2))) < 1e-9);

  const beforePointer = { ...position };
  player.move(position, 1, { pointer: { x: 500, y: 700 }, horizontal: 0, vertical: 0 });
  assert.ok(Math.abs(Math.hypot(position.x - beforePointer.x, position.y - beforePointer.y) - 8) < 1e-9);

  const edge = { x: 70, y: 165 };
  player.move(edge, 1, { pointer: null, horizontal: -1, vertical: -1 });
  assert.deepEqual(edge, { x: 70, y: 165 });
});

test('demo pilots choose their skill and use a separate showcase loadout', () => {
  assert.deepEqual([0, 0.4, 0.9].map(value => chooseDemoSkill(() => value)), ['beginner', 'advanced', 'expert']);
  const loadout = demoLoadout('violet');
  assert.equal(loadout.skin, 'violet');
  assert.equal(loadout.primaryWeapon, 'plasma');
  assert.equal(loadout.secondaryWeapon, 'energyWave');
  assert.ok(loadout.ownedWeapons.includes('energyWave'));
  assert.notEqual(loadout.weaponTiers, progress.weaponTiers);
  assert.equal(progress.weaponTiers.plasma, 0);
});

test('expert demo pilot aims at enemies, dodges incoming shots and seeks useful supplies', () => {
  const defense = { health: 100, maxHealth: 100, shield: 60, maxShield: 60 };
  const world: DemoWorld = {
    enemies: [{ active: true, kind: 'fighter', radius: 28, sprite: { x: 540, y: 400 } }],
    projectiles: [], gates: [], bombs: [], pickups: [], defense,
  };
  const player = { x: 360, y: 1010 };
  const aim = new DemoPilot('expert').update(1, player, world);
  assert.ok(aim.x > player.x);

  const danger: DemoWorld = {
    ...world, enemies: [],
    projectiles: [{ active: true, hostile: true, vx: 0, vy: 5, sprite: { x: 360, y: 820 } }],
  };
  const dodge = new DemoPilot('expert').update(1, player, danger);
  assert.notEqual(dodge.x, player.x);

  const aid: DemoWorld = {
    ...world, enemies: [], defense: { ...defense, health: 30 },
    pickups: [{ active: true, kind: 'energy', sprite: { x: 540, y: 920 } }],
  };
  const recover = new DemoPilot('expert').update(1, player, aid);
  assert.ok(recover.x > player.x);
});

test('demo pilot skill changes anticipation and decisions respect simulated delta time', () => {
  const world: DemoWorld = {
    enemies: [], gates: [], bombs: [], pickups: [],
    projectiles: [{ active: true, hostile: true, vx: 0, vy: 5, sprite: { x: 360, y: 700 } }],
    defense: { health: 100, maxHealth: 100, shield: 60, maxShield: 60 },
  };
  const player = { x: 360, y: 1010 };
  assert.equal(new DemoPilot('beginner').update(1, player, world).x, 360);
  assert.notEqual(new DemoPilot('expert').update(1, player, world).x, 360);

  const pilot = new DemoPilot('expert');
  const first = { ...pilot.update(1, player, { ...world, projectiles: [] }) };
  assert.deepEqual(pilot.update(3, player, world), first);
  assert.notEqual(pilot.update(2, player, world).x, first.x);
});

test('expert demo pilot avoids active gates and approaching bombs', () => {
  const world: DemoWorld = {
    enemies: [], projectiles: [], pickups: [],
    gates: [{ active: true, disabled: false, age: 0, mode: 'constant',
      body: { x: 0, y: 900 }, beam: { x: 0, y: -21 },
      left: { x: 200, y: 0 }, right: { x: 520, y: 0 } }],
    bombs: [],
    defense: { health: 100, maxHealth: 100, shield: 60, maxShield: 60 },
  };
  const player = { x: 360, y: 1010 };
  const safe = new DemoPilot('expert').update(1, player, world);
  assert.ok(safe.x < 200 || safe.x > 520 || safe.y > player.y);
  const disabled = new DemoPilot('expert').update(1, player, {
    ...world, gates: [{ ...world.gates[0]!, disabled: true }],
  });
  assert.deepEqual(disabled, player);
  const bomb = new DemoPilot('expert').update(1, player, {
    ...world, gates: [], bombs: [{ active: true, warning: 0, velocityX: 0, velocityY: 4, sprite: { x: 360, y: 800 } }],
  });
  assert.notDeepEqual(bomb, player);
});

test('player simulation owns cooldowns, shield-first damage, and continuous-damage bypass', () => {
  const player = new PlayerSimulation(progress);
  player.startPrimaryCooldown(5);
  player.startSecondaryCooldown(3);
  assert.equal(player.primaryReady, false);
  assert.equal(player.secondaryReady, false);
  player.advanceWeaponCooldowns(3);
  assert.equal(player.primaryReady, false);
  assert.equal(player.secondaryReady, true);
  player.advanceWeaponCooldowns(2);
  assert.equal(player.primaryReady, true);

  const firstHit = player.damage(70, false);
  assert.deepEqual(firstHit, { shieldHit: true, lethal: false });
  assert.equal(player.defense.shield, 0);
  assert.equal(player.defense.health, 90);
  assert.equal(player.damage(10, false), null);
  assert.deepEqual(player.damage(5, true), { shieldHit: false, lethal: false });
  assert.equal(player.defense.health, 85);
  assert.equal(player.invulnerability, CORE_CONFIG.player.projectileInvulnerability);
  player.advanceDefenses(3, 0);
  assert.equal(player.invulnerability, CORE_CONFIG.player.projectileInvulnerability - 3);
  assert.equal(player.defense.shield, 0);
});

test('hostile bombs track the warning target and detonate with one scaled hit', () => {
  const damage: number[] = [];
  const explosions: { x: number; y: number }[] = [];
  let shots = 0;
  const system = new HostileBombSystem(Texture.WHITE, {
    damagePlayer: amount => damage.push(amount),
    explode: (x, y) => explosions.push({ x, y }),
    shot: () => { shots++; },
    shouldStop: () => false,
  });
  try {
    system.launch(100, 100, 1.5, { x: 120, y: 190 });
    const indicator = system.children[0];
    const bomb = system.children[1];
    assert.ok(indicator instanceof Graphics);
    assert.ok(bomb instanceof Sprite);
    const launchY = bomb.y;

    const warningHalf = CORE_CONFIG.bomber.warning / 2;
    system.update(warningHalf, { x: 220, y: 300 });
    assert.equal(indicator.x, 220);
    assert.equal(indicator.y, 300);
    assert.equal(bomb.y, launchY);
    assert.deepEqual(damage, []);

    system.update(warningHalf, { x: 220, y: 300 });
    assert.notEqual(bomb.y, launchY);
    assert.equal(indicator.visible, false);

    system.update(0.01, { x: bomb.x, y: bomb.y });
    assert.deepEqual(damage, [45]);
    assert.equal(explosions.length, 1);
    system.update(1, { x: bomb.x, y: bomb.y });
    assert.deepEqual(damage, [45]);
    assert.equal(shots, 1);

    system.launch(200, 200, 1, { x: 300, y: 400 });
    system.clear();
    system.update(2, { x: 300, y: 400 });
    assert.deepEqual(damage, [45]);
    assert.equal(explosions.length, 1);
  } finally {
    system.destroy({ children: true, context: true });
  }
});

test('hostile bomb damage uses the moved explosion center and its 75px boundary', () => {
  const damage: number[] = [];
  const explosions: { x: number; y: number }[] = [];
  const system = new HostileBombSystem(Texture.WHITE, {
    damagePlayer: amount => damage.push(amount),
    explode: (x, y) => explosions.push({ x, y }),
    shot: () => {},
    shouldStop: () => false,
  });
  const readyBomb = (): Sprite => {
    system.launch(100, 100, 1, { x: 600, y: 135 });
    system.update(CORE_CONFIG.bomber.warning, { x: 600, y: 135 });
    const bomb = system.children[1];
    assert.ok(bomb instanceof Sprite);
    for (let age = CORE_CONFIG.bomber.warning; age < CORE_CONFIG.bomber.maximumAge - 1; age++) {
      bomb.position.set(200 - CORE_CONFIG.bomber.speed, 200);
      system.update(1, { x: 300, y: 200 });
    }
    bomb.position.set(200 - CORE_CONFIG.bomber.speed, 200);
    return bomb;
  };
  try {
    for (const distance of [74, 75, 76]) {
      readyBomb();
      system.update(1, { x: 200 + distance, y: 200 });
    }
    assert.deepEqual(damage, [30, 30]);
    assert.deepEqual(explosions, Array.from({ length: 3 }, () => ({ x: 200, y: 200 })));

    const bomb = readyBomb();
    system.update(1, { x: bomb.x - 73, y: 200 });
    assert.equal(explosions.length, 4);
    assert.deepEqual(damage, [30, 30]);
  } finally {
    system.clear();
    system.destroy({ children: true, context: true });
  }
});

test('energy waves neutralize the bomb during its warning, not its target marker, and the pool can reuse it', () => {
  const damage: number[] = [];
  let explosions = 0;
  const system = new HostileBombSystem(Texture.WHITE, {
    damagePlayer: amount => damage.push(amount),
    explode: () => { explosions++; },
    shot: () => {},
    shouldStop: () => false,
  });
  const wave: PlayerSpecial = {
    active: true, kind: 'energyWave', orientation: 'side', age: 1,
    x: 500, y: 500, previousDistance: 55, distance: 55, hits: [],
  };
  try {
    system.launch(300, 65, 1, { x: 500, y: 500 });
    const indicator = system.children[0];
    const bomb = system.children[1];
    assert.ok(indicator instanceof Graphics);
    assert.ok(bomb instanceof Sprite);
    system.update(1, { x: 500, y: 500 });
    system.sweepEnergyWave(wave);
    assert.equal(bomb.visible, true);
    assert.equal(indicator.visible, true);

    system.sweepEnergyWave({ ...wave, kind: 'bomb', x: 300, y: 100 });
    assert.equal(bomb.visible, true);
    system.sweepEnergyWave({ ...wave, x: 300, y: 100 });
    assert.equal(bomb.visible, false);
    assert.equal(indicator.visible, false);
    system.update(100, { x: 300, y: 100 });
    assert.deepEqual(damage, []);
    assert.equal(explosions, 0);

    system.launch(300, 65, 1, { x: 300, y: 100 });
    assert.equal(bomb.visible, true);
    assert.equal(indicator.visible, true);
    system.update(CORE_CONFIG.bomber.warning, { x: 300, y: 100 });
    assert.deepEqual(damage, [30]);
    assert.equal(explosions, 1);
  } finally {
    system.clear();
    system.destroy({ children: true, context: true });
  }
});

test('player wave visuals follow all firing directions without changing attack timing or bomb reuse', () => {
  const renderer = { generateTexture: () => new Texture({ source: new TextureSource({ width: 256, height: 256 }) }) };
  const specials = new PlayerSpecials(renderer);
  const distances: number[] = [];
  try {
    for (const orientation of ['side', 'forward', 'backward', 'leftForward', 'rightForward'] as const) {
      specials.launch('energyWave', 100, 200, orientation);
      const body = specials.children[0];
      assert.ok(body instanceof Container);
      const left = body.children[0], right = body.children[1], flash = body.children[3];
      specials.update(5, effect => distances.push(effect.distance));
      assert.equal(distances.at(-1), 95);
      assert.equal(flash.visible, true);
      const [leftDirection, rightDirection] = waveDirections[orientation];
      assert.ok(rightDirection);
      assert.equal(left.x, 40 * leftDirection[0]);
      assert.equal(right.x, 40 * rightDirection[0]);
      assert.equal(left.y, 40 * leftDirection[1]);
      assert.equal(right.y, 40 * rightDirection[1]);
      assert.ok(Math.abs(left.rotation - Math.atan2(-leftDirection[1], -leftDirection[0])) < 1e-10);
      assert.ok(Math.abs(right.rotation - Math.atan2(rightDirection[1], rightDirection[0])) < 1e-10);
      assert.equal(body.children.slice(4).filter(child => child.visible).length, 2);
      specials.update(8, effect => distances.push(effect.distance));
      assert.equal(flash.visible, false);
      specials.update(100, effect => distances.push(effect.distance));
      assert.equal(distances.at(-1), secondaryWeaponFor('energyWave').range);
      assert.equal(body.visible, false);
    }

    specials.launch('bomb', 100, 200);
    const body = specials.children[0];
    assert.ok(body instanceof Container);
    assert.equal(body.children[3].visible, false);
    assert.equal(body.children.slice(4).some(child => child.visible), false);
    let detonations = 0;
    specials.update(secondaryWeaponFor('bomb').delay, () => { detonations++; });
    assert.equal(detonations, 1);
    assert.equal(body.children[2].visible, true);
    specials.clear();
    assert.equal(body.visible, false);
  } finally {
    specials.clear();
    specials.destroy({ children: true });
    specials.dispose();
  }
});

test('straight waves render one centered front and reset the pooled second sprite', () => {
  const renderer = { generateTexture: () => new Texture({ source: new TextureSource({ width: 256, height: 256 }) }) };
  const specials = new PlayerSpecials(renderer);
  try {
    for (const [orientation, dy] of [['straightForward', -1], ['straightBackward', 1]] as const) {
      specials.launch('energyWave', 100, 200, orientation);
      const body = specials.children[0];
      assert.ok(body instanceof Container);
      const left = body.children[0], right = body.children[1];
      specials.update(5, () => {});
      assert.equal(left.x, 0);
      assert.equal(left.y, 40 * dy);
      assert.equal(left.visible, true);
      assert.equal(right.visible, false);
      assert.ok(Math.abs(left.rotation - Math.atan2(-dy, -0)) < 1e-10);
      assert.equal(body.children.slice(4).filter(child => child.visible).length, 1);
      specials.clear();
    }
    specials.launch('energyWave', 100, 200, 'side');
    const body = specials.children[0];
    assert.ok(body instanceof Container);
    assert.equal(body.children[1].visible, true);
  } finally {
    specials.clear();
    specials.destroy({ children: true });
    specials.dispose();
  }
});

test('energy waves intercept a moving bomb before same-frame detonation; misses still detonate', () => {
  const damage: number[] = [];
  let explosions = 0;
  const bombs = new HostileBombSystem(Texture.WHITE, {
    damagePlayer: amount => damage.push(amount),
    explode: () => { explosions++; },
    shot: () => {},
    shouldStop: () => false,
  });
  const wave: PlayerSpecial = {
    active: true, kind: 'energyWave', orientation: 'side', age: 1,
    x: 200, y: 200, previousDistance: 55, distance: 63, hits: [],
  };
  const hits = new SpecialHitSystem(secondaryWeaponFor('energyWave'), {
    hitEnemy: () => false,
    killEnemy: () => {},
    hitGate: () => {},
    clearHostileProjectiles: effect => bombs.sweepEnergyWave(effect),
    shot: () => {},
    shouldStop: () => false,
  });
  try {
    bombs.launch(200, 165, 1, { x: 500, y: 200 });
    bombs.update(CORE_CONFIG.bomber.warning, { x: 500, y: 200 });
    const sprite = bombs.children[1];
    assert.ok(sprite instanceof Sprite);
    sprite.position.set(200, 200);
    bombs.update(1, { x: 240, y: 200 }, () => hits.resolve(wave, []));
    assert.equal(sprite.visible, false);
    assert.deepEqual(damage, []);
    assert.equal(explosions, 0);

    bombs.launch(200, 165, 1, { x: 500, y: 200 });
    bombs.update(CORE_CONFIG.bomber.warning, { x: 500, y: 200 });
    sprite.position.set(200, 200);
    bombs.update(1, { x: 240, y: 200 }, () => hits.resolve({ ...wave, y: 600 }, []));
    assert.equal(sprite.visible, false);
    assert.deepEqual(damage, [30]);
    assert.equal(explosions, 1);
  } finally {
    bombs.clear();
    bombs.destroy({ children: true, context: true });
  }
});

test('forward waves clear multiple bombs while leaving an off-path bomb active', () => {
  const bombs = new HostileBombSystem(Texture.WHITE, {
    damagePlayer: () => assert.fail('warning bombs cannot damage the player'),
    explode: () => assert.fail('intercepted bombs do not explode'),
    shot: () => {},
    shouldStop: () => false,
  });
  try {
    bombs.launch(200, 165, 1, { x: 300, y: 600 });
    bombs.launch(400, 165, 1, { x: 300, y: 600 });
    bombs.launch(300, 515, 1, { x: 300, y: 600 });
    const first = bombs.children[1], second = bombs.children[3], miss = bombs.children[5];
    bombs.update(1, { x: 300, y: 600 });
    bombs.sweepEnergyWave({
      active: true, kind: 'energyWave', orientation: 'forward', age: 1,
      x: 300, y: 300, previousDistance: 55, distance: 255, hits: [],
    });
    assert.equal(first.visible, false);
    assert.equal(second.visible, false);
    assert.equal(miss.visible, true);
  } finally {
    bombs.clear();
    bombs.destroy({ children: true, context: true });
  }
});

test('wave interception sweeps the bomb movement between frames', () => {
  const bombs = new HostileBombSystem(Texture.WHITE, {
    damagePlayer: () => assert.fail('bomb is far from the player'),
    explode: () => assert.fail('intercepted bomb does not explode'),
    shot: () => {},
    shouldStop: () => false,
  });
  try {
    bombs.launch(100, 165, 1, { x: 700, y: 200 });
    bombs.update(CORE_CONFIG.bomber.warning, { x: 700, y: 200 });
    const sprite = bombs.children[1];
    assert.ok(sprite instanceof Sprite);
    sprite.position.set(100, 200);
    bombs.update(50, { x: 700, y: 200 }, () => bombs.sweepEnergyWave({
      active: true, kind: 'energyWave', orientation: 'side', age: 1,
      x: 185, y: 200, previousDistance: 55, distance: 55, hits: [],
    }));
    assert.equal(sprite.x, 270);
    assert.equal(sprite.visible, false);
  } finally {
    bombs.clear();
    bombs.destroy({ children: true, context: true });
  }
});

test('special-hit system records each enemy spawn once and respects lethal-stop ordering', () => {
  const waveConfig = secondaryWeaponFor('energyWave');
  const waveSystemEvents: string[] = [];
  const waveSystem = new SpecialHitSystem(waveConfig, {
    hitEnemy: (_enemy, damage) => { waveSystemEvents.push(`enemy:${damage}`); return false; },
    killEnemy: () => assert.fail('nonlethal wave hit must not kill'),
    hitGate: () => { waveSystemEvents.push('gate'); },
    clearHostileProjectiles: () => { waveSystemEvents.push('sweep'); },
    shot: () => assert.fail('energy waves do not play their sound on impact'),
    shouldStop: () => false,
  });
  const wave: PlayerSpecial = {
    active: true, kind: 'energyWave', orientation: 'side', age: 1,
    x: 100, y: 400, previousDistance: 55, distance: 320, hits: new Array(40).fill(0),
  };
  const target = damageTarget('scout', 365, 400);
  target.spawnId = 12;
  waveSystem.resolve(wave, [target]);
  waveSystem.resolve(wave, [target]);
  assert.deepEqual(waveSystemEvents, [
    `enemy:${waveConfig.damage}`, 'gate', 'sweep', 'gate', 'sweep',
  ]);

  const bombConfig = secondaryWeaponFor('bomb');
  const bombEvents: string[] = [];
  let stopped = false;
  const bombSystem = new SpecialHitSystem(bombConfig, {
    hitEnemy: (enemy, damage) => {
      enemy.health = Math.max(0, enemy.health - damage);
      bombEvents.push(`enemy:${damage}`);
      return enemy.health <= 0;
    },
    killEnemy: () => { bombEvents.push('kill'); stopped = true; },
    hitGate: () => { bombEvents.push('gate'); },
    clearHostileProjectiles: () => { bombEvents.push('sweep'); },
    shot: sound => { bombEvents.push(`shot:${sound}`); },
    shouldStop: () => stopped,
  });
  const bomb: PlayerSpecial = {
    active: true, kind: 'bomb', orientation: 'side', age: 1,
    x: 100, y: 400, previousDistance: 55, distance: 55, hits: new Array(40).fill(0),
  };
  const lethalTarget = damageTarget('scout', 150, 400);
  lethalTarget.health = 30;
  bombSystem.resolve(bomb, [lethalTarget]);
  assert.deepEqual(bombEvents, [`shot:${bombConfig.sound}`, `enemy:${bombConfig.damage}`, 'kill']);
});

test('enemy simulation preserves delta-time movement and firing cooldowns', () => {
  const fired: string[] = [];
  const enemy = simulationEnemy('scout', 200, 200);
  enemy.baseLight.visible = true;
  const simulation = new EnemySimulation('harbor', {
    moveEvasive: (_enemy, x) => x,
    fireWeapon: (_target, weapon) => fired.push(weapon),
    launchBomberBomb: () => assert.fail('scout must not launch bomber bombs'),
    launchSpectralWave: () => assert.fail('scout must not launch spectral waves'),
    damagePlayer: () => assert.fail('distant scout must not damage the player'),
    removeEnemy: () => assert.fail('on-screen scout must not be removed'),
    shouldStop: () => false,
  });

  simulation.update([enemy], 2, 5, { x: 600, y: 1100 }, 600, 1100);

  assert.equal(enemy.age, 2);
  assert.equal(enemy.previousX, 200);
  assert.equal(enemy.previousY, 200);
  assert.ok(Math.abs(enemy.sprite.x - (200 + Math.sin(2 / 40) * 28)) < 1e-10);
  assert.equal(enemy.sprite.y, 207);
  assert.equal(enemy.paint.position.x, enemy.sprite.x);
  assert.equal(enemy.paint.position.y, enemy.sprite.y);
  assert.deepEqual(fired, ['laser']);
  assert.equal(enemy.cooldown, hostileWeaponFor('laser').cooldown);
  assert.ok(enemy.baseLight.alpha >= 0.2 && enemy.baseLight.alpha <= 0.36);
});

test('enemy simulation keeps boss chase and assault firing delta-time based', () => {
  const fired: string[] = [];
  const damages: number[] = [];
  const boss = simulationEnemy('boss', 200, 400);
  boss.health = 100;
  boss.maxHealth = 200;
  boss.radius = 65;
  boss.weapon = 'bossFan';
  boss.secondaryWeapon = 'bossCannon';
  boss.cooldown = 1000;
  boss.secondaryCooldown = 1000;
  boss.assaultCooldown = 1;
  const simulation = new EnemySimulation('harbor', {
    moveEvasive: (_enemy, x) => x,
    fireWeapon: (_target, weapon) => fired.push(weapon),
    launchBomberBomb: () => assert.fail('boss must not launch bomber bombs'),
    launchSpectralWave: () => assert.fail('half-health boss must not launch spectral waves'),
    damagePlayer: damage => damages.push(damage),
    removeEnemy: () => assert.fail('boss must not be removed'),
    shouldStop: () => false,
  });

  simulation.update([boss], 2, 10, { x: 300, y: 400 }, 300, 400);

  assert.equal(boss.previousX, 200);
  assert.equal(boss.previousY, 400);
  assert.equal(boss.sprite.x, 206);
  assert.equal(boss.sprite.y, 400);
  assert.deepEqual(fired, ['bossAssault']);
  assert.equal(boss.assaultCooldown, hostileWeaponFor('bossAssault').cooldown);
  assert.deepEqual(damages, []);
});

test('enemy simulation preserves ordinary contact damage and nonlethal removal', () => {
  const damages: number[] = [];
  const removals: boolean[] = [];
  const enemy = simulationEnemy('scout', 200, 200);
  enemy.cooldown = 1000;
  const simulation = new EnemySimulation('harbor', {
    moveEvasive: (_enemy, x) => x,
    fireWeapon: () => assert.fail('cooldown must prevent firing'),
    launchBomberBomb: () => assert.fail('scout must not launch bomber bombs'),
    launchSpectralWave: () => assert.fail('scout must not launch spectral waves'),
    damagePlayer: damage => damages.push(damage),
    removeEnemy: (_target, killed) => removals.push(killed),
    shouldStop: () => false,
  });

  simulation.update([enemy], 1, 1, { x: 200, y: 200 }, 200, 200);

  assert.deepEqual(damages, [25]);
  assert.deepEqual(removals, [false]);
});

test('enemy simulation applies boss contact damage for the swept frame duration', () => {
  const damages: { amount: number; continuous: boolean | undefined }[] = [];
  const boss = simulationEnemy('boss', 250, 400);
  boss.health = 100;
  boss.maxHealth = 200;
  boss.radius = 65;
  boss.cooldown = 1000;
  boss.secondaryCooldown = 1000;
  boss.assaultCooldown = 1000;
  const simulation = new EnemySimulation('harbor', {
    moveEvasive: (_enemy, x) => x,
    fireWeapon: () => assert.fail('cooldowns must prevent firing'),
    launchBomberBomb: () => assert.fail('boss must not launch bomber bombs'),
    launchSpectralWave: () => assert.fail('half-health boss must not launch spectral waves'),
    damagePlayer: (amount, continuous) => damages.push({ amount, continuous }),
    removeEnemy: () => assert.fail('boss must not be removed'),
    shouldStop: () => false,
  });

  simulation.update([boss], 2, 10, { x: 300, y: 400 }, 300, 400);

  assert.deepEqual(damages, [{ amount: 3, continuous: true }]);
});

test('enemy spawner reuses pooled visuals and initializes role-specific state', () => {
  const level = levels[0]!;
  const fleet = {
    scout: Texture.WHITE,
    fighter: Texture.WHITE,
    heavy: Texture.WHITE,
    bomber: Texture.WHITE,
    boss: Texture.WHITE,
    turret: Texture.WHITE,
    turretHead: Texture.WHITE,
    turretHeadMask: Texture.WHITE,
    masks: {
      scout: Texture.WHITE, fighter: Texture.WHITE, heavy: Texture.WHITE,
      bomber: Texture.WHITE, turret: Texture.WHITE,
    },
    bossLight: Texture.WHITE,
  };
  const shipsLayer = new Container();
  const shipLightLayer = new Container();
  const groundLayer = new Container();
  const effectLayer = new Container();
  const player = { x: 360, y: 1000 };
  const simulation = new EnemySimulation(level.fleet, {
    moveEvasive: (_enemy, x) => x,
    fireWeapon: () => {},
    launchBomberBomb: () => {},
    launchSpectralWave: () => {},
    damagePlayer: () => {},
    removeEnemy: () => {},
    shouldStop: () => false,
  });
  const spawner = new EnemySpawner({
    level,
    progress,
    difficulty: 'easy',
    sprites: { fleet, specialFleet: { raider: Texture.WHITE, backstabber: Texture.WHITE, hook: Texture.WHITE } },
    shipsLayer,
    shipLightLayer,
    groundLayer,
    effectLayer,
    getPlayer: () => player,
    orientTurret: (enemy, _dt, target) => simulation.updateTurret(enemy, _dt, target),
  });

  try {
    const scout = spawner.spawn('scout', 220, -60, 0);
    assert.ok(scout);
    assert.equal(scout.kind, 'scout');
    assert.equal(scout.health, Math.ceil(enemyBaseHealth('scout', level.id)
      * enemyScalingFor(progress, 0, level.duration, 'scout', level.id).healthMultiplier));
    assert.equal(scout.weapon, enemyLoadoutFor('scout', level.fleet).primary);
    assert.equal(scout.sprite.visible, true);

    scout.active = false;
    for (const kind of ['raider', 'backstabber', 'hook'] as const) {
      const special = spawner.spawn(kind, 220, -60, 0);
      assert.equal(special, scout);
      assert.equal(special.kind, kind);
      assert.equal(special.paint.visible, false);
      assert.equal(special.specialMotion.kind, kind);
      assert.equal(special.previousX, special.sprite.x);
      assert.equal(special.previousY, special.sprite.y);
      special.active = false;
    }

    scout.evadeCooldown = 20;
    scout.evadeRemaining = 10;
    scout.evadeDirection = 1;
    scout.active = false;
    const turret = spawner.spawn('turret', 150, -60, 0);
    assert.ok(turret);
    assert.equal(turret, scout);
    assert.equal(turret.spawnId, 5);
    assert.equal(turret.kind, 'turret');
    assert.equal(turret.maxHealth, 180);
    assert.equal(turret.maxShield, 0);
    assert.deepEqual([turret.evadeCooldown, turret.evadeRemaining, turret.evadeDirection], [0, 0, 0]);
    assert.equal(turret.head.visible, true);
    assert.equal(turret.shadow.visible, true);
    assert.equal(turret.baseLight.visible, true);
    assert.equal(turret.sprite.parent, groundLayer);

    turret.active = false;
    const activeEnemies = Array.from({ length: MAX_ENEMY_POOL_SIZE }, () => spawner.spawn('scout', 220, -60, 0));
    assert.ok(activeEnemies.every(Boolean));
    const warnings: unknown[][] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => { warnings.push(args); };
    try {
      assert.equal(spawner.spawn('scout', 220, -60, 0), undefined);
      assert.equal(warnings.length, 1);
      assert.deepEqual(warnings[0]?.[1], { pool: 'enemies', capacity: MAX_ENEMY_POOL_SIZE, count: 1 });
    } finally {
      console.warn = originalWarn;
    }
    const boss = spawner.spawn('boss', 360, -100, 0);
    assert.ok(boss);
    assert.ok(!activeEnemies.includes(boss));
    assert.ok(activeEnemies.every(enemy => enemy?.active));
    assert.equal(boss.kind, 'boss');
    assert.equal(boss.paint.visible, false);
    assert.equal(boss.shield, boss.maxShield);
    assert.ok(boss.maxShield > 0);
    assert.equal(boss.sprite.parent, shipsLayer);
    const released = activeEnemies[0]!;
    released.active = false;
    assert.equal(spawner.spawn('fighter', 220, -60, 0), released);
    assert.equal(boss.active, true);

    const laterLevel = levels[3]!;
    const upgraded = { ...progress, armor: 3, generator: 2, weaponTiers: { ...progress.weaponTiers, kinetic: 5 } };
    const elapsed = laterLevel.duration * 0.7;
    for (const [difficulty, healthPercent, damagePercent, turretHealth] of [
      ['easy', 100, 100, 608], ['normal', 200, 185, 1215],
      ['hard', 320, 300, 1944], ['nightmare', 440, 410, 2673],
    ] as const) {
      const scaledSpawner = new EnemySpawner({
        level: laterLevel, progress: upgraded, difficulty, sprites: { fleet },
        shipsLayer, shipLightLayer, groundLayer, effectLayer,
        getPlayer: () => player, orientTurret: () => {},
      });
      for (const kind of ['scout', 'fighter', 'heavy', 'bomber', 'turret', 'boss'] as const) {
        const enemy = scaledSpawner.spawn(kind, 220, -60, elapsed);
        assert.ok(enemy);
        const scaling = enemyScalingFor(upgraded, elapsed, laterLevel.duration, kind, laterLevel.id);
        const base = kind === 'boss' ? laterLevel.bossHealth : enemyBaseHealth(kind, laterLevel.id);
        const health = base * scaling.healthMultiplier;
        assert.equal(enemy.maxHealth, Math.ceil(healthPercent === 100 ? health : health * healthPercent / 100));
        assert.equal(enemy.damageMultiplier, damagePercent === 100 ? scaling.damageMultiplier
          : scaling.damageMultiplier * damagePercent / 100);
        assert.equal(enemy.cooldownMultiplier, scaling.cooldownMultiplier);
        assert.equal(enemy.maxShield, kind === 'boss'
          ? Math.ceil(enemy.maxHealth * CORE_CONFIG.boss.shieldFraction) : 0);
        if (kind === 'turret') assert.equal(enemy.maxHealth, turretHealth);
      }
    }
  } finally {
    shipsLayer.destroy({ children: true });
    shipLightLayer.destroy({ children: true });
    groundLayer.destroy({ children: true });
    effectLayer.destroy({ children: true });
  }
});

test('a level one turret survives 29 unblocked basic plasma hits and falls on the thirtieth', () => {
  const turret = damageTarget('turret', 200, 200);
  turret.health = turret.maxHealth = enemyBaseHealth('turret', 1);
  const combat = new EnemyCombat({
    turretDestroyed: () => assert.fail('hits alone must not remove enemies'),
    explode: () => assert.fail('hits alone must not remove enemies'),
    reward: () => assert.fail('hits alone must not award credits'),
    bossDestroyed: () => assert.fail('turret is not a boss'),
  });
  const damage = primaryWeaponForProgress(progress).damage;
  for (let hit = 0; hit < 29; hit++) assert.equal(combat.hit(turret, damage), false);
  assert.equal(combat.hit(turret, damage), true);
  assert.equal(enemyProfileFor('turret').reward, 35);
});

test('enemy combat drains shields first, flashes the hit layer, and reports lethal damage', () => {
  const state = simulationEnemy('scout', 200, 200);
  state.health = 10;
  state.maxHealth = 10;
  state.shield = 5;
  state.maxShield = 5;
  const flashes: number[] = [];
  const target: EnemyDamageTarget = {
    ...state,
    sprite: { ...state.sprite, texture: Texture.WHITE },
    hitGlow: { ...state.hitGlow, flash: (_texture, color) => flashes.push(color) },
  };
  const combat = new EnemyCombat({
    turretDestroyed: () => assert.fail('scout is not a turret'),
    explode: () => assert.fail('damage alone must not remove enemies'),
    reward: () => assert.fail('damage alone must not award credits'),
    bossDestroyed: () => assert.fail('scout is not a boss'),
  });

  assert.equal(combat.hit(target, 7), false);
  assert.equal(target.shield, 0);
  assert.equal(target.health, 8);
  assert.equal(combat.hit(target, 8), true);
  assert.equal(target.health, 0);
  assert.deepEqual(flashes, [0x70edff, 0xffb05c]);
});

test('plasma bonus damage is shield-only and piercing overflow consumes shields and armor', () => {
  const shieldedTarget = { health: 3, maxHealth: 3, shield: 5, maxShield: 5 };
  const remaining = applyEnemyDamage(shieldedTarget, 10, 1.25);
  assert.deepEqual(shieldedTarget, { health: 0, maxHealth: 3, shield: 0, maxShield: 5 });
  assert.equal(remaining, 3);
});

test('only primary projectile impacts can be blocked, with level-scaled capped probabilities', () => {
  const flashes: number[] = [];
  const turret = damageTarget('turret', 200, 200);
  turret.hitGlow.flash = (_texture, color) => flashes.push(color);
  assert.equal(new EnemyDefense(1, () => 0.029).block(turret), true);
  assert.equal(new EnemyDefense(1, () => 0.03).block(turret), false);
  assert.equal(new EnemyDefense(2, () => 0.049).block(turret), true);
  assert.equal(new EnemyDefense(2, () => 0.05).block(turret), false);
  assert.equal(new EnemyDefense(20, () => 0.149).block(turret), true);
  assert.equal(new EnemyDefense(20, () => 0.15).block(turret), false);
  const bomber = damageTarget('bomber', 200, 200);
  assert.equal(new EnemyDefense(1, () => 0.019).block(bomber), true);
  assert.equal(new EnemyDefense(2, () => 0.04).block(bomber), false);
  assert.equal(new EnemyDefense(20, () => 0.12).block(bomber), false);
  assert.equal(new EnemyDefense(1, () => 0).block(damageTarget('heavy', 200, 200)), false);
  assert.deepEqual(flashes, [0x4aa2ff, 0x4aa2ff, 0x4aa2ff]);

  const combat = new EnemyCombat({
    turretDestroyed: () => assert.fail('blocked shot must not destroy'),
    explode: () => assert.fail('blocked shot must not explode'),
    reward: () => assert.fail('blocked shot must not reward'),
    bossDestroyed: () => assert.fail('turret is not a boss'),
  });
  const defense = new EnemyDefense(1, () => 0);
  const system = new ProjectileSystem(projectileVisuals(), new Container(), new Container(), {
    damagePlayer: () => assert.fail('unexpected player hit'),
    hitEnemy: (enemy, damage) => defense.block(enemy) ? false : combat.hit(enemy, damage),
    killEnemy: () => assert.fail('blocked shot must not kill'),
    hitGate: () => false,
    shouldStop: () => false,
  });
  system.fire(200, 300, 0, -100, 'playerPlasma', 50);
  system.update(1, [turret], { x: 600, y: 1100 });
  assert.equal(turret.health, 100);
  assert.equal(system.pool.items.filter(bullet => bullet.active).length, 0);
  assert.equal(combat.hit(turret, 7), false);
  assert.equal(turret.health, 93);
});

test('a blocked shot remains visible through subsequent hits until it fades or the enemy is reset', () => {
  const glow = new HitGlow(Texture.WHITE, 0xffffff);
  const turret = { ...damageTarget('turret', 200, 200), hitGlow: glow };
  const rolls = [0, 1];
  const defense = new EnemyDefense(1, () => rolls.shift() ?? 1);
  const combat = new EnemyCombat({
    turretDestroyed: () => assert.fail('turret must survive'),
    explode: () => assert.fail('turret must survive'),
    reward: () => assert.fail('turret must survive'),
    bossDestroyed: () => assert.fail('turret is not a boss'),
  });
  const bullets = new Container();
  const lights = new Container();
  const system = new ProjectileSystem(projectileVisuals(), bullets, lights, {
    damagePlayer: () => assert.fail('unexpected player hit'),
    hitEnemy: (enemy, damage) => defense.block(enemy) ? false : combat.hit(enemy, damage),
    killEnemy: () => assert.fail('turret must survive'),
    hitGate: () => false,
    shouldStop: () => false,
  });
  try {
    system.fire(200, 300, 0, -100, 'playerPlasma', 10);
    system.fire(200, 300, 0, -100, 'playerPlasma', 10);
    system.update(1, [turret], { x: 600, y: 1100 });
    assert.equal(turret.health, 90);
    assert.equal(glow.tint, 0x4aa2ff);
    assert.equal(glow.visible, true);
    glow.update(1);
    combat.hit(turret, 10);
    assert.equal(glow.tint, 0x4aa2ff);
    glow.update(CORE_CONFIG.visuals.hitGlowDuration - 1);
    combat.hit(turret, 10);
    assert.equal(glow.tint, 0xffb05c);
    glow.flash(Texture.WHITE, 0x4aa2ff, undefined, true);
    glow.reset();
    combat.hit(turret, 10);
    assert.equal(glow.tint, 0xffb05c);
  } finally {
    glow.destroy();
    bullets.destroy({ children: true });
    lights.destroy({ children: true });
  }
});

test('block markers survive immediate destruction, drift, expire and return to the pool', () => {
  const layer = new Container();
  const bullets = new Container();
  const lights = new Container();
  const effects = new BlockEffects(layer);
  const turret = damageTarget('turret', 200, 200);
  turret.health = 10;
  const rolls = [0, 1];
  const defense = new EnemyDefense(1, () => rolls.shift() ?? 1, enemy =>
    effects.spawn(enemy.sprite.x, enemy.sprite.y, enemyProfileFor(enemy.kind).speed));
  const combat = new EnemyCombat({ turretDestroyed: () => {}, explode: () => {}, reward: () => {}, bossDestroyed: () => {} });
  const system = new ProjectileSystem(projectileVisuals(), bullets, lights, {
    damagePlayer: () => assert.fail('unexpected player hit'),
    hitEnemy: (enemy, damage) => defense.block(enemy) ? false : combat.hit(enemy, damage),
    killEnemy: enemy => combat.remove(enemy, true),
    hitGate: () => false,
    shouldStop: () => false,
  });
  try {
    system.fire(200, 300, 0, -100, 'playerPlasma', 10);
    system.fire(200, 300, 0, -100, 'playerPlasma', 10);
    system.update(1, [turret], { x: 600, y: 1100 });
    const marker = layer.children[0]!;
    assert.equal(turret.active, false);
    assert.equal(marker.visible, true);
    assert.equal(marker.y, 200);
    effects.update(18);
    assert.equal(marker.y, 200 + enemyProfileFor('turret').speed * 18);
    assert.equal(marker.alpha, 1);
    effects.update(18);
    assert.equal(marker.visible, false);
    effects.spawn(300, 400, enemyProfileFor('bomber').speed);
    assert.equal(layer.children[0], marker);
    assert.equal(marker.visible, true);
    assert.equal(marker.alpha, 1);
    assert.equal(marker.y, 400);
    effects.clear();
    assert.equal(marker.visible, false);
  } finally {
    layer.destroy({ children: true });
    bullets.destroy({ children: true });
    lights.destroy({ children: true });
  }
});

test('evasion predicts primary shots, respects cooldown, delta time and screen boundaries', () => {
  const system = new ProjectileSystem(projectileVisuals(), new Container(), new Container(), {
    damagePlayer: () => {}, hitEnemy: () => false, killEnemy: () => {}, hitGate: () => false, shouldStop: () => false,
  });
  let rolls = 0;
  const defense = new EnemyDefense(1, () => { rolls++; return 0; });
  const scout = simulationEnemy('scout', 200, 200);
  system.fire(200, 500, 0, -20, 'playerPlasma', 1);
  assert.equal(defense.move(scout, 200, 1, system.pool.items), 205);
  assert.equal(scout.evadeCooldown, 180);
  assert.equal(scout.evadeRemaining, 20);
  assert.equal(rolls, 1);
  assert.equal(defense.move(scout, 205, 30, system.pool.items), 305);
  assert.equal(scout.evadeRemaining, 0);
  assert.equal(defense.move(scout, 305, 1, system.pool.items), 305);
  assert.equal(rolls, 1);

  const fighter = simulationEnemy('fighter', 45, 200);
  system.clear();
  system.fire(46, 500, 0, -20, 'playerLaser', 1);
  assert.equal(defense.move(fighter, 45, 21, system.pool.items), 150);
  const miss = simulationEnemy('scout', 400, 200);
  system.clear();
  system.fire(500, 500, 0, -20, 'playerPlasma', 1);
  system.fire(400, 500, 0, -20, 'laser', 1);
  assert.equal(defense.move(miss, 400, 1, system.pool.items), 400);
  assert.equal(miss.evadeCooldown, 0);
  system.fire(400, 500, 0, -20, 'playerPlasma', 1);
  const failure = new EnemyDefense(1, () => 0.1);
  assert.equal(failure.move(miss, 400, 1, system.pool.items), 400);
  assert.equal(miss.evadeCooldown, 180);
  assert.equal(new EnemyDefense(20, () => 0.299).move(simulationEnemy('scout', 400, 200), 400, 1, system.pool.items), 395);
  assert.equal(new EnemyDefense(20, () => 0.3).move(simulationEnemy('scout', 400, 200), 400, 1, system.pool.items), 400);

  const stepped = simulationEnemy('scout', 400, 200);
  for (let i = 0; i < 21; i++) defense.move(stepped, stepped.originX, 1, system.pool.items);
  const single = simulationEnemy('scout', 400, 200);
  defense.move(single, single.originX, 21, system.pool.items);
  assert.equal(stepped.originX, single.originX);
  const offscreen = simulationEnemy('scout', -80, 200);
  system.clear();
  system.fire(-80, 500, 0, -20, 'playerPlasma', 1);
  assert.equal(defense.move(offscreen, -80, 1, system.pool.items), -75);
  const clampedFighter = simulationEnemy('fighter', -30, 200);
  system.clear();
  system.fire(45, 500, 0, -20, 'playerPlasma', 1);
  assert.equal(defense.move(clampedFighter, 45, 1, system.pool.items, -30), 50);
  assert.equal(clampedFighter.originX, 50);
});

test('interceptor dodges predicted shots and keeps its complete turning path in bounds', () => {
  const bullets = new Container();
  const lights = new Container();
  const system = new ProjectileSystem(projectileVisuals(), bullets, lights, {
    damagePlayer: () => {}, hitEnemy: () => false, killEnemy: () => {}, hitGate: () => false, shouldStop: () => false,
  });
  try {
    const defense = new EnemyDefense(1, () => 0);
    const hook = simulationEnemy('hook', 200, 200);
    resetSpecialEnemyMotion(hook.specialMotion, 'hook', 1, 200, 1000);
    hook.specialMotion.originX = 200;
    hook.previousX = 200;
    hook.previousY = 191;
    system.fire(200, 400, 0, -20, 'playerPlasma', 1);
    assert.equal(defense.move(hook, 200, 1, system.pool.items), 209);
    assert.equal(hook.specialMotion.originX, 209);
    assert.equal(hook.evadeCooldown, 120);
    assert.equal(hook.evadeRemaining, 11);

    hook.specialMotion.originX = 45;
    hook.evadeCooldown = hook.evadeRemaining = 0;
    hook.previousX = 45;
    hook.sprite.position.set(45, 200);
    system.clear();
    system.fire(46, 400, 0, -20, 'playerPlasma', 1);
    assert.equal(defense.move(hook, 45, 1, system.pool.items), 54);
    assert.equal(hook.specialMotion.originX, 54);

    const failure = simulationEnemy('hook', 200, 200);
    resetSpecialEnemyMotion(failure.specialMotion, 'hook', 1, 200, 1000);
    failure.specialMotion.originX = 200;
    system.clear();
    system.fire(200, 400, 0, -20, 'playerPlasma', 1);
    assert.equal(new EnemyDefense(1, () => 0.6).move(failure, 200, 1, system.pool.items), 200);
    assert.equal(failure.evadeCooldown, 120);
  } finally {
    bullets.destroy({ children: true });
    lights.destroy({ children: true });
  }
});

test('interceptor evasion changes projectile collision in the live simulation', () => {
  function run(roll: number): number {
    const state = simulationEnemy('hook', 0, 0);
    resetSpecialEnemyMotion(state.specialMotion, 'hook', 1, 200, 1000);
    updateSpecialEnemyMotion(state.specialMotion, 30, 1000);
    const sprite = new Sprite(Texture.WHITE);
    sprite.position.set(state.specialMotion.x, state.specialMotion.y);
    const enemy: EnemyDamageTarget = { ...state, sprite, hitGlow: { ...state.hitGlow, flash() {} } };
    enemy.cooldown = 1000;
    const bullets = new Container();
    const lights = new Container();
    let hits = 0;
    const system = new ProjectileSystem(projectileVisuals(), bullets, lights, {
      damagePlayer: () => assert.fail('unexpected player hit'),
      hitEnemy: () => { hits++; return false; },
      killEnemy: () => assert.fail('unexpected kill'),
      hitGate: () => false,
      shouldStop: () => false,
    });
    const defense = new EnemyDefense(1, () => roll);
    const simulation = new EnemySimulation('harbor', {
      moveEvasive: (actor, x, dt, rawX) => defense.move(actor, x, dt, system.pool.items, rawX),
      fireWeapon: () => assert.fail('unexpected shot'),
      launchBomberBomb: () => assert.fail('unexpected bomb'),
      launchSpectralWave: () => assert.fail('unexpected wave'),
      damagePlayer: () => assert.fail('unexpected contact'),
      removeEnemy: () => assert.fail('unexpected removal'),
      shouldStop: () => false,
    });
    try {
      system.fire(enemy.sprite.x, 400, 0, -20, 'playerPlasma', 1);
      for (let frame = 0; frame < 20; frame++) {
        simulation.update([enemy], 1, frame / 60, { x: 700, y: 1100 }, 700, 1100);
        system.update(1, [enemy], { x: 700, y: 1100 });
      }
      return hits;
    } finally {
      sprite.destroy();
      bullets.destroy({ children: true });
      lights.destroy({ children: true });
    }
  }
  assert.equal(run(1), 1);
  assert.equal(run(0), 0);
});

test('evasion changes the swept collision outcome during enemy simulation', () => {
  function run(roll: number, kind: 'scout' | 'fighter' = 'scout', level = 1, shotY = 700, shotSpeed = 20): number {
    const state = simulationEnemy(kind, 200, 200);
    state.radius = enemyProfileFor(kind).radius;
    state.cooldown = 1000;
    const sprite = new Sprite(Texture.WHITE);
    sprite.position.set(200, 200);
    const enemy: EnemyDamageTarget = {
      ...state, sprite, hitGlow: { ...state.hitGlow, flash() {} },
    };
    let hits = 0;
    const system = new ProjectileSystem(projectileVisuals(), new Container(), new Container(), {
      damagePlayer: () => assert.fail('unexpected player hit'),
      hitEnemy: () => { hits++; return false; },
      killEnemy: () => assert.fail('unexpected kill'),
      hitGate: () => false,
      shouldStop: () => false,
    });
    const defense = new EnemyDefense(level, () => roll);
    const simulation = new EnemySimulation('harbor', {
      moveEvasive: (actor, x, dt, rawX) => defense.move(actor, x, dt, system.pool.items, rawX),
      fireWeapon: () => assert.fail('unexpected enemy shot'),
      launchBomberBomb: () => assert.fail('unexpected bomb'),
      launchSpectralWave: () => assert.fail('unexpected wave'),
      damagePlayer: () => assert.fail('unexpected contact'),
      removeEnemy: () => assert.fail('unexpected removal'),
      shouldStop: () => false,
    });
    system.fire(200, shotY, 0, -shotSpeed, 'playerPlasma', 1);
    for (let frame = 0; frame < 30; frame++) {
      simulation.update([enemy], 1, frame / 60, { x: 600, y: 1100 }, 600, 1100);
      system.update(1, [enemy], { x: 600, y: 1100 });
    }
    return hits;
  }
  assert.equal(run(0.1), 1);
  assert.equal(run(0), 0);
  for (const kind of ['scout', 'fighter'] as const) {
    assert.equal(run(1, kind, 4, 350, 24), 1);
    assert.equal(run(0, kind, 4, 350, 24), 0);
  }
});

test('projectile system preserves swept targeting, gate precedence, and special-wave cleanup', () => {
  const bulletLayer = new Container();
  const glowLayer = new Container();
  const hits: EnemyDamageTarget[] = [];
  const playerDamage: number[] = [];
  const gateTimes: number[] = [];
  let gateBlocks = false;
  const projectiles = new ProjectileSystem(projectileVisuals(), bulletLayer, glowLayer, {
    damagePlayer: damage => playerDamage.push(damage),
    hitEnemy: (enemy, _damage) => { hits.push(enemy); return false; },
    killEnemy: () => assert.fail('nonlethal test targets must not be removed'),
    hitGate: (_x1, _y1, _x2, _y2, _damage, maximumTime) => {
      gateTimes.push(maximumTime);
      return gateBlocks;
    },
    shouldStop: () => false,
  });
  const near = damageTarget('scout', 180, 100);
  near.previousX = 180;
  near.previousY = 100;
  near.radius = 20;
  const far = damageTarget('fighter', 260, 100);
  far.previousX = 260;
  far.previousY = 100;
  far.radius = 20;

  try {
    projectiles.fire(100, 100, 20, 0, 'playerPlasma', 6);
    const bullet = projectiles.pool.items[0]!;
    projectiles.update(10, [near, far], { x: 700, y: 1100 });
    assert.deepEqual(hits, [near]);
    assert.equal(bullet.sprite.x, 300);
    assert.equal(bullet.glow.x, 300);
    assert.equal(bullet.active, false);
    assert.ok(Math.abs(gateTimes[0]! - 0.3) < 1e-10);

    gateBlocks = true;
    projectiles.fire(100, 100, 20, 0, 'playerKinetic', 8);
    projectiles.update(10, [near, far], { x: 700, y: 1100 });
    assert.deepEqual(hits, [near]);
    assert.ok(Math.abs(gateTimes[1]! - 0.3) < 1e-10);

    projectiles.fire(50, 100, 0, 20, 'laser', 12);
    projectiles.update(5, [], { x: 50, y: 200 });
    assert.deepEqual(playerDamage, [12]);

    projectiles.fire(250, 400, 0, 1, 'laser', 12);
    const wave: PlayerSpecial = {
      active: true, kind: 'energyWave', orientation: 'side', age: 0,
      x: 100, y: 400, previousDistance: 55, distance: 320, hits: [],
    };
    const swept = projectiles.pool.items.find(item => item.active);
    assert.ok(swept);
    projectiles.sweepHostileProjectiles(wave);
    assert.equal(swept.active, false);
    assert.equal(swept.sprite.visible, false);
    assert.equal(swept.glow.visible, false);
  } finally {
    projectiles.clear();
    bulletLayer.destroy({ children: true });
    glowLayer.destroy({ children: true });
  }
});

test('limited hostile projectile range clips swept collisions and resets on reuse', () => {
  const bullets = new Container();
  const glows = new Container();
  const damage: number[] = [];
  const projectiles = new ProjectileSystem(projectileVisuals(), bullets, glows, {
    damagePlayer: value => damage.push(value),
    hitEnemy: () => false,
    killEnemy: () => {},
    hitGate: () => false,
    shouldStop: () => false,
  });
  try {
    projectiles.fire(100, 400, 10, 0, 'plasma', 12, 1, null, 250);
    const bullet = projectiles.pool.items[0]!;
    assert.equal(projectiles.hasImminentThreat(371, 400), false);
    projectiles.update(30, [], { x: 371, y: 400 });
    assert.equal(bullet.sprite.x, 350);
    assert.equal(bullet.glow.x, 350);
    assert.equal(bullet.active, false);
    assert.deepEqual(damage, []);
    projectiles.fire(100, 400, 10, 0, 'plasma', 12, 1, null, 250);
    projectiles.update(30, [], { x: 340, y: 400 });
    assert.deepEqual(damage, [12]);
    projectiles.fire(100, 400, 10, 0, 'laser', 12);
    projectiles.update(30, [], { x: 700, y: 400 });
    assert.equal(bullet.active, true);
    assert.equal(bullet.sprite.x, 400);
  } finally {
    projectiles.clear();
    bullets.destroy({ children: true });
    glows.destroy({ children: true });
  }
});

test('plasma splashes half damage to nearby enemies and laser pierces with overkill only', () => {
  const bullets = new Container();
  const glows = new Container();
  const splashHits: Array<{ enemy: EnemyDamageTarget; damage: number; shieldMultiplier?: number }> = [];
  const splashSystem = new ProjectileSystem(projectileVisuals(), bullets, glows, {
    damagePlayer: () => assert.fail('unexpected player hit'),
    hitEnemy: (enemy, damage, shieldMultiplier) => {
      splashHits.push({ enemy, damage, shieldMultiplier });
      return false;
    },
    killEnemy: () => assert.fail('splash targets must survive'),
    hitGate: () => false,
    shouldStop: () => false,
  });
  const direct = damageTarget('fighter', 200, 200);
  const nearby = damageTarget('scout', 230, 200);
  const outside = damageTarget('scout', 251, 200);
  const plasma = weaponFor(0, 'plasma');
  try {
    splashSystem.fire(200, 300, 0, -200, 'playerPlasma', plasma.damage, 1, plasma);
    splashSystem.update(1, [direct, nearby, outside], { x: 600, y: 1100 });
    assert.deepEqual(splashHits, [
      { enemy: direct, damage: 8, shieldMultiplier: 1.25 },
      { enemy: nearby, damage: 4, shieldMultiplier: 1.25 },
    ]);
  } finally {
    splashSystem.clear();
    bullets.removeChildren().forEach(child => child.destroy());
    glows.removeChildren().forEach(child => child.destroy());
  }

  const piercingBullets = new Container();
  const piercingGlows = new Container();
  const first = damageTarget('scout', 200, 220);
  const second = damageTarget('scout', 200, 150);
  first.health = first.shield = 2;
  const combat = new EnemyCombat({
    turretDestroyed: () => {},
    explode: () => {},
    reward: () => {},
    bossDestroyed: () => {},
  });
  const piercing = new ProjectileSystem(projectileVisuals(), piercingBullets, piercingGlows, {
    damagePlayer: () => assert.fail('unexpected player hit'),
    hitEnemy: (enemy, damage, shieldMultiplier = 1) => combat.hit(enemy, damage, shieldMultiplier),
    projectileHit: (enemy, damage, shieldMultiplier) => combat.hitProjectile(enemy, damage, shieldMultiplier),
    killEnemy: enemy => combat.remove(enemy, true),
    hitGate: () => false,
    shouldStop: () => false,
  });
  try {
    const laser = weaponFor(0, 'laser');
    piercing.fire(200, 300, 0, -200, 'playerLaser', laser.damage, 1, laser);
    piercing.update(1, [first, second], { x: 600, y: 1100 });
    assert.equal(first.active, false);
    assert.equal(second.health, 94);
    assert.equal(piercing.pool.items[0]!.active, false);

    first.active = true;
    first.health = first.shield = 2;
    second.health = 100;
    piercing.fire(200, 300, 0, -60, 'playerLaser', laser.damage, 1, laser);
    piercing.update(1, [first, second], { x: 600, y: 1100 });
    assert.equal(first.active, false);
    assert.equal(piercing.pool.items[0]!.damage, 6);
    assert.equal(piercing.pool.items[0]!.active, true);
    piercing.update(1, [first, second], { x: 600, y: 1100 });
    piercing.update(1, [first, second], { x: 600, y: 1100 });
    assert.equal(second.health, 94);
  } finally {
    piercing.clear();
    piercingBullets.removeChildren().forEach(child => child.destroy());
    piercingGlows.removeChildren().forEach(child => child.destroy());
  }
});

test('plasma hitting a gate pole splashes enemies near the impact', () => {
  const bullets = new Container();
  const glows = new Container();
  const nearby = damageTarget('scout', 130, 200);
  const outside = damageTarget('scout', 151, 200);
  const hits: Array<{ enemy: EnemyDamageTarget; damage: number }> = [];
  const system = new ProjectileSystem(projectileVisuals(), bullets, glows, {
    damagePlayer: () => assert.fail('unexpected player hit'),
    hitEnemy: (enemy, damage) => { hits.push({ enemy, damage }); return false; },
    killEnemy: () => assert.fail('splash target must survive'),
    hitGate: (_x1, _y1, _x2, _y2, _damage, _maximumTime, _minimumTime, impact) => {
      impact.x = 100;
      impact.y = 200;
      return true;
    },
    shouldStop: () => false,
  });
  try {
    const plasma = weaponFor(0, 'plasma');
    system.fire(100, 300, 0, -200, 'playerPlasma', plasma.damage, 1, plasma);
    system.update(1, [nearby, outside], { x: 600, y: 1100 });
    assert.deepEqual(hits, [{ enemy: nearby, damage: 4 }]);
  } finally {
    system.clear();
    bullets.destroy({ children: true });
    glows.destroy({ children: true });
  }
});

test('laser heat focus resets after misses, blocks, and target reuse', () => {
  const bullets = new Container();
  const glows = new Container();
  const damages: number[] = [];
  let blocked = false;
  const system = new ProjectileSystem(projectileVisuals(), bullets, glows, {
    damagePlayer: () => assert.fail('unexpected player hit'),
    hitEnemy: (_enemy, damage) => { damages.push(damage); return false; },
    projectileHit: (_enemy, damage) => {
      if (blocked) return { destroyed: false, remainingDamage: 0, applied: false };
      damages.push(damage);
      return { destroyed: false, remainingDamage: 0, applied: true };
    },
    killEnemy: () => assert.fail('target must survive'),
    hitGate: () => false,
    shouldStop: () => false,
  });
  const target = damageTarget('heavy', 200, 200);
  const laser = weaponFor(0, 'laser');
  try {
    for (let hit = 0; hit < 6; hit++) {
      system.fire(200, 300, 0, -100, 'playerLaser', laser.damage, 1, laser);
      system.update(1, [target], { x: 600, y: 1100 });
    }
    assert.deepEqual(damages, [10, 10, 10, 10, 10, 11.5]);
    system.fire(100, 100, 0, -100, 'playerLaser', laser.damage, 1, laser);
    system.update(2, [], { x: 600, y: 1100 });
    system.fire(200, 300, 0, -100, 'playerLaser', laser.damage, 1, laser);
    system.update(1, [target], { x: 600, y: 1100 });
    assert.equal(damages[6], 10);
    for (let hit = 0; hit < 5; hit++) {
      system.fire(200, 300, 0, -100, 'playerLaser', laser.damage, 1, laser);
      system.update(1, [target], { x: 600, y: 1100 });
    }
    target.spawnId++;
    system.fire(200, 300, 0, -100, 'playerLaser', laser.damage, 1, laser);
    system.update(1, [target], { x: 600, y: 1100 });
    assert.equal(damages[12], 10);
    for (let hit = 0; hit < 5; hit++) {
      system.fire(200, 300, 0, -100, 'playerLaser', laser.damage, 1, laser);
      system.update(1, [target], { x: 600, y: 1100 });
    }
    assert.equal(damages.at(-1), 11.5);
    blocked = true;
    system.fire(200, 300, 0, -100, 'playerLaser', laser.damage, 1, laser);
    system.update(1, [target], { x: 600, y: 1100 });
    blocked = false;
    system.fire(200, 300, 0, -100, 'playerLaser', laser.damage, 1, laser);
    system.update(1, [target], { x: 600, y: 1100 });
    assert.equal(damages.at(-1), 10);
  } finally {
    system.clear();
    bullets.removeChildren().forEach(child => child.destroy());
    glows.removeChildren().forEach(child => child.destroy());
  }
});

test('player projectiles test gate poles even when the enemy pool is empty', () => {
  const bullets = new Container();
  const glows = new Container();
  let gatesHit = 0;
  const system = new ProjectileSystem(projectileVisuals(), bullets, glows, {
    damagePlayer: () => assert.fail('unexpected player hit'),
    hitEnemy: () => assert.fail('unexpected enemy hit'),
    killEnemy: () => assert.fail('unexpected kill'),
    hitGate: () => { gatesHit++; return true; },
    shouldStop: () => false,
  });
  try {
    system.fire(100, 100, 0, -10, 'playerKinetic', 6);
    system.update(1, [], { x: 600, y: 1100 });
    assert.equal(gatesHit, 1);
    assert.equal(system.pool.items[0]!.active, false);
  } finally {
    system.clear();
    bullets.destroy({ children: true });
    glows.destroy({ children: true });
  }
});

test('shared projectile pool reports dropped shots and accepts new shots after recycling', () => {
  const bulletLayer = new Container();
  const glowLayer = new Container();
  const projectiles = new ProjectileSystem(projectileVisuals(), bulletLayer, glowLayer, {
    damagePlayer: () => assert.fail('no player collision expected'),
    hitEnemy: () => assert.fail('no enemy collision expected'),
    killEnemy: () => assert.fail('no enemy collision expected'),
    hitGate: () => false,
    shouldStop: () => false,
  });
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    for (let i = 0; i < projectiles.pool.items.length; i++) {
      projectiles.fire(100, 100, 0, -1, 'playerPlasma', 6);
    }
    projectiles.fire(100, 100, 0, 1, 'laser', 12);
    assert.equal(projectiles.pool.exhausted, 1);
    assert.equal(projectiles.pool.items.filter(bullet => bullet.active).length, projectiles.pool.items.length);
    assert.deepEqual(warnings[0]?.[1], { pool: 'projectiles', capacity: projectiles.pool.items.length, count: 1 });
    projectiles.update(200, [], { x: 700, y: 1100 });
    projectiles.fire(100, 100, 0, 1, 'laser', 12);
    assert.equal(projectiles.pool.exhausted, 1);
    assert.equal(projectiles.pool.items.filter(bullet => bullet.active).length, 1);
  } finally {
    console.warn = originalWarn;
    projectiles.clear();
    bulletLayer.destroy({ children: true });
    glowLayer.destroy({ children: true });
  }
});

test('pooled laser width scales its core and glow and resets for the next projectile', () => {
  const bullets = new Container();
  const glows = new Container();
  const system = new ProjectileSystem(projectileVisuals(), bullets, glows, {
    damagePlayer: () => assert.fail('unexpected player hit'),
    hitEnemy: () => assert.fail('unexpected enemy hit'),
    killEnemy: () => assert.fail('unexpected kill'),
    hitGate: () => false,
    shouldStop: () => false,
  });
  try {
    system.fire(100, 100, 0, -1, 'playerLaser', 10, primaryShotWidth('laser', 5));
    const projectile = system.pool.items[0]!;
    assert.equal(projectile.sprite.scale.x, 1.6);
    assert.equal(projectile.glow.scale.x, 1.6);
    system.clear();
    system.fire(100, 100, 0, -1, 'playerKinetic', 8);
    assert.equal(projectile.sprite.scale.x, 1);
    assert.equal(projectile.glow.scale.x, 1);
  } finally {
    system.clear();
    bullets.destroy({ children: true });
    glows.destroy({ children: true });
  }
});

test('incoming hostile projectiles are predicted only when their path reaches the player within one second', () => {
  const bullets = new Container();
  const glows = new Container();
  const system = new ProjectileSystem(projectileVisuals(), bullets, glows, {
    damagePlayer: () => assert.fail('unexpected player hit'),
    hitEnemy: () => assert.fail('unexpected enemy hit'),
    killEnemy: () => assert.fail('unexpected kill'),
    hitGate: () => false,
    shouldStop: () => false,
  });
  try {
    system.fire(100, 100, 0, 1, 'playerPlasma', 6);
    assert.equal(system.hasImminentThreat(100, 160), false);
    system.clear();
    system.fire(100, 100, 0, -1, 'laser', 12);
    assert.equal(system.hasImminentThreat(100, 160), false);
    system.clear();
    system.fire(100, 100, 0, 1, 'laser', 12);
    assert.equal(system.hasImminentThreat(100, 181), false);
    assert.equal(system.hasImminentThreat(121, 160), false);
    assert.equal(system.hasImminentThreat(100, 180), true);
    system.clear();
    assert.equal(system.hasImminentThreat(100, 160), false);
  } finally {
    bullets.destroy({ children: true });
    glows.destroy({ children: true });
  }
});

test('enemy combat applies kill rewards by role and skips kill effects on escape', () => {
  const events: string[] = [];
  const combat = new EnemyCombat({
    turretDestroyed: () => events.push('wreck'),
    explode: enemy => events.push(`explode:${enemy.kind}`),
    reward: (credits, enemy) => events.push(`reward:${credits}:${enemy.kind}`),
    bossDestroyed: () => events.push('boss-outro'),
  });
  const turret = simulationEnemy('turret', 150, 300);
  let resets = 0;
  turret.hitGlow.reset = () => { resets++; };

  combat.remove(turret, true);

  assert.deepEqual(events, ['wreck', 'explode:turret', 'reward:35:turret']);
  assert.equal(turret.active, false);
  assert.equal(turret.sprite.visible, false);
  assert.equal(turret.paint.visible, false);
  assert.equal(turret.head.visible, false);
  assert.equal(resets, 1);

  const boss = simulationEnemy('boss', 360, 250);
  combat.remove(boss, true);
  assert.deepEqual(events, ['wreck', 'explode:turret', 'reward:35:turret', 'reward:150:boss', 'boss-outro']);

  const escaped = simulationEnemy('fighter', 200, 1300);
  combat.remove(escaped, false);
  assert.equal(escaped.active, false);
  assert.deepEqual(events, ['wreck', 'explode:turret', 'reward:35:turret', 'reward:150:boss', 'boss-outro']);
});

test('pickup system respects scheduling phases and collects swept health pickups once', () => {
  const collected: string[] = [];
  const defense = { health: 80, maxHealth: 100, shield: 60, maxShield: 60 };
  const pickups = new PickupSystem(
    2,
    { energy: Texture.WHITE, shield: Texture.WHITE },
    { collected: kind => collected.push(kind) },
  );
  try {
    pickups.update(0, 12, 'outro', defense, 30, 100, 150, 100);
    assert.equal(pickups.children[0]?.visible, false);
    pickups.update(0, 11.99, 'waves', defense, 30, 100, 150, 100);
    assert.equal(pickups.children[0]?.visible, false);
    pickups.update(0, 12, 'waves', defense, 30, 100, 150, 100);
    const sprite = pickups.children[0];
    assert.ok(sprite instanceof Sprite);
    assert.equal(sprite.visible, true);
    assert.equal(sprite.x, 90);
    assert.equal(sprite.y, -48);
    sprite.position.set(90, 100);
    pickups.update(1, 12, 'waves', defense, 30, 100, 150, 100);
    assert.equal(defense.health, 100);
    assert.deepEqual(collected, ['energy']);
    assert.ok(Math.abs(sprite.y - 102.4) < 1e-10);
    assert.equal(sprite.visible, false);
    pickups.update(1, 12, 'waves', defense, 30, 100, 150, 100);
    assert.deepEqual(collected, ['energy']);
  } finally {
    pickups.destroy({ children: true });
  }
});

test('pickup system skips full defenses and clears active pickups', () => {
  const collected: string[] = [];
  const defense = { health: 100, maxHealth: 100, shield: 60, maxShield: 60 };
  const pickups = new PickupSystem(
    2,
    { energy: Texture.WHITE, shield: Texture.WHITE },
    { collected: kind => collected.push(kind) },
  );
  try {
    pickups.update(0, 12, 'boss', defense, 436, 200, 436, 200);
    assert.equal(pickups.children.some(child => child.visible), false);

    defense.health = 80;
    pickups.update(0, 30, 'boss', defense, 436, 200, 436, 200);
    const sprite = pickups.children.find(child => child.visible);
    assert.ok(sprite instanceof Sprite);
    assert.equal(sprite.x, 436);
    assert.equal(sprite.visible, true);
    pickups.clear();
    assert.equal(sprite.visible, false);
    assert.deepEqual(collected, []);
  } finally {
    pickups.destroy({ children: true });
  }
});

test('emergency aid prioritizes critical armor and obeys the 30-second cooldown', () => {
  const defense = { health: 30, maxHealth: 100, shield: 10, maxShield: 60 };
  const collected: string[] = [];
  const pickups = new PickupSystem(
    2,
    { energy: Texture.WHITE, shield: Texture.EMPTY },
    { collected: kind => collected.push(kind) },
  );
  try {
    pickups.update(0, 0, 'outro', defense, 360, 700, 360, 700, true);
    assert.equal(pickups.children.some(child => child.visible), false);
    pickups.update(0, 0, 'waves', defense, 360, 700, 360, 700);
    const first = pickups.children[0];
    assert.ok(first instanceof Sprite);
    assert.equal(first.texture, Texture.WHITE);
    assert.deepEqual([first.x, first.y], [360, 520]);
    first.position.set(360, 700);
    pickups.update(0, 0, 'waves', defense, 360, 700, 360, 700);
    assert.equal(defense.health, 55);
    assert.deepEqual(collected, ['energy']);
    pickups.update(0, 29.99, 'boss', defense, 360, 700, 360, 700);
    assert.equal(pickups.children.some(child => child.visible), true);
    pickups.clear();
    assert.equal(pickups.canSpawnEmergency(29.99, 'boss'), false);
    pickups.update(0, 30, 'boss', defense, 360, 700, 360, 700);
    const second = pickups.children.find(child => child.visible && child.y === 520);
    assert.ok(second instanceof Sprite);
    assert.equal(second.texture, Texture.EMPTY);
    assert.deepEqual([second.x, second.y], [360, 520]);
    assert.equal(pickups.canSpawnEmergency(59.99, 'boss'), false);
    assert.equal(pickups.canSpawnEmergency(60, 'boss'), true);
  } finally {
    pickups.destroy({ children: true });
  }
});

test('predicted-threat aid waits at full shield until it can be collected', () => {
  const defense = { health: 100, maxHealth: 100, shield: 60, maxShield: 60 };
  const collected: string[] = [];
  const pickups = new PickupSystem(
    2,
    { energy: Texture.WHITE, shield: Texture.EMPTY },
    { collected: kind => collected.push(kind) },
  );
  try {
    pickups.update(0, 0, 'waves', defense, 360, 700, 360, 700, true);
    const aid = pickups.children[0];
    assert.ok(aid instanceof Sprite);
    assert.equal(aid.texture, Texture.EMPTY);
    aid.position.set(360, 700);
    pickups.update(0, 1, 'waves', defense, 360, 700, 360, 700, true);
    assert.equal(aid.visible, true);
    assert.deepEqual(collected, []);
    defense.shield = 40;
    pickups.update(0, 2, 'waves', defense, 360, 700, 360, 700, true);
    assert.equal(defense.shield, 60);
    assert.equal(aid.visible, false);
    assert.deepEqual(collected, ['shield']);
    pickups.update(0, 29.99, 'waves', defense, 360, 700, 360, 700, true);
    assert.equal(pickups.children.some(child => child.visible), false);
    pickups.update(0, 30, 'waves', defense, 360, 700, 360, 700, true);
    assert.equal(pickups.children.some(child => child.visible), true);
  } finally {
    pickups.destroy({ children: true });
  }
});

test('level one supplies and emergency aid arrive sooner without changing other levels', () => {
  for (const [level, scheduledAt, emergencyAt] of [[1, 24, 20], [2, 30, 30]] as const) {
    const defense = { health: 80, maxHealth: 100, shield: 60, maxShield: 60 };
    const pickups = new PickupSystem(level, { energy: Texture.WHITE, shield: Texture.EMPTY }, { collected: () => {} });
    try {
      pickups.update(0, 12, 'waves', defense, 360, 700, 360, 700);
      assert.equal(pickups.children.filter(child => child.visible).length, 1);
      pickups.clear();
      pickups.update(0, scheduledAt - 0.01, 'waves', defense, 360, 700, 360, 700);
      assert.equal(pickups.children.some(child => child.visible), false);
      pickups.update(0, scheduledAt, 'waves', defense, 360, 700, 360, 700);
      assert.equal(pickups.children.filter(child => child.visible).length, 1);
    } finally {
      pickups.destroy({ children: true });
    }

    const emergency = new PickupSystem(level, { energy: Texture.WHITE, shield: Texture.EMPTY }, { collected: () => {} });
    try {
      defense.health = 30;
      emergency.update(0, 0, 'waves', defense, 360, 700, 360, 700);
      assert.equal(emergency.children.filter(child => child.visible).length, 1);
      emergency.clear();
      assert.equal(emergency.canSpawnEmergency(emergencyAt - 0.01, 'boss'), false);
      assert.equal(emergency.canSpawnEmergency(emergencyAt, 'boss'), true);
      emergency.update(0, emergencyAt, 'boss', defense, 360, 700, 360, 700);
      assert.ok(emergency.children.some(child => child.visible && child.y === 520));
    } finally {
      emergency.destroy({ children: true });
    }
  }
});

test('touch input keeps movement when a different finger lifts and reset clears queued actions', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  const canvas = Object.assign(new EventTarget(), {
    focus: () => {},
    setPointerCapture: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 1280 }),
  }) as HTMLCanvasElement;
  const input = new Input(canvas);
  const pointer = (name: string, pointerId: number) => {
    canvas.dispatchEvent(Object.assign(new Event(name), { pointerId, clientX: 120, clientY: 400 }));
  };
  try {
    pointer('pointerdown', 1);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      pointer(name, 2);
      assert.deepEqual(input.pointer, { x: 120, y: 400 });
    }
    pointer('pointerup', 1);
    assert.equal(input.pointer, null);
    pointer('pointerdown', 3);
    input.bombPressed = true;
    input.pausePressed = true;
    input.reset();
    assert.equal(input.pointer, null);
    assert.equal(input.bombPressed, false);
    assert.equal(input.pausePressed, false);
  } finally {
    input.destroy();
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('wave keys queue distinct presses in order, ignore repeats and reset cleanly', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalElement = Object.getOwnPropertyDescriptor(globalThis, 'HTMLElement');
  const target = new EventTarget();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: target });
  Object.defineProperty(globalThis, 'HTMLElement', { configurable: true, value: class {} });
  const input = new Input(new EventTarget() as HTMLCanvasElement);
  const key = (code: string, repeat = false): void => {
    target.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code, repeat }));
  };
  try {
    key('KeyV');
    key('KeyV', true);
    key('KeyT');
    key('KeyV');
    assert.deepEqual(input.waveCommands, ['next', 'side', 'next']);
    input.reset();
    assert.deepEqual(input.waveCommands, []);
  } finally {
    input.destroy();
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (originalElement) Object.defineProperty(globalThis, 'HTMLElement', originalElement);
    else Reflect.deleteProperty(globalThis, 'HTMLElement');
  }
});

test('destroyed input does not accept events after a run is interrupted', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const target = new EventTarget();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: target });
  const canvas = Object.assign(new EventTarget(), {
    focus: () => {},
    setPointerCapture: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 720, height: 1280 }),
  }) as HTMLCanvasElement;
  const input = new Input(canvas);
  try {
    input.destroy();
    canvas.dispatchEvent(Object.assign(new Event('pointerdown'), {
      pointerId: 1, clientX: 120, clientY: 400,
    }));
    assert.equal(input.pointer, null);
    assert.equal(input.keys.size, 0);
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('pickups restore health and shield only when below their caps', () => {
  const defense = { health: 80, maxHealth: 100, shield: 20, maxShield: 60 };
  assert.equal(isPickupUseful('energy', defense), true);
  assert.equal(isPickupUseful('shield', defense), true);
  assert.equal(applyPickup('energy', defense), true);
  assert.equal(defense.health, 100);
  assert.equal(defense.shield, 20);
  assert.equal(isPickupUseful('energy', defense), false);
  assert.equal(applyPickup('energy', defense), false);
  assert.equal(applyPickup('shield', defense), true);
  assert.equal(defense.shield, 45);
  assert.equal(defense.health, 100);
  assert.equal(defense.shield, 45);
  assert.equal(text('en-US', 'pickupShield'), 'SHIELD RECOVERED');
  assert.equal(text('hu-HU', 'pickupHealth'), 'ÉLETERŐ VISSZATÖLTVE');
});

test('demo input does not control the ship', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const target = new EventTarget();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: target });
  const canvas = new EventTarget() as HTMLCanvasElement;
  const input = new Input(canvas, false);
  try {
    target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Space', repeat: false }));
    canvas.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 1, clientX: 120, clientY: 400 }));
    assert.equal(input.keys.size, 0);
    assert.equal(input.pointer, null);
    assert.equal(input.bombPressed, false);
    assert.equal(input.pausePressed, false);
  } finally {
    input.destroy();
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('level validation rejects malformed or unordered wave schedules', () => {
  const level = levels[0];
  assert.ok(level);
  const wave = level.waves[0];
  assert.ok(wave);

  assert.equal(isValidLevel(level), true);
  assert.equal(isValidLevel(null), false);
  assert.equal(isValidLevel({ ...level, terrain: null }), false);
  assert.equal(isValidLevel({ ...level, duration: 0 }), false);
  assert.equal(isValidLevel({ ...level, fleet: 'unknown' }), false);
  assert.equal(isValidLevel({ ...level, name: { hu: 'Pálya', en: '', de: 'Level' } }), false);
  assert.equal(isValidLevel({ ...level, waves: [...level.waves].reverse() }), false);
  assert.equal(isValidLevel({ ...level, waves: [{ ...wave, at: level.duration }] }), false);
  assert.equal(isValidLevel({ ...level, waves: [{ ...wave, count: 0 }] }), false);
  assert.equal(isValidLevel({ ...level, waves: [{ ...wave, count: 41 }] }), false);
  assert.equal(isValidLevel({ ...level, waves: [
    { at: 1, count: 20, kind: 'heavy' }, { at: 2, count: 20, kind: 'bomber' },
  ] }), true);
  assert.equal(isValidLevel({ ...level, waves: [{ ...wave, kind: 'unknown' }] }), false);
  assert.equal(isValidLevel({ ...level, gates: [{ at: 1, left: 32, right: 688, mode: 'constant' }] }), false);
});

test('campaign validation rejects overlapping waves that can exhaust the enemy pool', () => {
  const level = structuredClone(levels[0]!);
  level.waves = [
    { at: 0, count: 40, kind: 'scout' },
    { at: 1, count: 1, kind: 'fighter' },
  ];
  assert.ok(getLevelCatalogIssues([level]).some(issue =>
    issue.path === 'levels[0].waves[1]' && issue.code === 'wave-capacity'));

  level.waves[1]!.at = 8;
  assert.ok(!getLevelCatalogIssues([level]).some(issue => issue.code === 'wave-capacity'));
  level.waves = [
    { at: 0, count: 20, kind: 'turret' },
    { at: 8, count: 20, kind: 'scout' },
    { at: 8, count: 1, kind: 'scout' },
  ];
  assert.ok(getLevelCatalogIssues([level]).some(issue =>
    issue.path === 'levels[0].waves[2]' && issue.code === 'wave-capacity'));
});

test('persistent interceptors reserve pool slots for all later waves', () => {
  const level = structuredClone(levels[3]!);
  level.waves = [
    { at: 1, count: 20, kind: 'hook' },
    { at: 100, count: 21, kind: 'scout' },
  ];
  assert.ok(getLevelCatalogIssues([level]).some(issue =>
    issue.path === 'levels[0].waves[1]' && issue.code === 'wave-capacity'));
  level.waves[1]!.count = 20;
  assert.ok(!getLevelCatalogIssues([level]).some(issue => issue.code === 'wave-capacity'));
});

test('wave capacity accounts for staggered rows and scheduling at the escape boundary', () => {
  const level = structuredClone(levels[0]!);
  const escapeSeconds = (HEIGHT + 80 - CORE_CONFIG.enemies.spawn.y + CORE_CONFIG.enemies.spawn.rowOffset)
    / CORE_CONFIG.enemies.profiles.scout.speed / CORE_CONFIG.timing.framesPerSecond;
  const margin = 2 * CORE_CONFIG.timing.maximumDeltaTime / CORE_CONFIG.timing.framesPerSecond;
  level.waves = [
    { at: 0, count: 40, kind: 'scout' },
    { at: escapeSeconds + margin, count: 21, kind: 'fighter' },
  ];
  assert.ok(getLevelCatalogIssues([level]).some(issue => issue.code === 'wave-capacity'));
  level.waves[1]!.at += 0.001;
  assert.ok(!getLevelCatalogIssues([level]).some(issue => issue.code === 'wave-capacity'));
});

test('accepted wave spacing fits the pool during capped-frame enemy simulation', () => {
  const level = structuredClone(levels[0]!);
  const escapeSeconds = (HEIGHT + 80 - CORE_CONFIG.enemies.spawn.y + CORE_CONFIG.enemies.spawn.rowOffset)
    / CORE_CONFIG.enemies.profiles.scout.speed / CORE_CONFIG.timing.framesPerSecond;
  level.waves = [
    { at: 0, count: 40, kind: 'scout' },
    { at: escapeSeconds + 2 * CORE_CONFIG.timing.maximumDeltaTime / CORE_CONFIG.timing.framesPerSecond + 0.001,
      count: 21, kind: 'fighter' },
  ];
  assert.ok(!getLevelCatalogIssues([level]).some(issue => issue.code === 'wave-capacity'));
  const enemies: EnemyActor[] = [];
  const scheduler = new WaveScheduler();
  const simulation = new EnemySimulation(level.fleet, {
    moveEvasive: (_enemy, x) => x,
    fireWeapon: () => {},
    launchBomberBomb: () => {},
    launchSpectralWave: () => {},
    damagePlayer: () => assert.fail('distant player must not be hit'),
    removeEnemy: enemy => { enemy.active = false; },
    shouldStop: () => false,
  });
  let peak = 0;
  const dt = CORE_CONFIG.timing.maximumDeltaTime;
  const player = { x: -10000, y: -10000 };
  for (let elapsed = dt / CORE_CONFIG.timing.framesPerSecond; elapsed < 9;
    elapsed += dt / CORE_CONFIG.timing.framesPerSecond) {
    scheduler.advance(level.waves, elapsed, wave => {
      for (let i = 0; i < wave.count; i++) {
        enemies.push(simulationEnemy(wave.kind, 100,
          CORE_CONFIG.enemies.spawn.y - (i % 2) * CORE_CONFIG.enemies.spawn.rowOffset));
      }
      peak = Math.max(peak, enemies.filter(enemy => enemy.active).length);
    });
    simulation.update(enemies, dt, elapsed, player, player.x, player.y);
  }
  assert.equal(peak, MAX_ENEMY_POOL_SIZE);
  assert.equal(enemies.length, 61);
});

test('combat budget uses current campaign baselines and rejects levels outside their range', () => {
  assert.deepEqual(levels.map(calculateLevelCombatPoints), [193, 266, 353, 409]);
  assert.deepEqual(combatBudgetRange(1), { minimum: 144, maximum: 194 });
  assert.deepEqual(combatBudgetRange(5), { minimum: 363, maximum: 489 });
  assert.equal(calculateLevelCombatPoints(null), null);

  const atMinimum = structuredClone(levels[0]!);
  atMinimum.bossHealth = 100;
  atMinimum.gates = [];
  atMinimum.waves = Array.from({ length: 4 }, (_, index) => ({
    at: index * 8, count: index === 3 ? 23 : 40, kind: 'scout' as const,
  }));
  assert.equal(calculateLevelCombatPoints(atMinimum), 144);
  assert.equal(isValidLevel(atMinimum), true);

  const atMaximum = structuredClone(atMinimum);
  atMaximum.waves = Array.from({ length: 5 }, (_, index) => ({
    at: index * 8, count: index === 4 ? 33 : 40, kind: 'scout' as const,
  }));
  assert.equal(calculateLevelCombatPoints(atMaximum), 194);
  assert.equal(isValidLevel(atMaximum), true);

  const tooEasy = structuredClone(levels[0]!);
  tooEasy.waves = [];
  tooEasy.gates = [];
  tooEasy.bossHealth = 1;
  assert.ok(getLevelCatalogIssues([tooEasy]).some(issue =>
    issue.path === 'levels[0].combatBudget' && issue.code === 'combat-budget-low'));

  const tooHard = structuredClone(levels[0]!);
  tooHard.waves = Array.from({ length: 10 }, (_, index) => ({
    at: index, count: 40, kind: 'turret' as const,
  }));
  assert.ok(getLevelCatalogIssues([tooHard]).some(issue =>
    issue.path === 'levels[0].combatBudget' && issue.code === 'combat-budget-high'));
});

test('updated campaign preserves its scheduled bosses, waves and gate events', () => {
  assert.deepEqual(levels.map(level => ({
    id: level.id,
    duration: level.duration,
    bossHealth: level.bossHealth,
    waveCount: level.waves.length,
    gateCount: level.gates.length,
  })), [
    { id: 1, duration: 60, bossHealth: 2200, waveCount: 19, gateCount: 5 },
    { id: 2, duration: 90, bossHealth: 3600, waveCount: 24, gateCount: 4 },
    { id: 3, duration: 120, bossHealth: 4700, waveCount: 24, gateCount: 5 },
    { id: 4, duration: 150, bossHealth: 6000, waveCount: 28, gateCount: 5 },
  ]);

  assert.equal(levels[0]!.waves.find(wave => wave.id === 'legacy-wave-3')?.count, 2);
  assert.equal(levels[0]!.waves.find(wave => wave.id === 'legacy-wave-17')?.count, 1);
  assert.equal(levels[1]!.gates.find(gate => gate.id === 'legacy-gate-1')?.left, 60);
  assert.equal(levels[1]!.gates.find(gate => gate.id === 'legacy-gate-3')?.left, 48);
  assert.equal(levels[1]!.waves.find(wave => wave.id === 'w-8e7cfda7-4cbc-45b6-b2e0-d4f93946e435')?.count, 2);
  assert.equal(levels[2]!.waves.find(wave => wave.id === 'legacy-wave-4')?.count, 4);
  assert.equal(levels[2]!.waves.find(wave => wave.id === 'legacy-wave-6')?.count, 4);
  assert.equal(levels[2]!.waves.find(wave => wave.id === 'legacy-wave-8')?.count, 10);
  assert.equal(levels[2]!.waves.find(wave => wave.id === 'legacy-wave-14')?.count, 3);
  assert.equal(levels[3]!.waves.find(wave => wave.id === 'legacy-wave-4')?.count, 3);
  const specialTimes = (levelIndex: number, kind: 'raider' | 'backstabber' | 'hook') =>
    levels[levelIndex]!.waves.filter(wave => wave.kind === kind).map(wave => wave.at);
  assert.deepEqual(specialTimes(1, 'raider'), [24, 51, 71]);
  assert.deepEqual(specialTimes(2, 'raider'), [21, 64]);
  assert.deepEqual(specialTimes(2, 'backstabber'), [46, 78, 94]);
  assert.deepEqual(specialTimes(3, 'raider'), [34, 107]);
  assert.deepEqual(specialTimes(3, 'backstabber'), [70, 124]);
  assert.deepEqual(specialTimes(3, 'hook'), [55, 112, 132]);
  for (const level of levels) {
    for (const wave of level.waves) {
      if (wave.kind === 'backstabber') {
        assert.equal(wave.count, 3);
        assert.equal(wave.zone, 'full');
      } else if (wave.kind === 'raider' || wave.kind === 'hook') {
        assert.equal(wave.count, 2);
      }
    }
  }
});

test('campaign diagnostics report precise JSON paths and reasons for multiple invalid fields', () => {
  const invalid = structuredClone(levels[0]);
  assert.ok(invalid);
  const wave = invalid.waves[0];
  const gate = invalid.gates[0];
  assert.ok(wave);
  assert.ok(gate);
  invalid.duration = 0;
  invalid.name.hu = '';
  wave.count = 41;
  gate.right = 720;

  const issues = getLevelCatalogIssues([invalid, ...levels.slice(1)]);
  assert.ok(issues.some(issue => issue.path === 'levels[0].duration' && issue.code === 'positive-number'));
  assert.ok(issues.some(issue => issue.path === 'levels[0].name.hu' && issue.code === 'text-required'));
  assert.ok(issues.some(issue => issue.path === 'levels[0].waves[0].count' && issue.code === 'wave-count'));
  assert.ok(issues.some(issue => issue.path === 'levels[0].gates[0].right' && issue.code === 'gate-right'));
  assert.throws(() => validateLevelCatalog([invalid, ...levels.slice(1)]), /levels\[0\]\.name\.hu/);
});

test('heavy and bomber use independent profiles and small-enemy stage scaling', () => {
  assert.deepEqual(enemyProfileFor('heavy'), {
    health: 48, width: 92, height: 98, speed: 1.9, radius: 36, reward: 25,
  });
  assert.deepEqual(enemyProfileFor('bomber'), {
    health: 36, width: 96, height: 78, speed: 1.8, radius: 36, reward: 30,
  });
  assert.equal(enemyBaseHealth('heavy', 3), 60);
  assert.equal(enemyBaseHealth('bomber', 3), 48);
  for (const kind of ['scout', 'fighter', 'heavy', 'bomber'] as const) {
    for (const levelId of [2, 3, 4]) {
      assert.equal(enemyBaseHealth(kind, levelId) - enemyBaseHealth(kind, levelId - 1), 6);
    }
  }
  const approach = enemyScalingFor(progress, 75, 150, 'bomber', 3);
  assert.equal(approach.healthMultiplier, 1.6);
  assert.equal(approach.cooldownMultiplier, 1 / 1.125);
  assert.equal(enemyScalingFor(progress, 150, 150, 'turret', 3).healthMultiplier, 1);
  const scout = enemyProfileFor('scout');
  const scale = enemySpriteScale(scout, 72, 132);
  assert.equal(72 * scale.x, scout.width);
  assert.equal(132 * scale.y, scout.height);
  const down = steerBomberBomb(0, 2.4, 100, 100, 300, 100, 1);
  assert.ok(down.x > 0);
  assert.ok(down.y < 2.4);
  assert.ok(Math.hypot(down.x, down.y) < 2.5);
});

test('external campaigns validate atomically before replacing the shared level list', async t => {
  const previous = [...levels];
  assert.throws(() => getCampaignContentHash(), /not been loaded/);
  const original = await createCampaign(previous, 'test');
  const fifth = { ...structuredClone(previous[3]), id: 5 };
  const valid = await createCampaign([...previous, fifth], 'test');
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(serializeCampaign(valid)));
  try {
    await loadLevelCatalog('./levels.json');
    assert.equal(levels.length, 5);
    assert.equal(levels[4]?.id, 5);
    assert.equal(getCampaignContentHash(), valid.meta.contentHash);
    assert.deepEqual(request.mock.calls[0]?.arguments, ['./levels.json', { cache: 'no-store' }]);
    const snapshot: RunCampaign = { difficulty: 'easy', levelIds: levels.map(level => level.id), contentHash: getCampaignContentHash() };
    request.mock.mockImplementation(async () => new Response(serializeCampaign(original)));
    await loadLevelCatalog('./levels.json');
    assert.equal(getCampaignContentHash(), original.meta.contentHash);
    assert.equal(snapshot.contentHash, valid.meta.contentHash);
    assert.deepEqual(snapshot.levelIds, [1, 2, 3, 4, 5]);
    request.mock.mockImplementation(async () => new Response(serializeCampaign(valid)));
    await loadLevelCatalog('./levels.json');
    const invalid = structuredClone(valid);
    invalid.levels[1]!.id = 3;
    invalid.meta.contentHash = await campaignContentHash(invalid.levels);
    request.mock.mockImplementation(async () => new Response(serializeCampaign(invalid)));
    await assert.rejects(loadLevelCatalog('./levels.json'), /id-sequence/);
    assert.equal(levels.length, 5);
    assert.equal(getCampaignContentHash(), valid.meta.contentHash);
    request.mock.mockImplementation(async () => new Response('unavailable', { status: 503 }));
    await assert.rejects(loadLevelCatalog('./levels.json'), /503/);
    request.mock.mockImplementation(async () => new Response('<html>'));
    await assert.rejects(loadLevelCatalog('./levels.json'), SyntaxError);
    assert.equal(levels.length, 5);
    const legacy = structuredClone(previous);
    delete legacy[0]!.waves[0]!.id;
    delete legacy[0]!.gates[0]!.id;
    assert.equal(campaignNeedsEventIds(legacy), true);
    const migrated = validateLevelCatalog(legacy);
    assert.equal(migrated[0]!.waves[0]!.id, 'legacy-wave-0');
    assert.equal(migrated[0]!.gates[0]!.id, 'legacy-gate-0');
    assert.equal(campaignNeedsEventIds(migrated), false);
    assert.equal(legacy[0]!.waves[0]!.id, undefined);
    request.mock.mockImplementation(async () => new Response(JSON.stringify(legacy)));
    await assert.rejects(loadLevelCatalog('./levels.json'), /Legacy campaign/);
    assert.equal(levels.length, 5);
    assert.equal(getCampaignContentHash(), valid.meta.contentHash);
    assert.throws(() => validateLevelCatalog([]), /non-empty/);
    assert.throws(() => validateLevelCatalog([previous[0], { ...fifth, fleet: 'unknown' }]), /index 1/);
  } finally {
    request.mock.mockImplementation(async () => new Response(serializeCampaign(original)));
    await loadLevelCatalog('./levels.json');
  }
});

test('versioned campaign verifies metadata, canonical hash and gameplay rules without bypasses', async () => {
  assert.equal(canonicalCampaignData({ numbers: [333333333.33333329, 1e30, 4.50, 2e-3, 1e-27] }),
    '{"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27]}');
  assert.throws(() => canonicalCampaignData({ name: '\ud800' }), /invalid Unicode/);
  const campaign = await createCampaign(levels, 'test');
  assert.deepEqual(await validateCampaign(JSON.parse(serializeCampaign(campaign))), campaign);

  const reordered = structuredClone(campaign.levels);
  const first = reordered[0]!;
  reordered[0] = { ...first, name: { de: first.name.de, en: first.name.en, hu: first.name.hu } };
  assert.equal(await campaignContentHash(reordered), campaign.meta.contentHash);

  const changed = structuredClone(campaign);
  changed.levels[0]!.waves[0]!.count++;
  await assert.rejects(validateCampaign(changed), /meta\.contentHash: mismatch/);

  const version = structuredClone(campaign);
  version.meta.schemaVersion = 2;
  await assert.rejects(validateCampaign(version), /meta\.schemaVersion: unsupported/);
  await assert.rejects(validateCampaign({ ...campaign, meta: { ...campaign.meta, generatedBy: 'other' } }), /meta\.generatedBy/);
  await assert.rejects(validateCampaign({ ...campaign, meta: { ...campaign.meta, validatedAt: 'bad' } }), /meta\.validatedAt/);

  const invalid = structuredClone(campaign);
  invalid.levels[0]!.waves[0]!.at = invalid.levels[0]!.duration;
  invalid.meta.contentHash = await campaignContentHash(invalid.levels);
  await assert.rejects(validateCampaign(invalid), /levels\[0\]\.waves\[0\]/);
  await assert.rejects(validateCampaign([]), /campaign:.*expected object/);
});

test('reward identities survive event edits, insertion, deletion and reordering', () => {
  const level = structuredClone(levels[0]!);
  const wave = level.waves[1]!;
  const gate = level.gates[1]!;
  const waveId = waveRewardId(wave, 0);
  const gateId = gateRewardId(gate);
  const first = new RunRewards(level.id, progress, easyRun);
  first.award(waveId, 15);
  first.award(gateId, 35);

  level.waves.splice(0, 1, { ...level.waves[0]!, id: 'w-new', at: 0 });
  level.waves.splice(1, 1);
  level.waves.push({ ...wave, at: level.duration - 1 });
  level.gates.splice(0, 1, { ...level.gates[0]!, id: 'g-new', at: 0 });
  level.gates.splice(1, 1);
  level.gates.push({ ...gate, at: level.duration - 1 });
  const edited = validateLevelCatalog([level])[0]!;
  assert.equal(waveRewardId(edited.waves.at(-1)!, 0), waveId);
  assert.equal(gateRewardId(edited.gates.at(-1)), gateId);
  assert.notEqual(waveRewardId(edited.waves[0]!, 0), waveId);
  const second = new RunRewards(level.id, withEasy(progress, { rewardClaims: { 1: first.earnings().claims } }), easyRun);
  second.award(waveRewardId(edited.waves.at(-1)!, 0), 15);
  second.award(gateRewardId(edited.gates.at(-1)), 35);
  assert.equal(second.earnings().credits, 17);
  assert.throws(() => waveRewardId({ at: 0, count: 1, kind: 'scout' }, 0), /Missing/);
});

function testSpectralWaves(...args: ConstructorParameters<typeof SpectralWaves>): SpectralWaves {
  const adapter = DOMAdapter.get();
  DOMAdapter.set({ ...adapter, createCanvas: () => ({ getContext: () => null } as HTMLCanvasElement) });
  try {
    return new SpectralWaves(...args);
  } finally {
    DOMAdapter.set(adapter);
  }
}

test('spectral ring blur is baked once and pooled waves use unfiltered sprites', () => {
  let generated = 0;
  const renderer: Pick<Renderer, 'generateTexture'> = {
    generateTexture(options) {
      generated++;
      assert.ok(!(options instanceof Container));
      assert.equal(options.target.children[0].filters?.length, 1);
      assert.equal(options.target.children[1].filters?.length ?? 0, 0);
      return new Texture({ source: new TextureSource({ width: 1280, height: 1280 }) });
    },
  };
  const waves = testSpectralWaves(renderer, 'reactor', 0xee6644);
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      waves.launch(360, 255, 1);
      waves.update(108, 1000, 1000, 1000, 1000);
      assert.ok(waves.children.every(child => (child.filters?.length ?? 0) === 0));
      waves.clear();
    }
    assert.equal(generated, 1);
  } finally {
    waves.clear();
    waves.destroy({ children: true });
    waves.dispose();
  }
});

test('Sentinel wave charges on its moving source, eases its damaging front and resets pooled visuals', () => {
  let blasts = 0;
  const renderer = { generateTexture: () => new Texture({ source: new TextureSource({ width: 1280, height: 1280 }) }) };
  const waves = testSpectralWaves(renderer, 'harbor', 0x8eeaf5, () => { blasts++; });
  const boss = simulationEnemy('boss', 360, 255);
  boss.sprite.scale.x = 0.5;
  boss.sprite.scale.y = 0.75;
  boss.baseLight.scale.x = 0.5;
  boss.baseLight.scale.y = 0.75;
  boss.baseLight.alpha = 0.2;
  const ring = waves.children[0], front = waves.children[1], core = waves.children[2], charge = waves.children[3];
  assert.ok(ring instanceof Sprite);
  try {
    waves.launch(360, 255, 1, boss);
    boss.sprite.x = 390;
    assert.equal(waves.update(47, 1000, 1000, 1000, 1000), 0);
    assert.equal(blasts, 0);
    assert.equal(charge.visible, true);
    assert.equal(charge.x, 390);
    assert.equal(ring.x, 360);
    assert.ok(boss.baseLight.alpha > 0.2);
    waves.update(1, 1000, 1000, 1000, 1000);
    assert.equal(blasts, 1);
    assert.equal(front.visible, true);
    assert.equal(core.visible, true);
    assert.equal(waves.update(9, 460, 255, 460, 255), 35);
    const maximum = CORE_CONFIG.boss.spectral.maximumRadius;
    const expectedRadius = maximum * (1 - (1 - 9 * CORE_CONFIG.boss.spectral.speed / maximum) ** 3);
    assert.ok(Math.abs(ring.scale.x * 256 - expectedRadius) < 1e-10);
    assert.ok(Math.abs(boss.sprite.scale.x - 0.54) < 1e-10);
    const spark = waves.children[102];
    assert.equal(spark.visible, true);
    assert.ok(Math.abs(Math.hypot(spark.x - 360, spark.y - 255) - expectedRadius) < 1e-10);
    const sparkX = spark.x, sparkY = spark.y;
    assert.equal(waves.update(1, 460, 255, 460, 255), 0);
    assert.ok(Math.hypot(spark.x - 360, spark.y - 255) > Math.hypot(sparkX - 360, sparkY - 255));
    assert.ok(spark.alpha < 0.75);
    waves.clear();
    assert.equal(boss.sprite.scale.x, 0.5);
    assert.equal(boss.sprite.scale.y, 0.75);
    assert.equal(boss.baseLight.scale.x, 0.5);
    assert.equal(boss.baseLight.alpha, 0.2);
    assert.equal(waves.children.some(child => child.visible), false);

    waves.launch(360, 255, 1, boss);
    waves.update(48, 1000, 1000, 1000, 1000);
    waves.update(18, 1000, 1000, 1000, 1000);
    assert.equal(blasts, 2);
    assert.equal(boss.sprite.scale.x, 0.5);
  } finally {
    waves.clear();
    waves.destroy({ children: true });
    waves.dispose();
  }
});

test('other boss waves retain their patterns and gain accent-colored effects for each blast', () => {
  const renderer = { generateTexture: () => new Texture({ source: new TextureSource({ width: 1280, height: 1280 }) }) };
  for (const fleet of ['fortress', 'reactor', 'antarctic'] as const) {
    const blasts: boolean[] = [];
    const accent = 0xf08030;
    const waves = testSpectralWaves(renderer, fleet, accent, first => blasts.push(first));
    const boss = simulationEnemy('boss', 360, 255);
    try {
      waves.launch(360, 255, 1, boss);
      waves.update(58, 1000, 1000, 1000, 1000);
      const ring = waves.children[0], front = waves.children[1], core = waves.children[2];
      assert.ok(ring instanceof Sprite);
      assert.ok(front instanceof Sprite);
      assert.ok(core instanceof Sprite);
      assert.equal(ring.scale.x * 256, 60);
      assert.equal(ring.tint, accent);
      assert.equal(front.tint, accent);
      assert.equal(core.tint, 0xffffff);
      assert.equal(front.visible, true);
      assert.deepEqual(blasts, [true]);
      assert.ok(boss.sprite.scale.x > 1);
      assert.ok(Math.abs(ring.rotation - (Math.PI / 2 + 10 * spectralPatternsFor(fleet)[0].rotationSpeed)) < 1e-10);
      const detached = waves.children[101];
      assert.equal(detached.visible, true);
      waves.update(3, 1000, 1000, 1000, 1000);
      const pattern = spectralPatternsFor(fleet)[0];
      const period = 2 * Math.PI / pattern.gapCount;
      const angle = Math.atan2(detached.y - 255, detached.x - 360) - ring.rotation;
      const sectorAngle = ((angle % period) + period) % period;
      assert.ok(sectorAngle >= pattern.gapWidth / 2 && sectorAngle <= period - pattern.gapWidth / 2);
      waves.update(23, 1000, 1000, 1000, 1000);
      assert.deepEqual(blasts, fleet === 'fortress' ? [true] : [true, false]);
      if (fleet !== 'fortress') {
        const second = waves.children[133];
        assert.ok(second instanceof Sprite);
        assert.equal(second.visible, true);
        assert.equal(second.texture.frame.x, 0);
        assert.equal(second.texture.frame.y, 640);
        waves.update(9, 1000, 1000, 1000, 1000);
        assert.ok(boss.sprite.scale.x > 1);
      }
    } finally {
      waves.clear();
      assert.equal(boss.sprite.scale.x, 1);
      waves.destroy({ children: true });
      waves.dispose();
    }
  }
});

test('reactor waves independently damage once and reset their pooled hit state', () => {
  const renderer = { generateTexture: () => new Texture({ source: new TextureSource({ width: 1280, height: 1280 }) }) };
  const waves = testSpectralWaves(renderer, 'reactor', 0xee6644);
  const x = 360 + Math.cos(Math.PI / 8) * 180;
  const y = 255 + Math.sin(Math.PI / 8) * 180;
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      waves.launch(360, 255, 1);
      assert.equal(waves.update(78, x, y, x, y), 35);
      assert.equal(waves.update(30, x, y, x, y), 0);
      assert.equal(waves.update(6, x, y, x, y), 35);
      assert.equal(waves.update(1, x, y, x, y), 0);
      waves.clear();
    }
  } finally {
    waves.clear();
    waves.destroy({ children: true });
    waves.dispose();
  }
});

test('fixed spectral spokes leave equally spaced gaps that widen with the expanding blast', () => {
  const pattern = spectralPatternsFor('harbor')[0];
  assert.ok(pattern);
  for (const radius of [100, 500, 1000]) {
    for (let gap = 0; gap < 6; gap++) {
      const angle = gap * Math.PI / 3;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      assert.equal(spectralWaveHits(x, y, x, y, radius - 50, radius + 50, pattern), false);
      const spoke = angle + Math.PI / 6;
      const sx = Math.cos(spoke) * radius;
      const sy = Math.sin(spoke) * radius;
      assert.equal(spectralWaveHits(sx, sy, sx, sy, radius - 50, radius + 50, pattern), true);
    }
  }
  assert.equal(spectralWaveHits(0, -50, 0, -150, 100, 100, pattern), true);
  assert.equal(spectralWaveHits(0, -100, 0, -100, 10, 20, pattern), false);
  assert.equal(spectralWaveHits(0, 0, 0, 0, 90, 110, pattern), false);
});

test('rotating spokes sweep through gaps between frames without charging contact outside the ring', () => {
  const pattern = spectralPatternsFor('fortress')[0];
  assert.ok(pattern);
  const turn = Math.PI / 3;
  assert.equal(spectralWaveHits(500, 0, 500, 0, 500, 500, pattern, 0, turn), true);
  assert.equal(spectralWaveHits(500, 0, 500, 0, 400, 600, pattern, -turn, turn), true);
  assert.equal(spectralWaveHits(500, 0, 500, 0, 500, 500, pattern, -0.05, 0.05), false);
  assert.equal(spectralWaveHits(500, 0, 500, 0, 10, 20, pattern, 0, turn), false);
  assert.equal(spectralWaveHits(500 * Math.cos(0.05), -500 * Math.sin(0.05),
    500 * Math.cos(0.05), 500 * Math.sin(0.05), 500, 500, pattern, -0.05, 0.05), false);
});

test('escape-gap boundaries remain damaging and wrapping across pi keeps the same gap', () => {
  const pattern = spectralPatternsFor('harbor')[0];
  assert.ok(pattern);
  for (const offset of [pattern.gapWidth / 2, pattern.gapWidth / 2 + 0.001]) {
    const x = Math.cos(offset) * 500;
    const y = Math.sin(offset) * 500;
    assert.equal(spectralWaveHits(x, y, x, y, 500, 500, pattern), true);
  }
  const inside = pattern.gapWidth / 2 - 0.001;
  assert.equal(spectralWaveHits(Math.cos(inside) * 500, Math.sin(inside) * 500,
    Math.cos(inside) * 500, Math.sin(inside) * 500, 500, 500, pattern), false);
  assert.equal(spectralWaveHits(-500, 10, -500, -10, 500, 500, pattern, Math.PI), false);
});

test('reactor double blasts have four then eight stationary escape gaps', () => {
  const [first, second] = spectralPatternsFor('reactor');
  assert.ok(first);
  assert.ok(second);
  assert.equal(spectralWaveHits(500, 0, 500, 0, 450, 550, first), false);
  assert.equal(spectralWaveHits(500, 0, 500, 0, 450, 550, second), false);
  const diagonal = 500 / Math.sqrt(2);
  assert.equal(spectralWaveHits(diagonal, diagonal, diagonal, diagonal, 450, 550, first), true);
  assert.equal(spectralWaveHits(diagonal, diagonal, diagonal, diagonal, 450, 550, second), false);
});

test('antarctic double blasts rotate oppositely with delayed second wave', () => {
  const [first, second] = spectralPatternsFor('antarctic');
  assert.ok(first);
  assert.ok(second);
  assert.equal(first.gapCount, 8);
  assert.equal(second.gapCount, 8);
  assert.equal(first.rotationSpeed, Math.PI / 360);
  assert.equal(second.rotationSpeed, -Math.PI / 360);
  assert.equal(first.delay, 0);
  assert.equal(second.delay, 36);
});

test('player waves sweep both sides up to 320px and bombs use a 220px blast radius', () => {
  const wave = { kind: 'energyWave', orientation: 'side', x: 100, y: 400, previousDistance: 55, distance: 320 } as const;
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

test('forward-tilted waves sweep the 45-degree diagonals instead of the sides', () => {
  const wave = { kind: 'energyWave', orientation: 'forward', x: 100, y: 400, previousDistance: 55, distance: 320 } as const;
  assert.equal(playerSpecialHits(wave, 250, 250, 250, 250, 27), true);
  assert.equal(playerSpecialHits(wave, -50, 250, -50, 250, 27), true);
  assert.equal(playerSpecialHits(wave, 400, 400, 400, 400, 27), false);
  assert.equal(playerSpecialHits(wave, 100, 250, 100, 250, 27), false);
  assert.equal(playerSpecialHits({ ...wave, orientation: 'side' }, 250, 250, 250, 250, 27), false);
});

test('backward and mixed waves hit only their selected diagonals', () => {
  const wave = { kind: 'energyWave', x: 0, y: 0, previousDistance: 55, distance: 320 } as const;
  const targets = [[-150, -150], [150, -150], [-150, 150], [150, 150]] as const;
  for (const [orientation, expected] of [
    ['backward', [false, false, true, true]],
    ['leftForward', [true, false, false, true]],
    ['rightForward', [false, true, true, false]],
  ] as const) {
    assert.deepEqual(targets.map(([x, y]) =>
      playerSpecialHits({ ...wave, orientation }, x, y, x, y, 0)), expected);
  }
});

test('straight waves sweep their chosen direction without hitting the opposite side', () => {
  const wave = { kind: 'energyWave', x: 100, y: 400, previousDistance: 55, distance: 320 } as const;
  for (const [orientation, dy] of [['straightForward', -1], ['straightBackward', 1]] as const) {
    assert.equal(playerSpecialHits({ ...wave, orientation }, 100, 400 + dy * 200, 100, 400 + dy * 200, 0), true);
    assert.equal(playerSpecialHits({ ...wave, orientation }, 100, 400 - dy * 200, 100, 400 - dy * 200, 0), false);
    assert.equal(playerSpecialHits({ ...wave, orientation }, 250, 400, 250, 400, 0), false);
    assert.equal(playerSpecialHits({ ...wave, orientation }, 0, 400 + dy * 200, 200, 400 + dy * 200, 0), true);
  }
});

test('wave controls cycle straight and diagonal modes and the touch control includes sideways', () => {
  assert.equal(nextWaveOrientation('side', false), 'forward');
  assert.equal(nextWaveOrientation('forward', false), 'straightForward');
  assert.equal(nextWaveOrientation('straightForward', false), 'backward');
  assert.equal(nextWaveOrientation('backward', false), 'straightBackward');
  assert.equal(nextWaveOrientation('straightBackward', false), 'leftForward');
  assert.equal(nextWaveOrientation('leftForward', false), 'rightForward');
  assert.equal(nextWaveOrientation('rightForward', false), 'forward');
  assert.equal(nextWaveOrientation('rightForward', true), 'side');
  assert.equal(nextWaveOrientation('side', true), 'forward');
});

test('fast bullets hit crossed targets but not nearby misses', () => {
  assert.equal(segmentHitsCircle(0, 0, 0, 100, 0, 50, 5), true);
  assert.equal(segmentHitsCircle(0, 0, 0, 100, 6, 50, 5), false);
  assert.equal(segmentHitsCircle(0, 0, 0, 0, 0, 0, 5), true);
});

test('swept projectile entry identifies the nearer target and catches tangency and moving poles', () => {
  assert.equal(segmentCircleEntry(0, 100, 0, 0, 0, 70, 10), 0.2);
  assert.equal(segmentCircleEntry(0, 100, 0, 0, 0, 20, 10), 0.7);
  assert.equal(segmentCircleEntry(-100, 20, 100, 20, 0, 0, 20), 0.5);
  assert.equal(segmentCircleEntry(0, -100, 0, 100, 0, 0, 37), 0.315);
  assert.equal(segmentCircleEntry(0, 0, 0, 0, 0, 0, 37), 0);
  assert.equal(segmentCircleEntry(100, 0, 100, 0, 0, 0, 37), null);
  assert.equal(segmentCircleEntry(0, 100, 0, 80, 0, 0, 37), null);
  assert.equal(segmentCircleEntry(10, 0, 20, 0, 0, 0, 10), 0);
  assert.equal(segmentCircleEntry(20, 0, 10, 0, 0, 0, 10), 1);
});

test('gate paint follows damage, disabling and pooled reuse', () => {
  const textures = Array.from({ length: 5 }, () => new Texture({ source: Texture.EMPTY.source }));
  const [leftBody, leftMask, rightBody, rightMask, beam] = textures;
  assert.ok(leftBody && leftMask && rightBody && rightMask && beam);
  const rewardIndexes: number[] = [];
  const level = levels[0];
  assert.ok(level);
  const waves = [
    { id: 'gate-a', at: 0, left: 100, right: 400, mode: 'constant' as const },
    { id: 'gate-b', at: 2, left: 120, right: 420, mode: 'constant' as const },
  ];
  const defeats = new RunDefeats({ ...level, waves: [], gates: waves });
  const gates = new EnergyGates({
    gate: { left: { body: leftBody, mask: leftMask }, right: { body: rightBody, mask: rightMask }, beam },
  }, waves, 1, 0x36d9ea, (_x, _y, disabled, _side, index) => {
    if (disabled) {
      rewardIndexes.push(index);
      defeats.record(gateRewardId(waves[index]));
    }
  });
  gates.update(1, 0);
  const body = gates.children[0];
  assert.ok(body instanceof Container);
  const leftPaint = body.children.find(child => child instanceof Sprite && child.texture === leftMask);
  const rightPaint = body.children.find(child => child instanceof Sprite && child.texture === rightMask);
  assert.ok(leftPaint instanceof Sprite && rightPaint instanceof Sprite);
  assert.equal(leftPaint.tint, 0x36d9ea);
  assert.equal(leftPaint.x, 100);
  const impact = { x: 0, y: 0 };
  assert.equal(gates.hitProjectile(100, body.y, 100, body.y, 50, 1, 0, impact), true);
  assert.deepEqual(impact, { x: 100, y: body.y });
  assert.ok(leftPaint.alpha < 1 && leftPaint.visible);
  assert.equal(gates.hitProjectile(100, body.y, 100, body.y, 100), true);
  assert.equal(leftPaint.visible, false);
  assert.equal(rightPaint.tint, 0x667789);
  assert.deepEqual(defeats.stats(), { defeated: 1, total: 3 });
  assert.equal(gates.hitProjectile(400, body.y, 400, body.y, 150), true);
  assert.deepEqual(defeats.stats(), { defeated: 1, total: 3 });
  gates.clear();
  gates.update(1, 2);
  assert.equal(leftPaint.visible, true);
  assert.equal(leftPaint.alpha, 1);
  assert.equal(leftPaint.tint, 0x36d9ea);
  assert.equal(leftPaint.x, 120);
  assert.equal(rightPaint.tint, 0x36d9ea);
  assert.equal(gates.hitProjectile(120, body.y, 120, body.y, 150), true);
  assert.deepEqual(rewardIndexes, [0, 1]);
  assert.deepEqual(defeats.stats(), { defeated: 2, total: 3 });
  gates.destroy({ children: true });
  for (const texture of textures) texture.destroy(false);
});

test('run defeat statistics snapshot scheduled targets and reject duplicate or unknown kills', () => {
  const level = levels[0];
  assert.ok(level);
  const wave: Wave = { id: 'wave-a', at: 1, count: 2, kind: 'fighter' };
  const gate = { id: 'gate-a', at: 2, left: 100, right: 400, mode: 'constant' as const };
  const campaign = { ...level, waves: [wave], gates: [gate] };
  const defeats = new RunDefeats(campaign);
  const initial = defeats.stats();
  assert.deepEqual(initial, { defeated: 0, total: 4 });
  defeats.record(waveRewardId(wave, 0));
  assert.deepEqual(defeats.stats(), { defeated: 1, total: 4 });
  assert.throws(() => defeats.record(waveRewardId(wave, 0)), /Duplicate defeated target/);
  assert.throws(() => defeats.record('enemy:wave-a:2'), /Unknown scheduled target/);
  defeats.record(gateRewardId(gate));
  defeats.record('boss');
  assert.deepEqual(defeats.stats(), { defeated: 3, total: 4 });
  assert.deepEqual(initial, { defeated: 0, total: 4 });
  assert.deepEqual(new RunDefeats(campaign).stats(), { defeated: 0, total: 4 });
});

test('displayed defeat percentage reaches 100 only after every target is defeated', () => {
  const level = levels[0];
  assert.ok(level);
  const waves: Wave[] = Array.from({ length: 10 }, (_, index) =>
    ({ id: `wave-${index}`, at: index + 1, count: 10, kind: 'scout' }));
  const defeats = new RunDefeats({ ...level, waves, gates: [] });
  for (const wave of waves) {
    for (let slot = 0; slot < wave.count; slot++) defeats.record(waveRewardId(wave, slot));
  }
  assert.deepEqual(defeats.stats(), { defeated: 100, total: 101 });
  assert.equal(formatDefeats('en-US', defeats.stats()), 'DEFEATED 100/101 · 99%');
  defeats.record('boss');
  assert.equal(formatDefeats('hu-HU', defeats.stats()), 'LEGYŐZVE 101/101 · 100%');
  assert.equal(formatDefeats('de-DE', defeats.stats()), 'BESIEGT 101/101 · 100%');
});

test('one special can hit the reserved boss and a gate pole independently', () => {
  const gateTexture = { body: Texture.WHITE, mask: Texture.WHITE };
  const gates = new EnergyGates({
    gate: { left: gateTexture, right: gateTexture, beam: Texture.WHITE },
  }, [{ at: 0, left: 100, right: 400, mode: 'constant' }], 1, 0xffffff, () => {});
  try {
    gates.update(1, 0);
    const body = gates.children[0];
    assert.ok(body instanceof Container);
    const boss = damageTarget('boss', 100, body.y);
    boss.spawnId = 1;
    let bossHits = 0;
    const hitSystem = new SpecialHitSystem(secondaryWeaponFor('bomb'), {
      hitEnemy: () => { bossHits++; return false; },
      killEnemy: () => assert.fail('boss must not be killed'),
      hitGate: (effect, damage) => gates.hitSpecial(effect, damage),
      clearHostileProjectiles: () => {},
      shot: () => {},
      shouldStop: () => false,
    });
    const enemies: (EnemyDamageTarget | undefined)[] = new Array(MAX_ENEMY_POOL_SIZE + 1);
    enemies[MAX_ENEMY_POOL_SIZE] = boss;
    const effect: PlayerSpecial = {
      active: true, kind: 'bomb', orientation: 'side', age: 1, x: 100, y: body.y,
      previousDistance: 55, distance: 55, hits: new Array(MAX_ENEMY_POOL_SIZE + 3).fill(0),
    };
    hitSystem.resolve(effect, enemies);
    const leftPole = body.children[2];
    assert.ok(leftPole instanceof Sprite);
    assert.equal(bossHits, 1);
    assert.ok(leftPole.alpha < 1);
    const alpha = leftPole.alpha;
    hitSystem.resolve(effect, enemies);
    assert.equal(bossHits, 1);
    assert.equal(leftPole.alpha, alpha);
  } finally {
    gates.destroy({ children: true });
  }
});

test('either gate pole disables the gate once, while the other pole remains separately destructible', () => {
  for (const side of ['left', 'right'] as const) {
    const gate = { leftHealth: 150, rightHealth: 150, disabled: false };
    const other = side === 'left' ? 'right' : 'left';
    const key = side === 'left' ? 'leftHealth' : 'rightHealth';
    const otherKey = side === 'left' ? 'rightHealth' : 'leftHealth';
    assert.equal(damageGatePole(gate, side, 149), 'hit');
    assert.equal(gate.disabled, false);
    assert.equal(gate[key], 1);
    assert.equal(damageGatePole(gate, side, 100), 'disabled');
    assert.equal(gate[key], 0);
    assert.equal(gate.disabled, true);
    assert.equal(gate[otherKey], 150);
    assert.equal(damageGatePole(gate, side, 10), null);
    assert.equal(damageGatePole(gate, other, 150), 'destroyed');
    assert.equal(gate[otherKey], 0);
  }
});

test('completion unlocks the next level and replay preserves upgrades', () => {
  const upgraded = purchase(progress, 'weapon');
  const completed = completedProgress(upgraded, 1, easyRunFor(2));
  assert.equal(completed.campaignProgress.difficulties.easy.unlockedLevel, 2);
  assert.deepEqual(completed.campaignProgress.difficulties.easy.completedLevels, [1]);
  assert.equal(completed.weaponTiers.kinetic, 1);
  assert.equal(completed.credits, 250);
  assert.deepEqual(completedProgress(completed, 1, easyRunFor(2)), completed);
  assert.throws(() => completedProgress(progress, 2, easyRunFor(2)), /Zárolt/);
});

test('difficulty unlocks require every snapshotted level and remain unlocked after expansion', () => {
  const missing = withEasy(progress, { unlockedLevel: 4, completedLevels: [1, 3] });
  const finalFirst = completedProgress(missing, 4, easyRun);
  assert.deepEqual(finalFirst.campaignProgress.unlockedDifficulties, ['easy']);
  const full = completedProgress(finalFirst, 2, easyRun);
  assert.deepEqual(full.campaignProgress.unlockedDifficulties, ['easy', 'normal']);
  assert.deepEqual(full.campaignProgress.difficulties.normal.completedLevels, []);
  assert.equal(difficultyAvailability(full.campaignProgress, 'normal'), 'ready');
  assert.equal(difficultyAvailability(full.campaignProgress, 'hard'), 'locked');

  const expanded: RunCampaign = { ...easyRun, levelIds: [...easyRun.levelIds, 5] };
  const replay = completedProgress(full, 1, expanded);
  assert.deepEqual(replay.campaignProgress.unlockedDifficulties, ['easy', 'normal']);
  assert.throws(() => completedProgress(full, 5, expanded), /Zárolt/);
  assert.throws(() => completedProgress(progress, 1, { ...easyRun, difficulty: 'normal' }), /Zárolt/);

  let campaign = full;
  for (const difficulty of ['normal', 'hard', 'nightmare'] as const) {
    const run: RunCampaign = { ...easyRun, difficulty, levelIds: [1, 2] };
    campaign = completedProgress(campaign, 1, run);
    campaign = completedProgress(campaign, 2, run);
    if (difficulty === 'normal') {
      assert.equal(difficultyAvailability(campaign.campaignProgress, 'hard'), 'ready');
      assert.equal(difficultyAvailability(campaign.campaignProgress, 'nightmare'), 'locked');
    }
    if (difficulty === 'hard') assert.equal(difficultyAvailability(campaign.campaignProgress, 'nightmare'), 'ready');
  }
  assert.deepEqual(campaign.campaignProgress.unlockedDifficulties, ['easy', 'normal', 'hard', 'nightmare']);
});

test('hangar eligibility respects campaign unlocks and reward claims', () => {
  const campaign = newCampaignProgress();
  assert.equal(difficultyAvailability(campaign, 'easy'), 'ready');
  assert.equal(difficultyAvailability(campaign, 'normal'), 'locked');
  assert.equal(difficultyAvailability(campaign, 'nightmare'), 'locked');
  const unlocked = newCampaignProgress();
  unlocked.unlockedDifficulties = ['easy', 'normal'];
  assert.equal(difficultyAvailability(unlocked, 'normal'), 'ready');
  unlocked.unlockedDifficulties = ['easy', 'normal', 'hard', 'nightmare'];
  assert.equal(difficultyAvailability(unlocked, 'hard'), 'ready');
  assert.equal(difficultyAvailability(unlocked, 'nightmare'), 'ready');
  const easy = campaign.difficulties.easy;
  assert.equal(levelRewardEligibility(easy, 1), 'full');
  assert.equal(levelRewardEligibility({ ...easy, rewardClaims: { 1: {} } }, 1), 'full');
  assert.equal(levelRewardEligibility({ ...easy, rewardClaims: { 1: { 'gate:a': 1 } } }, 1), 'partial');
  assert.equal(levelRewardEligibility({ ...easy, completedLevels: [1], rewardClaims: { 1: { 'gate:a': 1 } } }, 1), 'none');
  assert.equal(levelRewardEligibility({ ...easy, rewardClaims: { 2: { boss: 1 } } }, 1), 'full');
});

test('isolated playtest uses fresh rewards and presets without changing campaign unlocks', () => {
  const level = levels[3]!;
  const advanced = createPlaytestSession(level, levels, 'nightmare', playtestPresets.advanced, 'laser', 'bomb', easyRun.contentHash);
  assert.equal(advanced.campaign.contentHash, easyRun.contentHash);
  assert.equal(advanced.campaign.difficulty, 'nightmare');
  assert.deepEqual(advanced.campaign.levelIds, levels.map(item => item.id));
  assert.equal(difficultyAvailability(advanced.progress.campaignProgress, 'nightmare'), 'ready');
  assert.equal(frontlineCalibrationUnlocked(advanced.progress), true);
  assert.equal(advanced.progress.primaryWeapon, 'laser');
  assert.equal(advanced.progress.secondaryWeapon, 'bomb');
  assert.equal(advanced.progress.weaponTiers.laser, 5);
  assert.equal(advanced.progress.weaponTiers.bomb, 3);
  assert.equal(advanced.progress.weaponTiers.plasma, 0);
  const rewards = new RunRewards(level.id, advanced.progress, advanced.campaign);
  assert.deepEqual(rewards.award('enemy:test:0', 15), { credits: 22, xp: 22 });
  assert.deepEqual(advanced.progress.campaignProgress.difficulties.nightmare.rewardClaims, {});

  const basic = createPlaytestSession(level, levels, 'nightmare', playtestPresets.basic, 'plasma', null, easyRun.contentHash);
  assert.equal(basic.progress.secondaryWeapon, null);
  assert.equal(basic.progress.weaponTiers.plasma, 0);
  assert.equal(basic.progress.armor, 0);
  assert.deepEqual(new RunRewards(level.id, basic.progress, basic.campaign).award('enemy:test:0', 15), { credits: 22, xp: 22 });
  assert.throws(() => createPlaytestSession({ ...level, id: 999 }, levels, 'easy', playtestPresets.basic, 'plasma', null, easyRun.contentHash), /not in the campaign/);
});

test('playtest accepts independent upgrade tiers without changing presets or other weapons', () => {
  const loadout = { primaryTier: 2, secondaryTier: 4, armor: 1, generator: 3 };
  const session = createPlaytestSession(levels[0]!, levels, 'normal', loadout, 'kinetic', 'energyWave', easyRun.contentHash);
  loadout.primaryTier = 0;
  assert.equal(session.progress.weaponTiers.kinetic, 2);
  assert.equal(session.progress.weaponTiers.energyWave, 4);
  assert.equal(session.progress.weaponTiers.laser, 0);
  assert.equal(session.progress.armor, 1);
  assert.equal(session.progress.generator, 3);
  assert.equal(playtestPresets.advanced.primaryTier, 5);
  assert.equal(difficultyAvailability(session.progress.campaignProgress, 'normal'), 'ready');
  const noSecondary = createPlaytestSession(levels[0]!, levels, 'normal',
    { ...playtestPresets.advanced, secondaryTier: 4 }, 'laser', null, easyRun.contentHash);
  assert.equal(noSecondary.progress.secondaryWeapon, null);
  assert.equal(noSecondary.progress.weaponTiers.energyWave, 0);
  assert.equal(noSecondary.progress.weaponTiers.bomb, 0);
  const maximum = createPlaytestSession(levels[0]!, levels, 'easy',
    { ...playtestPresets.basic, primaryTier: 8, secondaryTier: 8, armor: 9, generator: 9 }, 'laser', 'bomb', easyRun.contentHash);
  assert.equal(maximum.progress.weaponTiers.laser, 8);
  assert.equal(maximum.progress.weaponTiers.bomb, 8);
  assert.equal(maximum.progress.armor, 9);
  assert.equal(maximum.progress.generator, 9);

  for (const invalid of [
    { ...playtestPresets.basic, primaryTier: -1 }, { ...playtestPresets.basic, secondaryTier: 9 },
    { ...playtestPresets.basic, armor: 1.5 }, { ...playtestPresets.basic, armor: 10 },
    { ...playtestPresets.basic, generator: 10 },
  ]) {
    assert.throws(() => createPlaytestSession(levels[0]!, levels, 'normal', invalid, 'plasma', null, easyRun.contentHash),
      /Invalid playtest upgrade/);
  }
});

test('repeat rewards are reduced until victory and completed-level replays earn no rewards', () => {
  const first = new RunRewards(1, progress, easyRun);
  assert.deepEqual(first.award('enemy:0:0', 15), { credits: 15, xp: 15 });
  assert.deepEqual(first.award('gate:0', 35), { credits: 50, xp: 50 });
  assert.throws(() => first.award('enemy:0:0', 15), /Duplicate/);
  assert.deepEqual(first.earnings(), { credits: 50, xp: 50, claims: { 'enemy:0:0': 1, 'gate:0': 1 } });
  const retried = withEasy(progress, { rewardClaims: { 1: first.earnings().claims } });
  const second = new RunRewards(1, retried, easyRun);
  assert.deepEqual(second.award('enemy:0:0', 15), { credits: 5, xp: 5 });
  assert.deepEqual(second.award('gate:0', 35), { credits: 17, xp: 17 });
  second.award('enemy:0:1', 10);
  assert.equal(second.earnings().credits, 27);
  assert.equal(second.earnings().xp, 27);
  const third = new RunRewards(1, withEasy(retried, { rewardClaims: { 1: second.earnings().claims } }), easyRun);
  third.award('enemy:0:0', 15);
  third.award('gate:0', 35);
  assert.equal(third.earnings().credits, 17);
  assert.equal(third.earnings().xp, 17);
  const replay = new RunRewards(1, withEasy(completedProgress(progress, 1, easyRunFor(2)),
    { rewardClaims: { 1: { 'enemy:0:0': 1, 'gate:0': 2 } } }), easyRun);
  assert.deepEqual(replay.award('boss', 150), { credits: 0, xp: 0 });
  replay.award('enemy:0:0', 15);
  replay.award('gate:0', 35);
  assert.equal(replay.earnings().credits, 0);
  assert.equal(replay.earnings().xp, 0);
  const aborted = new RunRewards(1, progress, easyRun);
  aborted.award('enemy:0:0', 15);
  const afterAbort = new RunRewards(1, progress, easyRun);
  afterAbort.award('enemy:0:0', 15);
  assert.equal(afterAbort.earnings().credits, 15);
});

test('a run retains its reward percentages when the source configuration changes', () => {
  const snapshot = rewardRulesSnapshot();
  const saved = withEasy(progress, { rewardClaims: { 1: { 'enemy:test:0': 1 } } });
  const rewards = new RunRewards(1, saved, easyRun);
  const oldCredit = CORE_CONFIG.progression.repeatCreditPercent;
  const oldXp = CORE_CONFIG.progression.repeatXpPercent;
  try {
    CORE_CONFIG.progression.repeatCreditPercent = 0;
    CORE_CONFIG.progression.repeatXpPercent = 0;
    const scaled = Math.floor(snapshot.baseRewards.fighter * snapshot.difficultyPercent.easy / 100);
    assert.deepEqual(rewards.award('enemy:test:0', snapshot.baseRewards.fighter), {
      credits: Math.floor(scaled * snapshot.repeatCreditPercent / 100),
      xp: Math.floor(scaled * snapshot.repeatXpPercent / 100),
    });
    assert.deepEqual(rewards.evidence().rules, snapshot);
    assert.notEqual(rewardRulesSnapshot().repeatCreditPercent, snapshot.repeatCreditPercent);
  } finally {
    CORE_CONFIG.progression.repeatCreditPercent = oldCredit;
    CORE_CONFIG.progression.repeatXpPercent = oldXp;
  }
});

test('reward evidence retains defeated targets on completed-level replays without exposing mutable state', () => {
  const replay = new RunRewards(1, completedProgress(progress, 1, easyRunFor(2)), easyRun);
  replay.award('enemy:test:0', CORE_CONFIG.enemies.profiles.scout.reward);
  replay.award('gate:test', CORE_CONFIG.gates.reward);
  const evidence = replay.evidence();
  assert.equal(serializeRewardRules(evidence.rules), readFileSync(new URL('../../public/reward-rules.json', import.meta.url), 'utf8'));
  assert.deepEqual(evidence.defeatedTargets, ['enemy:test:0', 'gate:test']);
  assert.equal(replay.earnings().credits, 0);
  evidence.defeatedTargets.pop();
  evidence.rules.baseRewards.scout = 0;
  assert.deepEqual(replay.evidence().defeatedTargets, ['enemy:test:0', 'gate:test']);
  assert.equal(replay.evidence().rules.baseRewards.scout, CORE_CONFIG.enemies.profiles.scout.reward);
});

test('difficulty rewards scale before retry rounding and remain isolated per level and difficulty', () => {
  for (const [difficulty, enemyReward, gateReward] of [
    ['easy', 15, 35], ['normal', 17, 40], ['hard', 19, 45], ['nightmare', 22, 52],
  ] as const) {
    const campaign = progress.campaignProgress;
    const saved: Progress = {
      ...progress,
      campaignProgress: {
        ...campaign,
        unlockedDifficulties: ['easy', 'normal', 'hard', 'nightmare'],
        difficulties: {
          ...campaign.difficulties,
          [difficulty]: { ...campaign.difficulties[difficulty], rewardClaims: { 1: { enemy: 1 } } },
        },
      },
    };
    const run: RunCampaign = { ...easyRun, difficulty };
    const rewards = new RunRewards(1, saved, run);
    const repeated = Math.floor(enemyReward * 35 / 100);
    assert.deepEqual(rewards.award('enemy', 15), { credits: repeated, xp: repeated });
    assert.deepEqual(rewards.award('gate', 35), { credits: repeated + gateReward, xp: repeated + gateReward });

    const completed: Progress = {
      ...saved,
      campaignProgress: { ...saved.campaignProgress, difficulties: {
        ...saved.campaignProgress.difficulties,
        [difficulty]: { ...saved.campaignProgress.difficulties[difficulty], completedLevels: [1] },
      } },
    };
    assert.deepEqual(new RunRewards(1, completed, run).award('boss', 150), { credits: 0, xp: 0 });
  }

  const normalProgress: Progress = {
    ...progress,
    campaignProgress: { ...progress.campaignProgress, unlockedDifficulties: ['easy', 'normal'] },
  };
  const run: RunCampaign = { ...easyRun, difficulty: 'normal' };
  const first = new RunRewards(1, normalProgress, run);
  assert.deepEqual(first.award('boundary', 20), { credits: 23, xp: 23 });
  const retryProgress: Progress = { ...normalProgress, campaignProgress: {
    ...normalProgress.campaignProgress,
    difficulties: { ...normalProgress.campaignProgress.difficulties, normal: {
      ...normalProgress.campaignProgress.difficulties.normal,
      rewardClaims: { 1: first.earnings().claims },
    } },
  } };
  assert.deepEqual(new RunRewards(1, retryProgress, run).award('boundary', 20), { credits: 8, xp: 8 });
  assert.deepEqual(new RunRewards(1, retryProgress, easyRun).award('boundary', 20), { credits: 20, xp: 20 });
});

test('existing claims at either old tier repeatedly earn reduced rewards rounded down', () => {
  const saved = withEasy(progress, { rewardClaims: { 1: { 'enemy:wave:0': 1, 'gate:old': 2 } } });
  const rewards = new RunRewards(1, saved, easyRun);
  rewards.award('enemy:wave:0', 15);
  rewards.award('gate:old', 35);
  assert.deepEqual(rewards.earnings(), { credits: 17, xp: 17, claims: { 'enemy:wave:0': 1, 'gate:old': 2 } });
  const again = new RunRewards(1, withEasy(saved, { rewardClaims: { 1: rewards.earnings().claims } }), easyRun);
  again.award('enemy:wave:0', 15);
  again.award('gate:old', 35);
  assert.equal(again.earnings().credits, 17);
  assert.equal(again.earnings().xp, 17);
  const rounding = new RunRewards(1, withEasy(progress, { rewardClaims: { 1: { boss: 1 } } }), easyRun);
  assert.deepEqual(rounding.award('boss', 180), { credits: 63, xp: 63 });
});

test('level 4 unlock grants combat calibration without changing credits or upgrade caps', () => {
  const thirdLevelProgress = withEasy(progress, { unlockedLevel: 3 });
  const unlocked = completedProgress(thirdLevelProgress, 3, easyRunFor(4));
  assert.equal(unlocked.campaignProgress.difficulties.easy.unlockedLevel, 4);
  assert.equal(unlocked.credits, thirdLevelProgress.credits);
  assert.deepEqual(completedProgress(unlocked, 3, easyRunFor(4)), unlocked);
  assert.deepEqual(completedProgress(thirdLevelProgress, 3, easyRunFor(3)).campaignProgress.difficulties.easy.completedLevels, [3]);
  assert.equal(frontlineCalibrationUnlocked(thirdLevelProgress), false);
  assert.equal(playerDamageMultiplier(thirdLevelProgress), 1);
  assert.equal(frontlineCalibrationUnlocked(unlocked), true);
  assert.equal(playerDamageMultiplier(unlocked), 1.25);
  assert.deepEqual(loadoutDps(unlocked), { primary: 75, secondary: 0, total: 75 });
  assert.equal(primaryWeaponForProgress({ ...unlocked, weaponTiers: { ...unlocked.weaponTiers, kinetic: 2 } }).damage, 12.5);

  const bombLoadout = {
    ...unlocked, secondaryWeapon: 'bomb' as const,
    ownedWeapons: [...unlocked.ownedWeapons, 'bomb' as const],
    weaponTiers: { ...unlocked.weaponTiers, bomb: 2 },
  };
  assert.equal(secondaryWeaponForProgress(bombLoadout)?.damage, 150);
  assert.deepEqual(playerDefenseFor({ ...unlocked, armor: 4, generator: 4 }),
    { health: 264, maxHealth: 264, shield: 192, maxShield: 192 });
});

test('purchases cannot overspend or exceed the upgrade cap', () => {
  assert.throws(() => purchase({ ...progress, credits: 149 }, 'weapon'), /kredit/);
  assert.throws(() => purchase({ ...progress, credits: 10000, weaponTiers: { ...progress.weaponTiers, kinetic: 5 } }, 'weapon'), /nehézséget/);
  assert.equal(progress.weaponTiers.kinetic, 0);
  assert.throws(() => purchase(progress, 'secondaryWeapon'), /fegyvert/);
});

test('campaign unlocks grant primary weapons without spending credits or changing the equipped loadout', () => {
  const first: Progress = { ...progress, credits: 2000 };
  assert.equal(weaponAvailable(first, 'kinetic'), true);
  assert.equal(weaponAvailable(first, 'plasma'), false);
  assert.equal(weaponAvailable(first, 'laser'), false);
  assert.equal(weaponAvailable(first, 'bomb'), true);
  assert.throws(() => purchaseWeapon(first, 'plasma'), /szükséges pályát/);
  assert.throws(() => purchaseWeapon(first, 'laser'), /szükséges pályát/);
  assert.equal(first.credits, 2000);
  assert.deepEqual(first.ownedWeapons, ['kinetic']);
  assert.equal(purchase(first, 'weapon').weaponTiers.kinetic, 1);
  assert.equal(purchaseWeapon(first, 'energyWave').secondaryWeapon, 'energyWave');
  assert.equal(purchaseWeapon(first, 'bomb').secondaryWeapon, 'bomb');

  const second = completedProgress(first, 1, easyRunFor(4));
  assert.equal(weaponAvailable(second, 'plasma'), true);
  assert.equal(weaponAvailable(second, 'laser'), false);
  assert.deepEqual(second.ownedWeapons, ['kinetic', 'plasma']);
  assert.equal(second.credits, 2000);
  assert.equal(second.primaryWeapon, 'kinetic');
  assert.throws(() => purchaseWeapon(second, 'plasma'), /már a tiéd/);
  const plasma = equipWeapon(second, 'plasma');
  assert.equal(plasma.primaryWeapon, 'plasma');
  assert.equal(plasma.credits, 2000);
  assert.throws(() => purchaseWeapon(second, 'laser'), /szükséges pályát/);
  const third = completedProgress(plasma, 2, easyRunFor(4));
  assert.equal(weaponAvailable(third, 'laser'), true);
  assert.deepEqual(third.ownedWeapons, ['kinetic', 'plasma', 'laser']);
  const laser = equipWeapon(third, 'laser');
  assert.equal(laser.primaryWeapon, 'laser');
  assert.equal(laser.credits, 2000);
  assert.equal(completedProgress(laser, 1, easyRunFor(4)).primaryWeapon, 'laser');

  const legacy: Progress = {
    ...first, primaryWeapon: 'laser', ownedWeapons: ['plasma', 'kinetic', 'laser'],
    weaponTiers: { ...first.weaponTiers, laser: 2 },
  };
  const reequip = equipWeapon(equipWeapon(legacy, 'plasma'), 'laser');
  assert.equal(weaponAvailable(legacy, 'laser'), true);
  assert.equal(reequip.primaryWeapon, 'laser');
  assert.equal(purchase(reequip, 'weapon').weaponTiers.laser, 3);
  assert.equal(legacy.weaponTiers.laser, 2);
  assert.deepEqual(grantCampaignWeapons(withEasy({ ...first, credits: 0 }, { unlockedLevel: 3 })).ownedWeapons, ['kinetic', 'plasma', 'laser']);
  assert.equal(grantCampaignWeapons(laser), laser);
});

test('legacy plasma saves retain equipment while receiving the kinetic starter on reload', async () => {
  const legacy: Progress = {
    ...progress, primaryWeapon: 'plasma', ownedWeapons: ['plasma'],
    weaponTiers: { ...progress.weaponTiers, plasma: 3 }, credits: 500,
  };
  const { progressSchema } = await import('@/account');
  assert.equal(progressSchema.safeParse(progress).success, true);
  assert.equal(progressSchema.safeParse(legacy).success, true);
  assert.equal(progressSchema.safeParse({ ...legacy, ownedWeapons: ['laser'], primaryWeapon: 'laser' }).success, false);
  const data = new Map<string, string>([['zyrion.progress.v1', JSON.stringify(legacy)]]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  } });
  try {
    const module: typeof import('../store.ts') = await import(new URL('../store.ts?legacy-plasma-starter', import.meta.url).href);
    const restored = module.useGameStore.getState().progress;
    assert.equal(restored.primaryWeapon, 'plasma');
    assert.deepEqual(restored.ownedWeapons, ['plasma', 'kinetic']);
    assert.equal(restored.weaponTiers.plasma, 3);
    module.useGameStore.getState().buy('armor');
    const reload: typeof import('../store.ts') = await import(new URL('../store.ts?legacy-plasma-starter-reload', import.meta.url).href);
    assert.equal(reload.useGameStore.getState().saveBlocked, false);
    assert.equal(reload.useGameStore.getState().progress.weaponTiers.plasma, 3);
    assert.equal(reload.useGameStore.getState().progress.armor, 1);
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('level resistance and firing patterns encourage campaign weapons while preserving replays', () => {
  for (const [level, plasma, kinetic] of [[1, 1, 1], [2, 1, 0.3], [3, 0.2, 0.15], [4, 0.2, 0.15]] as const) {
    assert.equal(primaryDamageMultiplier('plasma', level), plasma);
    assert.equal(primaryDamageMultiplier('kinetic', level), kinetic);
    assert.equal(primaryDamageMultiplier('laser', level), 1);
  }
  const bossArmor = levels[1]!.bossHealth * 1.25;
  const maxPlasma = withEasy({ ...progress, primaryWeapon: 'plasma', weaponTiers: { ...progress.weaponTiers, plasma: 5 } }, { unlockedLevel: 2 });
  const baseKinetic = withEasy({ ...progress, primaryWeapon: 'kinetic', ownedWeapons: ['plasma', 'kinetic'] }, { unlockedLevel: 2 });
  const plasmaTime = bossArmor * enemyScalingFor(maxPlasma, 0, 90, 'boss').healthMultiplier
    / (loadoutDps(maxPlasma).primary * primaryDamageMultiplier('plasma', 2));
  const kineticTime = bossArmor * enemyScalingFor(baseKinetic, 0, 90, 'boss').healthMultiplier
    / (loadoutDps(baseKinetic).primary * primaryDamageMultiplier('kinetic', 2));
  assert.ok(plasmaTime < kineticTime);
  const maxKinetic = withEasy({ ...baseKinetic, weaponTiers: { ...baseKinetic.weaponTiers, kinetic: 5 } }, { unlockedLevel: 3 });
  const baseLaser = withEasy({ ...progress, primaryWeapon: 'laser', ownedWeapons: ['plasma', 'kinetic', 'laser'] }, { unlockedLevel: 3 });
  const kineticBossTime = enemyScalingFor(maxKinetic, 0, 120, 'boss').healthMultiplier
    / (loadoutDps(maxKinetic).primary * primaryDamageMultiplier('kinetic', 3));
  const laserBossTime = enemyScalingFor(baseLaser, 0, 120, 'boss').healthMultiplier
    / loadoutDps(baseLaser).primary;
  assert.ok(laserBossTime < kineticBossTime);
  assert.equal(primaryShotAngle('plasma', -1), 0);
  assert.equal(primaryShotAngle('kinetic', -1), 0);
  assert.ok(primaryShotAngle('kinetic', -1, 2) < 0);
  assert.equal(primaryShotAngle('kinetic', 0, 2), 0);
  assert.equal(primaryShotAngle('kinetic', 1, 2), -primaryShotAngle('kinetic', -1, 2));
  assert.ok(primaryShotAngle('kinetic', 1, 0, 1) > 0);
  assert.equal(primaryShotAngle('laser', -1), 0);
  assert.ok(primaryShotWidth('laser', 5) > primaryShotWidth('laser', 0));
  assert.equal(primaryShotWidth('kinetic', 5), 1);
  assert.deepEqual(
    [weaponFor(0, 'kinetic').damage, weaponFor(0, 'plasma').damage, weaponFor(0, 'laser').damage],
    [6, 8, 10],
  );
  assert.deepEqual(
    [weaponFor(0, 'kinetic').speed, weaponFor(0, 'plasma').speed, weaponFor(0, 'laser').speed],
    [20, 16, 26],
  );
  assert.equal(weaponFor(0, 'plasma').splashRadius, 50);
  assert.equal(weaponFor(0, 'plasma').shieldMultiplier, 1.25);
  assert.equal(weaponFor(0, 'laser').piercing, true);
  assert.equal(kineticOverdriveCooldown(12, 0), 12);
  assert.equal(kineticOverdriveCooldown(12, 90), 6);
  assert.equal(kineticOverdriveCooldown(7, 90), 6);
});

test('upgrades follow the selected weapon and never raise another weapon or a new purchase', () => {
  let loadout: Progress = { ...progress, credits: 10000, ownedWeapons: ['plasma', 'kinetic', 'laser', 'energyWave', 'bomb'] };
  loadout = purchase(loadout, 'weapon');
  loadout = purchase(equipWeapon(loadout, 'kinetic'), 'weapon');
  loadout = purchase(equipWeapon(loadout, 'plasma'), 'weapon');
  loadout = purchase(equipWeapon(loadout, 'energyWave'), 'secondaryWeapon');
  loadout = purchase(equipWeapon(loadout, 'bomb'), 'secondaryWeapon');
  assert.deepEqual(loadout.weaponTiers, { plasma: 1, kinetic: 2, laser: 0, energyWave: 1, bomb: 1 });
  assert.equal(loadout.credits, 9100);
  assert.deepEqual(progress.weaponTiers, defaultWeapons.weaponTiers);
  const newlyPurchased = purchaseWeapon(withEasy({ ...progress, credits: 1000, weaponTiers: { ...progress.weaponTiers, plasma: 4 } }, { unlockedLevel: 3 }), 'laser');
  assert.equal(newlyPurchased.weaponTiers.laser, 0);
  assert.equal(newlyPurchased.weaponTiers.plasma, 4);
  assert.throws(() => purchase({ ...loadout, weaponTiers: { ...loadout.weaponTiers, bomb: 5 } }, 'secondaryWeapon'), /nehézséget/);
  assert.throws(() => purchase({ ...loadout, credits: 299 }, 'secondaryWeapon'), /kredit/);
});

test('MK.6 upgrades cost 750 credits per selected weapon', () => {
  for (const kind of ['plasma', 'kinetic', 'laser', 'energyWave', 'bomb'] as const) {
    const loadout: Progress = { ...progress, credits: 750, ownedWeapons: kind === 'plasma' ? ['plasma'] : ['plasma', kind],
      weaponTiers: { ...progress.weaponTiers, [kind]: 4 } };
    const upgrade = kind === 'energyWave' || kind === 'bomb' ? 'secondaryWeapon' : 'weapon';
    const upgraded = purchase(equipWeapon(loadout, kind), upgrade);
    assert.equal(upgraded.weaponTiers[kind], 5);
    assert.equal(upgraded.credits, 0);
    assert.equal(loadout.weaponTiers[kind], 4);
    assert.throws(() => purchase({ ...upgraded, credits: 10000 }, upgrade), /nehézséget/);
    assert.throws(() => purchase(equipWeapon({ ...loadout, credits: 749 }, kind), upgrade), /kredit/);
  }
});

test('armor and generator upgrade from MK.5 through MK.10 without unlocking higher difficulties', () => {
  let state: Progress = { ...progress, credits: 20000, armor: 4, generator: 4 };
  for (const [tier, price] of [[5, 750], [6, 900], [7, 1050], [8, 1200], [9, 1350]] as const) {
    for (const upgrade of ['armor', 'generator'] as const) {
      assert.throws(() => purchase({ ...state, credits: price - 1 }, upgrade), /kredit/);
      const before = state;
      state = purchase(state, upgrade);
      assert.equal(state[upgrade], tier);
      assert.equal(before[upgrade], tier - 1);
      assert.equal(state.credits, before.credits - price);
      assert.equal(state[upgrade === 'armor' ? 'generator' : 'armor'], before[upgrade === 'armor' ? 'generator' : 'armor']);
      assert.deepEqual(state.weaponTiers, progress.weaponTiers);
    }
  }
  assert.deepEqual(playerDefenseFor(state), { health: 370, maxHealth: 370, shield: 285, maxShield: 285 });
  assert.throws(() => purchase(state, 'armor'), /maximális/);
  assert.throws(() => purchase(state, 'generator'), /maximális/);
});

test('campaign difficulty unlocks MK.7 to MK.9 for each selected weapon and preserves earlier replays', () => {
  let state: Progress = {
    ...progress, credits: 20000, primaryWeapon: 'laser', secondaryWeapon: 'energyWave',
    ownedWeapons: ['plasma', 'laser', 'energyWave'],
    weaponTiers: { ...progress.weaponTiers, laser: 5, energyWave: 5 },
  };
  assert.equal(unlockedWeaponUpgrade(state), 5);
  for (const [difficulty, tier, price] of [
    ['easy', 6, 900], ['normal', 7, 1050], ['hard', 8, 1200],
  ] as const) {
    assert.throws(() => purchase(state, 'weapon'), /nehézséget/);
    assert.throws(() => purchase(state, 'secondaryWeapon'), /nehézséget/);
    state = completedProgress(state, 1, { ...easyRunFor(1), difficulty });
    assert.equal(unlockedWeaponUpgrade(state), tier);
    const credits = state.credits;
    state = purchase(purchase(state, 'weapon'), 'secondaryWeapon');
    assert.equal(state.weaponTiers.laser, tier);
    assert.equal(state.weaponTiers.energyWave, tier);
    assert.equal(state.credits, credits - price * 2);
    assert.equal(state.weaponTiers.plasma, 0);
    assert.equal(completedProgress(state, 1, easyRunFor(1)).weaponTiers.laser, tier);
  }
  assert.throws(() => purchase(state, 'weapon'), /maximális/);
  assert.throws(() => purchase(state, 'secondaryWeapon'), /maximális/);
});

test('approved difficulty tiers progressively lengthen the theoretical calibrated level 3 boss fight', () => {
  const calibrated = withEasy(progress, { unlockedLevel: 4 });
  let previousTime = 0;
  for (const [difficulty, tier, expectedSeconds] of [
    ['easy', 5, 20.56], ['normal', 6, 37.39], ['hard', 7, 54.83], ['nightmare', 8, 69.60],
  ] as const) {
    const loadout: Progress = {
      ...calibrated, primaryWeapon: 'laser', ownedWeapons: ['plasma', 'laser'],
      weaponTiers: { ...calibrated.weaponTiers, laser: tier },
    };
    const scaling = enemyScalingFor(loadout, 0, levels[2]!.duration, 'boss', 3);
    const armor = Math.ceil(levels[2]!.bossHealth * scaling.healthMultiplier
      * CORE_CONFIG.difficulties[difficulty].healthPercent / 100);
    const shield = Math.ceil(armor * CORE_CONFIG.boss.shieldFraction);
    const seconds = (armor + shield) / loadoutDps(loadout).primary;
    assert.ok(Math.abs(seconds - expectedSeconds) < 0.01);
    assert.ok(seconds > previousTime);
    previousTime = seconds;
  }
});

test('weapon strength progresses by type and independent tier without altering secondary range or cadence', () => {
  for (let tier = 0; tier <= 8; tier++) {
    assert.equal(weaponFor(tier, 'plasma').damage, 8 + tier * 2);
    assert.equal(weaponFor(tier, 'kinetic').damage, 6 + tier * 2);
    assert.equal(weaponFor(tier, 'laser').damage, 10 + tier * 2);
    assert.equal(weaponFor(tier, 'laser').cooldown, Math.max(7, 12 - tier));
    assert.ok(playerWeaponPower('kinetic', tier) < playerWeaponPower('plasma', tier));
    assert.ok(playerWeaponPower('plasma', tier) < playerWeaponPower('laser', tier));
    assert.equal(secondaryWeaponFor('energyWave', tier).damage, 30 * (1 + tier * 0.25));
    assert.equal(secondaryWeaponFor('bomb', tier).damage, 80 * (1 + tier * 0.25));
    for (const kind of ['energyWave', 'bomb'] as const) {
      const base = secondaryWeaponFor(kind);
      const upgraded = secondaryWeaponFor(kind, tier);
      assert.deepEqual({ ...upgraded, damage: base.damage }, base);
    }
  }
  assert.equal(playerWeaponPowerFraction('laser', 8), 1);
  assert.equal(playerWeaponPowerFraction('bomb', 8), 1);
  assert.ok(playerWeaponPowerFraction('plasma', 4) > playerWeaponPowerFraction('laser', 0));
  assert.ok(playerWeaponPowerFraction('energyWave', 4) < playerWeaponPowerFraction('bomb', 0));
});

test('weapon upgrades select their firing sound at the triple-barrel transition', () => {
  for (const tier of [0, 1]) {
    assert.equal(weaponFor(tier).barrels, 2);
    assert.equal(weaponFor(tier).sound, 'plasma');
  }
  for (const tier of [2, 3, 4, 5]) {
    assert.equal(weaponFor(tier).barrels, 3);
    assert.equal(weaponFor(tier).sound, 'triplePlasma');
  }
});

test('loadout firepower adds sustained damage per second only for the selected weapons', () => {
  assert.deepEqual(loadoutDps(progress), { primary: 60, secondary: 0, total: 60 });
  const equipped: Progress = { ...progress, primaryWeapon: 'kinetic', secondaryWeapon: 'bomb',
    ownedWeapons: ['plasma', 'kinetic', 'laser', 'energyWave', 'bomb'],
    weaponTiers: { plasma: 4, kinetic: 3, laser: 4, energyWave: 4, bomb: 2 } };
  assert.deepEqual(loadoutDps(equipped), { primary: 240, secondary: 15, total: 255 });
  assert.deepEqual(loadoutDps(equipWeapon(equipped, null)), { primary: 240, secondary: 0, total: 240 });
  const changed = equipWeapon(equipWeapon(equipped, 'laser'), 'energyWave');
  assert.deepEqual(loadoutDps(changed), { primary: 405, secondary: 20, total: 425 });
  assert.deepEqual(loadoutDps(equipped), { primary: 240, secondary: 15, total: 255 });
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

test('the four fleets keep one small-enemy weapon and two distinct boss weapons', () => {
  const bosses = new Set<string>();
  for (const level of levels) {
    for (const kind of ['scout', 'fighter', 'turret'] as const) {
      assert.equal(enemyLoadoutFor(kind, level.fleet).secondary, null);
    }
    const boss = enemyLoadoutFor('boss', level.fleet);
    assert.ok(boss.secondary);
    bosses.add(`${boss.primary}:${boss.secondary}`);
    assert.notEqual(hostileWeaponFor(boss.primary).projectile, hostileWeaponFor(boss.secondary).projectile);
    assert.notEqual(hostileWeaponFor(boss.primary).cooldown, hostileWeaponFor(boss.secondary).cooldown);
  }
  assert.equal(bosses.size, 4);
  assert.equal(hostileWeaponFor(enemyLoadoutFor('fighter', 'fortress').primary).shots, 3);
  assert.equal(hostileWeaponFor(enemyLoadoutFor('turret', 'fortress').primary).shots, 2);
  const green = hostileWeaponFor(enemyLoadoutFor('scout', 'reactor').primary);
  assert.equal(green.projectile, 'greenLaser');
  assert.ok(green.speed > hostileWeaponFor('laser').speed);
  const reactorTurret = hostileWeaponFor(enemyLoadoutFor('turret', 'reactor').primary);
  assert.equal(reactorTurret.shots, 3);
  for (const [fleet, oldSpeed] of [
    ['harbor', 3.8], ['fortress', 3.8], ['reactor', 2.8], ['antarctic', 3.8],
  ] as const) {
    const turret = hostileWeaponFor(enemyLoadoutFor('turret', fleet).primary);
    assert.equal(turret.projectile, 'turretBolt');
    assert.ok(turret.speed >= oldSpeed * 2);
  }
  assert.equal(hostileWeaponFor('bossAssault').projectile, 'flak');
  assert.equal(hostileWeaponFor('bossAssault').speed, 3.8);
});

test('all reactor waves use the active Magma Core fleet atlas', () => {
  const reactor = levels.find(level => level.fleet === 'reactor');
  assert.ok(reactor);
  assert.ok(reactor.waves.every(wave => !wave.variant));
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

test('enemy health scaling includes the equipped secondary weapon firepower', () => {
  const withoutSecondary = enemyScalingFor(progress, 0, 90, 'boss').healthMultiplier;
  const withMaxWave = {
    ...progress,
    secondaryWeapon: 'energyWave' as const,
    ownedWeapons: [...progress.ownedWeapons, 'energyWave' as const],
    weaponTiers: { ...progress.weaponTiers, energyWave: 5 },
  };
  const withSecondary = enemyScalingFor(withMaxWave, 0, 90, 'boss').healthMultiplier;
  assert.ok(withSecondary > withoutSecondary);
});

test('later-stage small ships have more armor and 15 percent more base damage per level', () => {
  for (const kind of ['scout', 'fighter'] as const) {
    const early = enemyScalingFor(progress, 0, 90, kind, 1);
    for (const level of [2, 3]) {
      const later = enemyScalingFor(progress, 0, 90, kind, level);
      assert.ok(enemyBaseHealth(kind, level) > enemyBaseHealth(kind, level - 1));
      assert.ok(Math.abs(later.damageMultiplier / early.damageMultiplier - (1 + (level - 1) * 0.15)) < 1e-10);
    }
    const baseWeapon = weaponFor(0, 'kinetic');
    const upgraded = { ...progress, weaponTiers: { ...progress.weaponTiers, kinetic: 4 } };
    const upgradedWeapon = weaponFor(4, 'kinetic');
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
    const loadout = { ...progress, weaponTiers: { ...progress.weaponTiers, kinetic: tier }, armor: tier, generator: tier };
    const scaling = enemyScalingFor(loadout, 90, 90, 'boss');
    const weapon = weaponFor(tier, 'kinetic');
    const dps = weapon.damage * weapon.barrels * 60 / weapon.cooldown;
    const defeatTime = 2200 * 1.25 * scaling.healthMultiplier / dps;
    assert.ok(defeatTime < previousTime);
    assert.ok(scaling.healthMultiplier <= 2.25 && scaling.damageMultiplier <= 1.5);
    previousTime = defeatTime;
  }
  assert.ok(previousTime >= 19 && previousTime < 46);
});

test('pool reuses released objects instead of allocating replacements', () => {
  const pool = new Pool(2, () => ({ active: false, health: 0 }), 'test');
  const first = pool.acquire();
  const second = pool.acquire();
  assert.ok(first);
  assert.ok(second);
  assert.notEqual(first, second);
  const originalWarn = console.warn;
  const warnings: unknown[][] = [];
  console.warn = (...args: unknown[]) => { warnings.push(args); };
  try {
    assert.equal(pool.acquire(), undefined);
    assert.equal(pool.exhausted, 1);
    assert.equal(warnings.length, 1);
    assert.deepEqual(warnings[0]?.[1], { pool: 'test', capacity: 2, count: 1 });
    first.active = false;
    assert.equal(pool.acquire(), first);
  } finally {
    console.warn = originalWarn;
  }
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
  const fortress = levels.find(level => level.id === 2);
  const reactor = levels.find(level => level.id === 3);
  assert.ok(harbor);
  assert.ok(fortress);
  assert.ok(reactor);
  assert.equal(levelName('en-US', harbor.name), 'Neon Forge');
  assert.equal(levelName('hu-HU', harbor.name), 'Neonkohó');
  assert.equal(levelName('en-US', fortress.name), 'Crystal Rift');
  assert.equal(levelName('hu-HU', fortress.name), 'Kristályhasadék');
  assert.equal(levelName('en-US', reactor.name), 'Magma Core');
  assert.equal(levelName('hu-HU', reactor.name), 'Magmamag');
  assert.equal(biomeName('en-US', reactor.biome), 'VOLCANIC REACTOR COMPLEX');
  assert.equal(format('en-US', 'sectors', { count: '03' }), '03 SECTORS');
  assert.equal(format('en-US', 'skinLabel', { color: text('en-US', 'violet') }), 'Violet paint');
  assert.equal(text('en-US', 'insufficientCredits'), 'Not enough credits.');
});

test('German localization covers the HUD, formatted text and errors with matching placeholders', () => {
  const harbor = levels.find(level => level.id === 1);
  const fortress = levels.find(level => level.id === 2);
  const reactor = levels.find(level => level.id === 3);
  assert.ok(harbor);
  assert.ok(fortress);
  assert.ok(reactor);
  assert.equal(levelName('de-DE', harbor.name), 'Neonwerk');
  assert.equal(levelName('de-DE', fortress.name), 'Kristallkluft');
  assert.equal(levelName('de-DE', reactor.name), 'Magmakern');
  assert.equal(text('de-DE', 'hull'), 'PANZERUNG');
  assert.equal(format('de-DE', 'skinLabel', { color: text('de-DE', 'violet') }), 'Lackierung: Violett');
  assert.equal(format('de-DE', 'result', { score: '1.234' }),
    'Punktzahl: 1.234. Verdiente Credits bleiben erhalten.');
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

test('default level is the highest unlocked unfinished level or highest unlocked replay', () => {
  const difficulty = newCampaignProgress().difficulties.easy;
  assert.equal(defaultLevelId(difficulty, [1, 2, 4]), 1);
  assert.equal(defaultLevelId({ ...difficulty, unlockedLevel: 4, completedLevels: [2, 4] }, [1, 2, 4]), 1);
  assert.equal(defaultLevelId({ ...difficulty, unlockedLevel: 9, completedLevels: [1, 2, 4] }, [1, 2, 4]), 4);
  assert.throws(() => defaultLevelId(difficulty, []));
});

test('audio settings survive reload and invalid saved settings are not overwritten', async () => {
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  } });
  try {
    const first: typeof import('../store.ts') = await import(new URL('../store.ts?audio-first', import.meta.url).href);
    first.useGameStore.getState().setAudioSettings({ enabled: false, musicVolume: 0, effectsVolume: 0.6 });
    const reload: typeof import('../store.ts') = await import(new URL('../store.ts?audio-reload', import.meta.url).href);
    assert.deepEqual(reload.useGameStore.getState().audioSettings, { enabled: false, musicVolume: 0, effectsVolume: 0.6 });
    const invalid = '{"enabled":true,"musicVolume":2,"effectsVolume":0.5}';
    data.set('zyrion.audio.v1', invalid);
    const broken: typeof import('../store.ts') = await import(new URL('../store.ts?audio-invalid', import.meta.url).href);
    assert.equal(broken.useGameStore.getState().error, 'settingsError');
    broken.useGameStore.getState().setAudioSettings({ enabled: true, musicVolume: 0.5, effectsVolume: 0.5 });
    assert.equal(data.get('zyrion.audio.v1'), invalid);
    data.delete('zyrion.audio.v1');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: () => { throw new Error('Storage unavailable'); },
    } });
    const unavailable: typeof import('../store.ts') = await import(new URL('../store.ts?audio-write-error', import.meta.url).href);
    unavailable.useGameStore.getState().setAudioSettings({ enabled: false, musicVolume: 0.2, effectsVolume: 0.3 });
    assert.equal(unavailable.useGameStore.getState().error, 'settingsError');
    assert.equal(data.has('zyrion.audio.v1'), false);
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('one save session holds the lock until the owning tab releases it', async () => {
  let held = false;
  const locks: LockManager = {
    query: async () => ({}),
    request: async <T>(name: string, options: LockOptions | LockGrantedCallback<T>, callback?: LockGrantedCallback<T>): Promise<T> => {
      const grant = typeof options === 'function' ? options : callback;
      if (!grant) throw new Error('Missing lock callback.');
      if (held) return grant(null);
      held = true;
      try { return await grant({ name, mode: 'exclusive' }); }
      finally { held = false; }
    },
  };
  const first = new AbortController();
  const second = new AbortController();
  assert.equal(await acquireSaveSession(locks, first.signal), true);
  assert.equal(await acquireSaveSession(locks, second.signal), false);
  first.abort();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(await acquireSaveSession(locks, second.signal), true);
  second.abort();
  await assert.rejects(acquireSaveSession(locks, second.signal), /already ended/);
});

test('local history preserves first victories, losses and difficulty-specific results across reloads', async () => {
  const campaign = newCampaignProgress();
  campaign.unlockedDifficulties.push('normal');
  const savedProgress = { ...progress, credits: 0, xp: 0, campaignProgress: campaign };
  const data = new Map<string, string>([['zyrion.progress.v1', JSON.stringify(savedProgress)]]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  } });
  try {
    const module: typeof import('../store.ts') = await import(new URL('../store.ts?history-first', import.meta.url).href);
    const store = module.useGameStore;
    const earnings = { credits: 10, xp: 10, claims: {} };
    store.getState().finish({ won: false, level: 1, score: 50, defeats: { defeated: 40, total: 100 } }, earnings, easyRun);
    store.getState().finish({ won: true, level: 1, score: 100, defeats: { defeated: 78, total: 100 } }, earnings, easyRun);
    const reload: typeof import('../store.ts') = await import(new URL('../store.ts?history-reload', import.meta.url).href);
    reload.useGameStore.getState().finish({ won: true, level: 1, score: 200, defeats: { defeated: 100, total: 100 } },
      { credits: 0, xp: 0, claims: {} }, easyRun);
    reload.useGameStore.getState().finish({ won: true, level: 1, score: 300, defeats: { defeated: 90, total: 100 } },
      earnings, { ...easyRun, difficulty: 'normal' });
    const finalReload: typeof import('../store.ts') = await import(new URL('../store.ts?history-final', import.meta.url).href);
    const history = finalReload.useGameStore.getState().history;
    assert.deepEqual(history.map(record => [record.difficulty, record.won, record.official, record.score, record.defeats.defeated]), [
      ['easy', false, false, 50, 40], ['easy', true, true, 100, 78],
      ['easy', true, false, 200, 100], ['normal', true, true, 300, 90],
    ]);
    assert.equal(new Set(history.map(record => record.id)).size, 4);
    assert.ok(history.every(record => record.contentHash === easyRun.contentHash));
    assert.equal(finalReload.useGameStore.getState().progress.credits, 30);
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('legacy wins remain unknown and malformed history cannot overwrite the save', async () => {
  const legacy = withEasy(progress, { unlockedLevel: 2, completedLevels: [1] });
  const data = new Map<string, string>([['zyrion.progress.v1', JSON.stringify(legacy)]]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  } });
  const originalError = console.error;
  console.error = () => {};
  try {
    const module: typeof import('../store.ts') = await import(new URL('../store.ts?history-legacy', import.meta.url).href);
    assert.deepEqual(module.useGameStore.getState().history, []);
    module.useGameStore.getState().finish({ won: true, level: 1, score: 100, defeats: { defeated: 1, total: 1 } },
      { credits: 0, xp: 0, claims: {} }, easyRun);
    assert.equal(module.useGameStore.getState().history[0]?.official, false);
    const saved = JSON.parse(data.get('zyrion.progress.v1')!);
    for (const [index, runHistory] of [
      { version: 2, entries: [] },
      { version: 1, entries: [{ ...saved.runHistory.entries[0], defeats: { defeated: 2, total: 1 } }] },
      { version: 1, entries: [saved.runHistory.entries[0], saved.runHistory.entries[0]] },
    ].entries()) {
      const raw = JSON.stringify({ ...saved, runHistory });
      data.set('zyrion.progress.v1', raw);
      const invalid: typeof import('../store.ts') = await import(new URL(`../store.ts?history-invalid-${index}`, import.meta.url).href);
      assert.equal(invalid.useGameStore.getState().saveBlocked, true);
      invalid.useGameStore.getState().buy('armor');
      assert.equal(data.get('zyrion.progress.v1'), raw);
    }
  } finally {
    console.error = originalError;
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('failed local history save is reported and succeeds with a later save', async () => {
  const data = new Map<string, string>();
  let blocked = true;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (blocked) throw new Error('Storage full');
      data.set(key, value);
    },
  } });
  const originalError = console.error;
  console.error = () => {};
  try {
    const module: typeof import('../store.ts') = await import(new URL('../store.ts?history-save-error', import.meta.url).href);
    module.useGameStore.getState().finish({ won: true, level: 1, score: 10, defeats: { defeated: 1, total: 1 } },
      { credits: 0, xp: 0, claims: {} }, easyRun);
    assert.equal(module.useGameStore.getState().historySaved, false);
    assert.equal(module.useGameStore.getState().error, 'saveWriteError');
    assert.equal(data.has('zyrion.progress.v1'), false);
    blocked = false;
    module.useGameStore.getState().retrySave();
    assert.equal(module.useGameStore.getState().historySaved, true);
    assert.equal(module.useGameStore.getState().error, null);
    const reload: typeof import('../store.ts') = await import(new URL('../store.ts?history-save-retry', import.meta.url).href);
    assert.equal(reload.useGameStore.getState().history[0]?.official, true);
  } finally {
    console.error = originalError;
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('rewards, claims and completion are isolated by difficulty and survive reload', async () => {
  const easy = withEasy(progress, { unlockedLevel: 4, completedLevels: [1, 2, 3, 4] });
  const data = new Map<string, string>([['zyrion.progress.v1', JSON.stringify(asLegacy(easy))]]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  } });
  try {
    const module: typeof import('../store.ts') = await import(new URL('../store.ts?difficulty-rewards', import.meta.url).href);
    const store = module.useGameStore;
    const normalRun: RunCampaign = { ...easyRun, difficulty: 'normal' };
    assert.deepEqual(store.getState().progress.campaignProgress.unlockedDifficulties, ['easy', 'normal']);
    const raw = data.get('zyrion.progress.v1');
    const originalError = console.error;
    console.error = () => {};
    try {
      store.getState().finish(
        { won: true, level: 1, score: 0, defeats: { defeated: 1, total: 10 } },
        { credits: 15, xp: 15, claims: {} }, { ...easyRun, difficulty: 'hard' },
      );
    } finally { console.error = originalError; }
    assert.equal(store.getState().error, 'invalidLevel');
    assert.equal(store.getState().result, null);
    assert.equal(data.get('zyrion.progress.v1'), raw);
    const first = new RunRewards(1, store.getState().progress, normalRun);
    assert.deepEqual(first.award('enemy:w-a12b:0', 15), { credits: 17, xp: 17 });
    const defeats = { defeated: 1, total: 10 };
    store.getState().finish({ won: false, level: 1, score: 0, defeats }, first.earnings(), normalRun);
    assert.deepEqual(store.getState().progress.campaignProgress.difficulties.easy, easy.campaignProgress.difficulties.easy);

    const reloaded: typeof import('../store.ts') = await import(new URL('../store.ts?difficulty-rewards-reload', import.meta.url).href);
    const retry = new RunRewards(1, reloaded.useGameStore.getState().progress, normalRun);
    assert.deepEqual(retry.award('enemy:w-a12b:0', 15), { credits: 5, xp: 5 });
    assert.deepEqual(retry.award('gate:g-a12b', 35), { credits: 45, xp: 45 });
    reloaded.useGameStore.getState().finish({ won: true, level: 1, score: 100, defeats }, retry.earnings(), normalRun);
    const finalReload: typeof import('../store.ts') = await import(new URL('../store.ts?difficulty-rewards-win', import.meta.url).href);
    const finalProgress = finalReload.useGameStore.getState().progress;
    assert.deepEqual(finalProgress.campaignProgress.difficulties.normal.completedLevels, [1]);
    assert.deepEqual(finalProgress.campaignProgress.difficulties.normal.rewardClaims, {});
    assert.deepEqual(finalProgress.campaignProgress.difficulties.easy, easy.campaignProgress.difficulties.easy);
    assert.deepEqual(new RunRewards(1, finalProgress, normalRun).award('boss', 150), { credits: 0, xp: 0 });
    assert.throws(() => new RunRewards(1, finalProgress, { ...easyRun, difficulty: 'hard' }), /Zárolt/);
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('MK.5 defense saves upgrade to MK.10 and reload without losing progress', async () => {
  const savedProgress: Progress = { ...progress, credits: 20000, armor: 4, generator: 4 };
  const data = new Map<string, string>([['zyrion.progress.v1', JSON.stringify(savedProgress)]]);
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  } });
  try {
    const module: typeof import('../store.ts') = await import(new URL('../store.ts?defense-mk10', import.meta.url).href);
    const { useGameStore } = module;
    assert.equal(useGameStore.getState().saveBlocked, false);
    for (let tier = 5; tier <= 9; tier++) {
      useGameStore.getState().buy('armor');
      useGameStore.getState().buy('generator');
      assert.equal(useGameStore.getState().progress.armor, tier);
      assert.equal(useGameStore.getState().progress.generator, tier);
    }
    const reload: typeof import('../store.ts') = await import(new URL('../store.ts?defense-mk10-reload', import.meta.url).href);
    assert.equal(reload.useGameStore.getState().saveBlocked, false);
    assert.deepEqual(reload.useGameStore.getState().progress, useGameStore.getState().progress);
    const { progressSchema } = await import('@/account');
    assert.equal(progressSchema.safeParse(reload.useGameStore.getState().progress).success, true);
    for (const upgrade of ['armor', 'generator'] as const) {
      assert.equal(progressSchema.safeParse({ ...savedProgress, [upgrade]: 10 }).success, false);
    }
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('legacy campaign progress migrates to Easy without losing claims or overwriting the save on load', async () => {
  const legacy = { ...asLegacy(progress), credits: 800, xp: 240, unlockedLevel: 3,
    completedLevels: [1, 2], rewardClaims: { 3: { 'enemy:w-a12b:0': 1, 'gate:g-a12b': 2 } } };
  const raw = JSON.stringify(legacy);
  const data = new Map<string, string>([['zyrion.progress.v1', raw]]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  } });
  try {
    const migrated: typeof import('../store.ts') = await import(new URL('../store.ts?campaign-migration', import.meta.url).href);
    const state = migrated.useGameStore.getState();
    assert.equal(state.saveBlocked, false);
    assert.equal(data.get('zyrion.progress.v1'), raw);
    assert.deepEqual(state.progress.campaignProgress, newCampaignProgress({
      unlockedLevel: 3, completedLevels: [1, 2], rewardClaims: legacy.rewardClaims,
    }));
    assert.equal(state.progress.credits, 800);
    assert.equal(state.progress.xp, 240);
    state.buy('armor');
    const saved = JSON.parse(data.get('zyrion.progress.v1')!);
    assert.equal('unlockedLevel' in saved, false);
    assert.equal('rewardClaims' in saved, false);
    assert.deepEqual(saved.campaignProgress, state.progress.campaignProgress);
    const reload: typeof import('../store.ts') = await import(new URL('../store.ts?campaign-migration-reload', import.meta.url).href);
    assert.deepEqual(reload.useGameStore.getState().progress, migrated.useGameStore.getState().progress);

    const campaign = saved.campaignProgress;
    campaign.unlockedDifficulties = ['easy', 'normal'];
    campaign.difficulties.normal = { unlockedLevel: 2, completedLevels: [1], rewardClaims: { 2: { boss: 1 } } };
    data.set('zyrion.progress.v1', JSON.stringify(saved));
    const later: typeof import('../store.ts') = await import(new URL('../store.ts?campaign-preserve-other', import.meta.url).href);
    later.useGameStore.getState().finish(
      { won: false, level: 3, score: 0, defeats: { defeated: 1, total: 10 } },
      { credits: 5, xp: 5, claims: { 'enemy:w-a12b:0': 1 } }, easyRun,
    );
    const updatedCampaign = JSON.parse(data.get('zyrion.progress.v1')!).campaignProgress;
    assert.deepEqual(updatedCampaign.unlockedDifficulties, campaign.unlockedDifficulties);
    assert.deepEqual(updatedCampaign.difficulties.normal, campaign.difficulties.normal);
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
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
    const empty = { credits: 0, xp: 0, claims: {} };
    const defeats = { defeated: 0, total: 1 };
    assert.equal(useGameStore.getState().language, 'de-DE');
    assert.equal(data.get('zyrion.language'), 'de-DE');
    useGameStore.getState().finish({ won: false, level: 1, score: 1000, defeats },
      { credits: 500, xp: 50, claims: { 'enemy:w-a12b:0': 1, 'gate:g-a12b': 2 } }, easyRun);
    assert.equal(useGameStore.getState().progress.campaignProgress.difficulties.easy.unlockedLevel, 1);
    assert.equal(useGameStore.getState().progress.xp, 50);
    assert.deepEqual(useGameStore.getState().progress.campaignProgress.difficulties.easy.rewardClaims, { 1: { 'enemy:w-a12b:0': 1, 'gate:g-a12b': 2 } });
    const lossReload: typeof import('../store.ts') = await import(new URL('../store.ts?loss-rewards', import.meta.url).href);
    const resumedRewards = new RunRewards(1, lossReload.useGameStore.getState().progress, easyRun);
    resumedRewards.award('enemy:w-a12b:0', 15);
    resumedRewards.award('gate:g-a12b', 35);
    assert.equal(resumedRewards.earnings().credits, 17);
    assert.equal(resumedRewards.earnings().xp, 17);
    lossReload.useGameStore.getState().finish({ won: false, level: 1, score: 1000, defeats }, resumedRewards.earnings(), easyRun);
    const repeatedReload: typeof import('../store.ts') = await import(new URL('../store.ts?repeated-rewards', import.meta.url).href);
    const repeatedRewards = new RunRewards(1, repeatedReload.useGameStore.getState().progress, easyRun);
    repeatedRewards.award('enemy:w-a12b:0', 15);
    repeatedRewards.award('gate:g-a12b', 35);
    assert.equal(repeatedRewards.earnings().credits, 17);
    assert.equal(repeatedRewards.earnings().xp, 17);
    useGameStore.getState().finish({ won: true, level: 1, score: 1000, defeats }, empty, easyRun);
    useGameStore.getState().buy('weapon');
    useGameStore.getState().selectSkin('violet');
    const saved = data.get('zyrion.progress.v1');
    assert.ok(saved);
    const { runHistory: savedHistory, ...savedProgress } = JSON.parse(saved);
    assert.equal(savedHistory.entries.length, 2);
    assert.deepEqual(savedProgress, {
      credits: 250, xp: 50, campaignProgress: newCampaignProgress({ rewardClaims: {}, unlockedLevel: 2, completedLevels: [1] }), armor: 0, generator: 0,
      skins: ['cyan', 'violet'], skin: 'violet',
      ...defaultWeapons,
      ownedWeapons: ['kinetic', 'plasma'],
      weaponTiers: { ...defaultWeapons.weaponTiers, kinetic: 1 },
    });
    assert.equal(useGameStore.getState().error, null);
    const oldModuleUrl = new URL('../store.ts?two-level-save', import.meta.url).href;
    const oldModule: typeof import('../store.ts') = await import(oldModuleUrl);
    const oldStore = oldModule.useGameStore;
    assert.deepEqual(oldStore.getState().progress, savedProgress);
    assert.equal(oldStore.getState().saveBlocked, false);
    data.set('zyrion.progress.v1', JSON.stringify({ ...asLegacy(savedProgress), xp: undefined, experience: 11500 }));
    const oldExperienceModule: typeof import('../store.ts') = await import(
      new URL('../store.ts?legacy-experience-save', import.meta.url).href);
    assert.deepEqual(oldExperienceModule.useGameStore.getState().progress, { ...savedProgress, xp: 0 });
    assert.equal(oldExperienceModule.useGameStore.getState().saveBlocked, false);
    oldExperienceModule.useGameStore.getState().finish({ won: true, level: 1, score: 0, defeats }, empty, easyRun);
    const { runHistory: oldHistory, ...oldSaved } = JSON.parse(data.get('zyrion.progress.v1')!);
    assert.equal(oldHistory.entries.length, 1);
    assert.deepEqual(oldSaved, { ...savedProgress, xp: 0 });
    oldStore.getState().finish({ won: true, level: 2, score: 2000, defeats }, empty, easyRun);
    const thirdLevelProgress = withEasy({ ...savedProgress, ownedWeapons: ['kinetic', 'plasma', 'laser'] }, { unlockedLevel: 3, completedLevels: [1, 2] });
    assert.deepEqual(oldStore.getState().progress, thirdLevelProgress);
    oldStore.getState().finish({ won: true, level: 3, score: 3000, defeats }, empty, easyRun);
    const fourthLevelProgress = withEasy(thirdLevelProgress, { unlockedLevel: Math.min(4, levels.length), completedLevels: [1, 2, 3] });
    oldStore.getState().finish({ won: true, level: 1, score: 1000, defeats }, empty, easyRun);
    assert.deepEqual(oldStore.getState().progress, fourthLevelProgress);
    const newModuleUrl = new URL('../store.ts?three-level-save', import.meta.url).href;
    const newModule: typeof import('../store.ts') = await import(newModuleUrl);
    assert.deepEqual(newModule.useGameStore.getState().progress, fourthLevelProgress);
    assert.equal(newModule.useGameStore.getState().saveBlocked, false);
    data.set('zyrion.progress.v1', JSON.stringify(withEasy(fourthLevelProgress, { unlockedLevel: 5 })));
    const shorterCampaignModule: typeof import('../store.ts') = await import(
      new URL('../store.ts?shorter-campaign-save', import.meta.url).href);
    assert.equal(shorterCampaignModule.useGameStore.getState().progress.campaignProgress.difficulties.easy.unlockedLevel, 5);
    assert.equal(shorterCampaignModule.useGameStore.getState().saveBlocked, false);
    const { campaignProgress: _, ...legacyCommon } = fourthLevelProgress;
    data.set('zyrion.progress.v1', JSON.stringify({ ...legacyCommon, unlockedLevel: 4 }));
    const oldCompletionModule: typeof import('../store.ts') = await import(
      new URL('../store.ts?legacy-completion', import.meta.url).href);
    assert.deepEqual(oldCompletionModule.useGameStore.getState().progress.campaignProgress.difficulties.easy.completedLevels, [1, 2, 3]);
    oldCompletionModule.useGameStore.getState().finish({ won: true, level: 4, score: 1000, defeats }, empty, easyRun);
    const completedLast: typeof import('../store.ts') = await import(
      new URL('../store.ts?last-level-completed', import.meta.url).href);
    assert.deepEqual(completedLast.useGameStore.getState().progress.campaignProgress.difficulties.easy.completedLevels, [1, 2, 3, 4]);
    data.set('zyrion.progress.v1', JSON.stringify(thirdLevelProgress));
    data.set('zyrion.progress.v1', JSON.stringify({
      ...asLegacy(thirdLevelProgress), primaryWeapon: undefined, secondaryWeapon: undefined, ownedWeapons: undefined,
      weaponTiers: undefined, weapon: 1,
    }));
    const legacyModule: typeof import('../store.ts') = await import(new URL('../store.ts?legacy-loadout', import.meta.url).href);
    const legacyProgress = { ...thirdLevelProgress };
    assert.deepEqual(legacyModule.useGameStore.getState().progress, legacyProgress);
    assert.equal(legacyModule.useGameStore.getState().saveBlocked, false);
    legacyModule.useGameStore.getState().finish({ won: false, level: 3, score: 0, defeats },
      { credits: 750, xp: 0, claims: {} }, easyRun);
    legacyModule.useGameStore.getState().buyWeapon('energyWave');
    legacyModule.useGameStore.getState().selectWeapon('plasma');
    const purchased = legacyModule.useGameStore.getState().progress;
    assert.equal(purchased.credits, 500);
    assert.equal(purchased.weaponTiers.kinetic, 1);
    assert.equal(purchased.weaponTiers.plasma, 0);
    assert.equal(purchased.secondaryWeapon, 'energyWave');
    const equippedModule: typeof import('../store.ts') = await import(new URL('../store.ts?equipped-loadout', import.meta.url).href);
    assert.deepEqual(equippedModule.useGameStore.getState().progress, purchased);
    data.set('zyrion.progress.v1', JSON.stringify({
      ...asLegacy(purchased), primaryWeapon: 'laser', ownedWeapons: ['plasma', 'kinetic', 'laser', 'energyWave'],
      weaponTiers: undefined, weapon: 3,
    }));
    const migrated: typeof import('../store.ts') = await import(new URL('../store.ts?individual-weapon-migration', import.meta.url).href);
    assert.deepEqual(migrated.useGameStore.getState().progress.weaponTiers,
      { plasma: 3, kinetic: 3, laser: 3, energyWave: 0, bomb: 0 });
    assert.equal(migrated.useGameStore.getState().progress.credits, purchased.credits);
    assert.equal(migrated.useGameStore.getState().progress.armor, purchased.armor);
    assert.equal(migrated.useGameStore.getState().progress.generator, purchased.generator);
    migrated.useGameStore.getState().buy('secondaryWeapon');
    const upgraded = migrated.useGameStore.getState().progress;
    assert.equal(upgraded.weaponTiers.energyWave, 1);
    assert.equal(upgraded.weaponTiers.laser, 3);
    assert.equal(upgraded.credits, purchased.credits - 150);
    const reloaded: typeof import('../store.ts') = await import(new URL('../store.ts?individual-weapon-reload', import.meta.url).href);
    assert.deepEqual(reloaded.useGameStore.getState().progress, upgraded);
    const maxLoadout = { ...upgraded, credits: 1500,
      weaponTiers: { ...upgraded.weaponTiers, laser: 4, energyWave: 4 } };
    reloaded.useGameStore.setState({ progress: maxLoadout });
    reloaded.useGameStore.getState().buy('weapon');
    reloaded.useGameStore.getState().buy('secondaryWeapon');
    const mk6 = reloaded.useGameStore.getState().progress;
    assert.equal(mk6.weaponTiers.laser, 5);
    assert.equal(mk6.weaponTiers.energyWave, 5);
    assert.equal(mk6.credits, 0);
    const mk6Reload: typeof import('../store.ts') = await import(new URL('../store.ts?mk6-reload', import.meta.url).href);
    assert.deepEqual(mk6Reload.useGameStore.getState().progress, mk6);
    assert.equal(mk6Reload.useGameStore.getState().saveBlocked, false);
    mk6Reload.useGameStore.setState({ progress: { ...mk6, credits: 6300, campaignProgress: {
      ...mk6.campaignProgress, unlockedDifficulties: ['easy', 'normal', 'hard', 'nightmare'],
    } } });
    for (let tier = 6; tier <= 8; tier++) {
      mk6Reload.useGameStore.getState().buy('weapon');
      mk6Reload.useGameStore.getState().buy('secondaryWeapon');
    }
    const mk9 = mk6Reload.useGameStore.getState().progress;
    assert.equal(mk9.weaponTiers.laser, 8);
    assert.equal(mk9.weaponTiers.energyWave, 8);
    assert.equal(mk9.credits, 0);
    const mk9Reload: typeof import('../store.ts') = await import(new URL('../store.ts?mk9-reload', import.meta.url).href);
    assert.deepEqual(mk9Reload.useGameStore.getState().progress, mk9);
    assert.equal(mk9Reload.useGameStore.getState().saveBlocked, false);
    const earlyLegacy = withEasy({ ...mk6, credits: 1000 }, { unlockedLevel: 1, completedLevels: [] });
    data.set('zyrion.progress.v1', JSON.stringify(earlyLegacy));
    const earlyLegacyModule: typeof import('../store.ts') = await import(
      new URL('../store.ts?early-owned-laser', import.meta.url).href);
    assert.deepEqual(earlyLegacyModule.useGameStore.getState().progress, earlyLegacy);
    assert.equal(earlyLegacyModule.useGameStore.getState().saveBlocked, false);
    earlyLegacyModule.useGameStore.getState().selectWeapon('plasma');
    earlyLegacyModule.useGameStore.getState().selectWeapon('laser');
    assert.equal(earlyLegacyModule.useGameStore.getState().progress.primaryWeapon, 'laser');
    const originalError = console.error;
    const errors: unknown[][] = [];
    console.error = (...args: unknown[]) => { errors.push(args); };
    try {
      const invalid = [
        { credits: -1 }, { xp: -1 }, { xp: 1.5 }, { xp: undefined }, { campaignProgress: null },
        { campaignProgress: { ...purchased.campaignProgress, version: 2 } },
        { campaignProgress: { ...purchased.campaignProgress, unlockedDifficulties: ['easy', 'hard'] } },
        { campaignProgress: { ...purchased.campaignProgress, difficulties: { easy: purchased.campaignProgress.difficulties.easy } } },
        { campaignProgress: { ...purchased.campaignProgress, difficulties: { ...purchased.campaignProgress.difficulties, extra: purchased.campaignProgress.difficulties.easy } } },
        { campaignProgress: { ...purchased.campaignProgress, difficulties: { ...purchased.campaignProgress.difficulties, normal: { ...purchased.campaignProgress.difficulties.normal, completedLevels: [1, 1] } } } },
        { campaignProgress: { ...purchased.campaignProgress, difficulties: { ...purchased.campaignProgress.difficulties, easy: null } } },
        { campaignProgress: { ...purchased.campaignProgress, difficulties: { ...purchased.campaignProgress.difficulties, easy: { ...purchased.campaignProgress.difficulties.easy, rewardClaims: { 1: { invalid: 1 } } } } } },
        { unlockedLevel: 0 }, { skins: [] },
        { primaryWeapon: undefined }, { primaryWeapon: 'bomb' }, { secondaryWeapon: 'bomb' },
        { ownedWeapons: ['plasma', 'unknown'] }, { ownedWeapons: ['plasma', 'plasma'] },
        { ownedWeapons: ['kinetic', 'energyWave'] },
        { weaponTiers: undefined, weapon: 6 }, { weaponTiers: undefined, weapon: -1 },
        { weaponTiers: null }, { weaponTiers: { ...purchased.weaponTiers, plasma: undefined } },
        { weaponTiers: { ...purchased.weaponTiers, plasma: 1.5 } },
        { weaponTiers: { ...purchased.weaponTiers, energyWave: -1 } },
        { weaponTiers: { ...purchased.weaponTiers, laser: 9 } },
        { weaponTiers: { ...purchased.weaponTiers, bomb: 1 } },
      ];
      for (let i = 0; i < invalid.length; i++) {
        const raw = JSON.stringify({ ...purchased, ...invalid[i] });
        data.set('zyrion.progress.v1', raw);
        const module: typeof import('../store.ts') = await import(new URL(`../store.ts?invalid-loadout-${i}`, import.meta.url).href);
        assert.equal(module.useGameStore.getState().saveBlocked, true);
        assert.equal(module.useGameStore.getState().error, 'saveLoadError');
        module.useGameStore.getState().finish({ won: false, level: 1, score: 0, defeats },
          { credits: 10, xp: 10, claims: {} }, easyRun);
        assert.equal(data.get('zyrion.progress.v1'), raw);
      }
      const invalidLegacy = [
        { rewardClaims: null }, { rewardClaims: { 1: { 'enemy:0:0': 3 } } },
        { unlockedLevel: 0 }, { completedLevels: [1, 1] }, { completedLevels: [1.5] },
      ];
      for (let i = 0; i < invalidLegacy.length; i++) {
        const raw = JSON.stringify({ ...asLegacy(purchased), ...invalidLegacy[i] });
        data.set('zyrion.progress.v1', raw);
        const module: typeof import('../store.ts') = await import(new URL(`../store.ts?invalid-legacy-progress-${i}`, import.meta.url).href);
        assert.equal(module.useGameStore.getState().saveBlocked, true);
        module.useGameStore.getState().finish({ won: false, level: 1, score: 0, defeats },
          { credits: 10, xp: 10, claims: {} }, easyRun);
        assert.equal(data.get('zyrion.progress.v1'), raw);
      }
      assert.equal(errors.length, invalid.length + invalidLegacy.length);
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
