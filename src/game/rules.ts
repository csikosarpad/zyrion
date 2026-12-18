import type { DefenseState, EnergyGateDefense, EnergyGateWave, GateSide, PickupKind, Progress, RunCampaign, SpectralPattern, Upgrade } from '@/types/game-state';
import { isPlayerWeapon, isPrimaryWeapon, type LoadoutDps, type PlayerSpecial, type EnemyLoadout, type HostileWeapon, type HostileWeaponKind, type PlayerWeaponKind, type PrimaryWeaponKind, type SecondaryWeapon, type SecondaryWeaponKind, type Weapon } from '@/types/weapon';
import type { EnemyFleet, EnemyKind, EnemyScaling } from '@/types/enemy';
import { GameRuleError } from '@/i18n';
import { CORE_CONFIG, type EnemyProfile } from '@/game/config/config';
import { assertPlayable, unlockCompletedDifficulties } from '@/game/progression/CampaignProgress';
import { waveDirections } from '@/game/waveDirections';

export type { EnemyProfile } from '@/game/config/config';

export const WIDTH = CORE_CONFIG.viewport.width;
export const HEIGHT = CORE_CONFIG.viewport.height;
export const MAX_UPGRADE = CORE_CONFIG.upgrades.defenseLimit;
export const MAX_WEAPON_UPGRADE = CORE_CONFIG.upgrades.weaponLimitByDifficulty.nightmare;
export const MAX_ENEMY_POOL_SIZE = CORE_CONFIG.pools.enemies;
export const ENEMY_TARGET_CAPACITY = MAX_ENEMY_POOL_SIZE + 1;
export const ENEMY_ESCAPE_Y = HEIGHT + 80;
export const TERRAIN_SCROLL_SPEED = CORE_CONFIG.terrain.scrollSpeed;
export const PLAYER_SPEED = CORE_CONFIG.player.keyboardSpeed;
export const PLAYER_POINTER_SPEED = CORE_CONFIG.player.pointerSpeed;
export const GATE_DAMAGE_PER_SECOND = CORE_CONFIG.gates.damagePerSecond;
export const GATE_POLE_HEALTH = CORE_CONFIG.gates.poleHealth;
export const GATE_POLE_RADIUS = CORE_CONFIG.gates.poleRadius;
export const GATE_REWARD = CORE_CONFIG.gates.reward;
export const EXPLOSION_FRAME_TIME = CORE_CONFIG.visuals.explosionFrameTime;
export const BOSS_CONTACT_DAMAGE_PER_SECOND = CORE_CONFIG.boss.contactDamagePerSecond;
export const BOSS_CHASE_SPEED = CORE_CONFIG.boss.chaseSpeed;
export const SPECTRAL_WARNING = CORE_CONFIG.boss.spectral.warning;
export const SPECTRAL_COOLDOWN = CORE_CONFIG.boss.spectral.cooldown;
export const SPECTRAL_SPEED = CORE_CONFIG.boss.spectral.speed;
export const SPECTRAL_DAMAGE = CORE_CONFIG.boss.spectral.damage;
export const SPECTRAL_HALF_WIDTH = CORE_CONFIG.boss.spectral.halfWidth;

export function enemySpawnY(index: number): number {
  return CORE_CONFIG.enemies.spawn.y - (index % 2) * CORE_CONFIG.enemies.spawn.rowOffset;
}

const enemyProfiles: Record<EnemyKind, EnemyProfile> = CORE_CONFIG.enemies.profiles;
const spectralPatterns: Record<EnemyFleet, readonly SpectralPattern[]> = CORE_CONFIG.boss.spectral.patterns;

export function spectralPatternsFor(fleet: EnemyFleet): readonly SpectralPattern[] {
  return spectralPatterns[fleet];
}

function spectralContactAt(x: number, y: number, dx: number, dy: number, radius: number, growth: number, t: number): boolean {
  if (t < 0 || t > 1) return false;
  const px = x + dx * t;
  const py = y + dy * t;
  const r = radius + growth * t;
  return Math.abs(Math.hypot(px, py) - r) <= 20 + r * SPECTRAL_HALF_WIDTH + 1e-7;
}

// Reused scratch space for radial contact boundaries; collision checks are synchronous.
const spectralContactTimes = new Float64Array(8);

function spectralRoots(a: number, b: number, c: number, count: number): number {
  if (Math.abs(a) < 1e-10) {
    const root = -c / b;
    if (Math.abs(b) > 1e-10 && root > 0 && root < 1) spectralContactTimes[count++] = root;
    return count;
  }
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return count;
  const root = Math.sqrt(discriminant);
  const first = (-b - root) / (2 * a);
  const second = (-b + root) / (2 * a);
  if (first > 0 && first < 1) spectralContactTimes[count++] = first;
  if (second > 0 && second < 1) spectralContactTimes[count++] = second;
  return count;
}

function spectralAngleAt(x: number, y: number, dx: number, dy: number, anchorX: number, anchorY: number, rotation: number, spin: number, t: number): number {
  const px = x + dx * t;
  const py = y + dy * t;
  return Math.atan2(anchorY, anchorX) + Math.atan2(anchorX * py - anchorY * px, anchorX * px + anchorY * py)
    - rotation - spin * t;
}

function spectralSectorContact(
  x: number, y: number, dx: number, dy: number, start: number, end: number,
  pattern: SpectralPattern, rotation: number, spin: number,
): boolean {
  const anchorX = x + dx * start;
  const anchorY = y + dy * start;
  if (Math.hypot(anchorX, anchorY) < 1e-7) return true;
  const first = spectralAngleAt(x, y, dx, dy, anchorX, anchorY, rotation, spin, start);
  const last = spectralAngleAt(x, y, dx, dy, anchorX, anchorY, rotation, spin, end);
  let min = Math.min(first, last);
  let max = Math.max(first, last);
  const cross = x * dy - y * dx;
  const speedSquared = dx * dx + dy * dy;
  // Relative angle can turn around while a rotating sector sweeps across the player.
  if (spin !== 0 && cross / spin > 0 && speedSquared > 0) {
    const b = 2 * (x * dx + y * dy);
    const c = x * x + y * y - cross / spin;
    const discriminant = b * b - 4 * speedSquared * c;
    if (discriminant >= 0) {
      for (let side = -1; side <= 1; side += 2) {
        const t = (-b + side * Math.sqrt(discriminant)) / (2 * speedSquared);
        if (t <= start || t >= end) continue;
        const angle = spectralAngleAt(x, y, dx, dy, anchorX, anchorY, rotation, spin, t);
        min = Math.min(min, angle);
        max = Math.max(max, angle);
      }
    }
  }
  const period = Math.PI * 2 / pattern.gapCount;
  const center = Math.round(min / period) * period;
  return min <= center - pattern.gapWidth / 2 + 1e-7 || max >= center + pattern.gapWidth / 2 - 1e-7;
}

export function spectralWaveHits(
  x1: number, y1: number, x2: number, y2: number, radius1: number, radius2: number,
  pattern: SpectralPattern, rotation1 = 0, rotation2 = rotation1,
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const growth = radius2 - radius1;
  const speedSquared = dx * dx + dy * dy;
  const projection = x1 * dx + y1 * dy;
  const distanceSquared = x1 * x1 + y1 * y1;
  spectralContactTimes[0] = 0;
  spectralContactTimes[1] = 1;
  let count = 2;
  for (let side = -1; side <= 1; side += 2) {
    const scale = 1 + side * SPECTRAL_HALF_WIDTH;
    const boundary = radius1 * scale + side * 20;
    const velocity = growth * scale;
    count = spectralRoots(speedSquared - velocity * velocity, 2 * (projection - boundary * velocity),
      distanceSquared - boundary * boundary, count);
  }
  if (growth !== 0) {
    const zero = (20 / (1 - SPECTRAL_HALF_WIDTH) - radius1) / growth;
    if (zero > 0 && zero < 1) spectralContactTimes[count++] = zero;
  }
  for (let i = 1; i < count; i++) {
    const time = spectralContactTimes[i]!;
    let j = i;
    while (j > 0 && spectralContactTimes[j - 1]! > time) {
      spectralContactTimes[j] = spectralContactTimes[j - 1]!;
      j--;
    }
    spectralContactTimes[j] = time;
  }
  const spin = rotation2 - rotation1;
  for (let i = 0; i < count; i++) {
    const start = spectralContactTimes[i]!;
    if (spectralContactAt(x1, y1, dx, dy, radius1, growth, start)
      && spectralSectorContact(x1, y1, dx, dy, start, start, pattern, rotation1, spin)) return true;
    if (i + 1 === count) continue;
    const end = spectralContactTimes[i + 1]!;
    if (spectralContactAt(x1, y1, dx, dy, radius1, growth, (start + end) / 2)
      && spectralSectorContact(x1, y1, dx, dy, start, end, pattern, rotation1, spin)) return true;
  }
  return false;
}

export function bossCombatPhase(health: number, maxHealth: number): 0 | 1 | 2 {
  const ratio = health / maxHealth;
  return ratio <= CORE_CONFIG.boss.phaseTwoThreshold ? 2
    : ratio <= CORE_CONFIG.boss.phaseOneThreshold ? 1 : 0;
}

export function circleContactFraction(x1: number, y1: number, x2: number, y2: number, radius: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const a = dx * dx + dy * dy;
  const c = x1 * x1 + y1 * y1 - radius * radius;
  if (a === 0) return c < 0 ? 1 : 0;
  const b = 2 * (x1 * dx + y1 * dy);
  const discriminant = b * b - 4 * a * c;
  if (discriminant <= 0) return 0;
  const root = Math.sqrt(discriminant);
  return Math.max(0, Math.min(1, (-b + root) / (2 * a)) - Math.max(0, (-b - root) / (2 * a)));
}

export function applyDefenseDamage(target: DefenseState, damage: number): void {
  const absorbed = Math.min(target.shield, damage);
  target.shield -= absorbed;
  target.health = Math.max(0, target.health - (damage - absorbed));
}

export function isPickupUseful(kind: PickupKind, target: DefenseState): boolean {
  if (kind === 'energy') return target.health < target.maxHealth;
  return target.shield < target.maxShield;
}

export function applyPickup(kind: PickupKind, target: DefenseState): boolean {
  if (!isPickupUseful(kind, target)) return false;
  if (kind === 'energy') {
    target.health = Math.min(target.maxHealth, target.health + CORE_CONFIG.pickups.health);
    return true;
  }
  target.shield = Math.min(target.maxShield, target.shield + CORE_CONFIG.pickups.shield);
  return true;
}

export function gatePhase(mode: EnergyGateWave['mode'], age: number): 'off' | 'warning' | 'active' {
  if (mode === 'constant') return 'active';
  const phase = age % CORE_CONFIG.gates.periodicDuration;
  return phase < CORE_CONFIG.gates.periodicOff
    ? 'off' : phase < CORE_CONFIG.gates.periodicOff + CORE_CONFIG.gates.periodicWarning ? 'warning' : 'active';
}

export function gateSoundActive(mode: EnergyGateWave['mode'], age: number, beamY: number, beamHeight: number): boolean {
  return gatePhase(mode, age) === 'active' && beamY + beamHeight / 2 > 0 && beamY - beamHeight / 2 < HEIGHT;
}

export function damageGatePole(gate: EnergyGateDefense, side: GateSide, damage: number): 'hit' | 'destroyed' | 'disabled' | null {
  const key = side === 'left' ? 'leftHealth' : 'rightHealth';
  if (gate[key] <= 0) return null;
  gate[key] = Math.max(0, gate[key] - damage);
  if (gate[key] > 0) return 'hit';
  if (gate.disabled) return 'destroyed';
  gate.disabled = true;
  return 'disabled';
}

export function gateActiveSeconds(mode: EnergyGateWave['mode'], start: number, end: number): number {
  if (mode === 'constant') return end - start;
  const activeDuration = CORE_CONFIG.gates.periodicDuration
    - CORE_CONFIG.gates.periodicOff - CORE_CONFIG.gates.periodicWarning;
  const activeStart = CORE_CONFIG.gates.periodicOff + CORE_CONFIG.gates.periodicWarning;
  const cumulative = (age: number) => Math.floor(age / CORE_CONFIG.gates.periodicDuration) * activeDuration
    + clamp(age % CORE_CONFIG.gates.periodicDuration - activeStart, 0, activeDuration);
  return cumulative(end) - cumulative(start);
}

// Clip the relative player movement against the beam's expanded AABB.
export function beamContact(
  x1: number, y1: number, x2: number, y2: number, left: number, right: number, halfHeight: number,
): [number, number] | null {
  let entry = 0;
  let exit = 1;
  const axes: [number, number, number, number][] = [
    [x1, x2 - x1, left, right],
    [y1, y2 - y1, -halfHeight, halfHeight],
  ];
  for (const [position, velocity, min, max] of axes) {
    if (velocity === 0) {
      if (position < min || position > max) return null;
    } else {
      const a = (min - position) / velocity;
      const b = (max - position) / velocity;
      entry = Math.max(entry, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (entry > exit) return null;
    }
  }
  return [entry, exit];
}

const hostileWeapons: Record<HostileWeaponKind, HostileWeapon> = CORE_CONFIG.enemies.weapons;
const enemyLoadouts: Record<EnemyFleet, Record<EnemyKind, EnemyLoadout>> = CORE_CONFIG.enemies.loadouts;

export function hostileWeaponFor(kind: HostileWeaponKind): HostileWeapon {
  return hostileWeapons[kind];
}

export function enemyLoadoutFor(kind: EnemyKind, fleet: EnemyFleet = 'harbor'): EnemyLoadout {
  return enemyLoadouts[fleet][kind];
}

export function enemyProfileFor(kind: EnemyKind): EnemyProfile {
  return enemyProfiles[kind];
}

export function enemySpriteScale(profile: Pick<EnemyProfile, 'width' | 'height'>,
  frameWidth: number, frameHeight: number): { x: number; y: number } {
  return { x: profile.width / frameWidth, y: profile.height / frameHeight };
}

export function steerBomberBomb(
  velocityX: number, velocityY: number, x: number, y: number,
  targetX: number, targetY: number, dt: number,
): { x: number; y: number } {
  const dx = targetX - x;
  const dy = targetY - y;
  const length = Math.hypot(dx, dy) || 1;
  const desiredX = dx / length * CORE_CONFIG.bomber.speed;
  const desiredY = dy / length * CORE_CONFIG.bomber.speed;
  const turn = Math.min(1, CORE_CONFIG.bomber.steering * dt);
  return {
    x: velocityX + (desiredX - velocityX) * turn,
    y: velocityY + (desiredY - velocityY) * turn,
  };
}

export function hostileShotAngle(weapon: HostileWeapon, aim: number, age: number, index: number): number {
  return weapon.pattern === 'radial' ? age / 120 + index * Math.PI * 2 / weapon.shots
    : aim + (index - (weapon.shots - 1) / 2) * weapon.spread;
}

export function enemyHorizontalOffset(kind: EnemyKind, fleet: EnemyFleet, age: number): number {
  if (kind === 'turret') return 0;
  if (kind === 'boss') return Math.sin(age / 90) * 190;
  const movement = CORE_CONFIG.enemies.movement;
  if (kind === 'heavy') return Math.sin(age / movement.heavyPeriod) * movement.heavyAmplitude;
  if (kind === 'bomber') return Math.sin(age / movement.bomberPeriod) * movement.bomberAmplitude;
  if (kind === 'fighter' && fleet === 'fortress') return Math.asin(Math.sin(age / movement.fighterPeriod))
    * movement.fighterAmplitude / Math.PI;
  return Math.sin(age / movement.scoutPeriod) * movement.scoutAmplitude;
}

export function bossHoverOffset(fleet: EnemyFleet, age: number): number {
  return (fleet === 'reactor' || fleet === 'antarctic') && age >= CORE_CONFIG.boss.entryAge
    ? Math.sin((age - CORE_CONFIG.boss.entryAge) / 90) * 22 : 0;
}

export const defaultWeapons: Pick<Progress, 'primaryWeapon' | 'secondaryWeapon' | 'ownedWeapons' | 'weaponTiers'> = {
  primaryWeapon: 'plasma', secondaryWeapon: null, ownedWeapons: ['plasma'],
  weaponTiers: { plasma: 0, kinetic: 0, laser: 0, energyWave: 0, bomb: 0 },
};
export const playerWeaponPrices: Record<PlayerWeaponKind, number> = CORE_CONFIG.weapons.prices;

export function grantCampaignWeapons(progress: Progress): Progress {
  const ownedWeapons = [...progress.ownedWeapons];
  for (const kind of ['kinetic', 'laser'] as const) {
    if (progress.campaignProgress.difficulties.easy.unlockedLevel >= CORE_CONFIG.progression.weaponUnlockLevels[kind] && !ownedWeapons.includes(kind)) {
      ownedWeapons.push(kind);
    }
  }
  return ownedWeapons.length === progress.ownedWeapons.length ? progress : { ...progress, ownedWeapons };
}

export function weaponAvailable(progress: Progress, kind: PlayerWeaponKind): boolean {
  return progress.ownedWeapons.includes(kind) || progress.campaignProgress.difficulties.easy.unlockedLevel >= CORE_CONFIG.progression.weaponUnlockLevels[kind];
}

export function equipWeapon(progress: Progress, kind: PlayerWeaponKind | null): Progress {
  if (kind === null) return { ...progress, secondaryWeapon: null };
  if (!progress.ownedWeapons.includes(kind)) throw new GameRuleError('weaponNotOwned');
  return isPrimaryWeapon(kind) ? { ...progress, primaryWeapon: kind } : { ...progress, secondaryWeapon: kind };
}

export function purchaseWeapon(progress: Progress, kind: PlayerWeaponKind): Progress {
  if (!isPlayerWeapon(kind)) throw new GameRuleError('weaponNotOwned');
  if (progress.ownedWeapons.includes(kind)) throw new GameRuleError('weaponOwned');
  if (!weaponAvailable(progress, kind)) throw new GameRuleError('weaponLevelLocked');
  const price = playerWeaponPrices[kind];
  if (progress.credits < price) throw new GameRuleError('insufficientCredits');
  return equipWeapon({ ...progress, credits: progress.credits - price, ownedWeapons: [...progress.ownedWeapons, kind] }, kind);
}

const secondaryWeapons: Record<SecondaryWeaponKind, SecondaryWeapon> = CORE_CONFIG.weapons.secondary;
export function secondaryWeaponFor(kind: SecondaryWeaponKind, tier = 0): SecondaryWeapon {
  const config = secondaryWeapons[kind];
  if (tier === 0) return config;
  return { ...config, damage: config.damage * (1 + tier * CORE_CONFIG.weapons.secondaryDamagePerTier) };
}

export function playerSpecialHits(
  effect: Pick<PlayerSpecial, 'kind' | 'orientation' | 'x' | 'y' | 'previousDistance' | 'distance'>,
  previousX: number, previousY: number, x: number, y: number, radius: number): boolean {
  const range = secondaryWeaponFor(effect.kind).range;
  x -= effect.x; y -= effect.y;
  if (effect.kind === 'bomb') return Math.hypot(x, y) <= range + radius;
  previousX -= effect.x; previousY -= effect.y;
  const startRadius = CORE_CONFIG.weapons.playerSpecial.waveStartRadius;
  const previous = effect.previousDistance - startRadius;
  const distance = effect.distance - startRadius;
  const halfWidth = CORE_CONFIG.weapons.playerSpecial.waveHalfWidth;
  return waveDirections[effect.orientation].some(([ux, uy]) => segmentHitsCircle(
    previousX - ux * previous, previousY - uy * previous,
    x - ux * distance, y - uy * distance, 0, 0, radius + halfWidth));
}

export function weaponFor(tier: number, kind: PrimaryWeaponKind = 'plasma'): Weapon {
  const config = CORE_CONFIG.weapons.primary;
  return {
    projectile: kind === 'plasma' ? 'playerPlasma' : kind === 'kinetic' ? 'playerKinetic' : 'playerLaser',
    damage: config.baseDamage[kind] + tier * config.damagePerTier,
    cooldown: Math.max(config.minimumCooldown, config.baseCooldown - tier * config.cooldownReductionPerTier), speed: config.speed[kind],
    barrels: tier >= config.tripleBarrelTier ? config.tripleBarrels : config.doubleBarrels,
    sound: kind === 'laser' ? 'enemyLaser' : tier >= config.tripleBarrelTier ? 'triplePlasma' : 'plasma',
  };
}

export function primaryDamageMultiplier(kind: PrimaryWeaponKind, level: number): number {
  if (level >= 3) return kind === 'plasma' ? 0.15 : kind === 'kinetic' ? 0.3 : 1;
  return level === 2 && kind === 'plasma' ? 0.3 : 1;
}

export function primaryShotAngle(kind: PrimaryWeaponKind, side: -1 | 0 | 1): number {
  return kind === 'plasma' ? side * CORE_CONFIG.weapons.primary.plasmaSpreadAngle : 0;
}

export function primaryShotWidth(kind: PrimaryWeaponKind, tier: number): number {
  return kind === 'laser' ? 1 + tier * CORE_CONFIG.weapons.primary.laserWidthPerTier : 1;
}

export function frontlineCalibrationUnlocked(progress: Progress): boolean {
  return progress.campaignProgress.difficulties.easy.unlockedLevel >= CORE_CONFIG.progression.calibrationUnlockLevel;
}

export function playerDamageMultiplier(progress: Progress): number {
  return frontlineCalibrationUnlocked(progress) ? CORE_CONFIG.progression.calibrationDamageMultiplier : 1;
}

function calibratedDamage<T extends { damage: number }>(weapon: T, progress: Progress): T {
  const multiplier = playerDamageMultiplier(progress);
  return multiplier === 1 ? weapon : { ...weapon, damage: weapon.damage * multiplier };
}

export function primaryWeaponForProgress(progress: Progress): Weapon {
  return calibratedDamage(weaponFor(progress.weaponTiers[progress.primaryWeapon], progress.primaryWeapon), progress);
}

export function secondaryWeaponForProgress(progress: Progress): SecondaryWeapon | null {
  return progress.secondaryWeapon
    ? calibratedDamage(secondaryWeaponFor(progress.secondaryWeapon, progress.weaponTiers[progress.secondaryWeapon]), progress)
    : null;
}

export function playerDefenseFor(progress: Progress): DefenseState {
  const multiplier = frontlineCalibrationUnlocked(progress)
    ? CORE_CONFIG.progression.calibrationDefenseMultiplier : 1;
  const health = Math.ceil((CORE_CONFIG.player.baseHealth + progress.armor * CORE_CONFIG.player.armorStep) * multiplier);
  const shield = Math.ceil((CORE_CONFIG.player.baseShield + progress.generator * CORE_CONFIG.player.generatorStep) * multiplier);
  return { health, maxHealth: health, shield, maxShield: shield };
}

export function playerWeaponPower(kind: PlayerWeaponKind, tier: number, damageMultiplier = 1): number {
  if (!isPrimaryWeapon(kind)) return secondaryWeaponFor(kind, tier).damage * damageMultiplier;
  const weapon = weaponFor(tier, kind);
  return weapon.damage * damageMultiplier * weapon.barrels * CORE_CONFIG.timing.framesPerSecond / weapon.cooldown;
}

export function playerWeaponPowerFraction(kind: PlayerWeaponKind, tier: number, damageMultiplier = 1): number {
  const maximum = isPrimaryWeapon(kind)
    ? playerWeaponPower('laser', MAX_WEAPON_UPGRADE, damageMultiplier)
    : playerWeaponPower('bomb', MAX_WEAPON_UPGRADE, damageMultiplier);
  return clamp(playerWeaponPower(kind, tier, damageMultiplier) / maximum, 0, 1);
}

export function loadoutDps(progress: Progress): LoadoutDps {
  const multiplier = playerDamageMultiplier(progress);
  const primary = playerWeaponPower(progress.primaryWeapon, progress.weaponTiers[progress.primaryWeapon], multiplier);
  const weapon = secondaryWeaponForProgress(progress);
  const secondary = weapon
    ? weapon.damage * CORE_CONFIG.timing.framesPerSecond / weapon.cooldown : 0;
  return { primary, secondary, total: primary + secondary };
}

export function enemyBaseHealth(kind: Exclude<EnemyKind, 'boss'>, level: number): number {
  return enemyProfiles[kind].health
    + (kind === 'turret' ? (level - 1) * CORE_CONFIG.enemies.scaling.turretLevelHealth
      : (level - 1) * (kind === 'scout' || kind === 'fighter'
        ? CORE_CONFIG.enemies.scaling.scoutFighterLevelHealth : CORE_CONFIG.enemies.scaling.heavyBomberLevelHealth));
}

export function enemyScalingFor(progress: Progress, elapsed: number, duration: number, kind: EnemyKind, level = 1): EnemyScaling {
  const scaling = CORE_CONFIG.enemies.scaling;
  const healthMultiplier = loadoutHealthMultiplier(progress);
  const playerDefense = playerDefenseFor(progress);
  const defense = (playerDefense.maxHealth + playerDefense.maxShield) / scaling.baselineCapacity;
  const approach = kind === 'boss' || kind === 'turret'
    ? 0 : clamp(elapsed / Math.max(1, duration), 0, 1);
  const levelDamage = kind === 'scout' || kind === 'fighter'
    ? 1 + (level - 1) * scaling.scoutFighterLevelDamage : 1;
  return {
    healthMultiplier: healthMultiplier * (1 + approach * scaling.stageHealthGrowth),
    damageMultiplier: Math.min(scaling.damageCap, Math.sqrt(defense))
      * (1 + approach * scaling.stageDamageGrowth) * levelDamage,
    cooldownMultiplier: 1 / (1 + approach * scaling.stageCooldownGrowth),
  };
}

export function loadoutHealthMultiplier(progress: Progress): number {
  const firepower = loadoutDps(progress).total / playerWeaponPower('plasma', 0);
  return Math.min(CORE_CONFIG.enemies.scaling.healthCap, Math.sqrt(firepower));
}

export function upgradePrice(tier: number): number {
  return CORE_CONFIG.upgrades.basePrice * (tier + 1);
}

export function unlockedWeaponUpgrade(progress: Progress): number {
  return Math.max(...progress.campaignProgress.unlockedDifficulties.map(
    difficulty => CORE_CONFIG.upgrades.weaponLimitByDifficulty[difficulty]));
}

export function purchase(progress: Progress, upgrade: Upgrade): Progress {
  const kind = upgrade === 'weapon' ? progress.primaryWeapon : upgrade === 'secondaryWeapon' ? progress.secondaryWeapon : null;
  if (upgrade === 'secondaryWeapon' && kind === null) throw new GameRuleError('weaponNotOwned');
  const tier = kind ? progress.weaponTiers[kind] : progress[upgrade === 'armor' ? 'armor' : 'generator'];
  const price = upgradePrice(tier);
  if (tier >= (kind ? MAX_WEAPON_UPGRADE : MAX_UPGRADE)) throw new GameRuleError('maxUpgrade');
  if (kind && tier >= unlockedWeaponUpgrade(progress)) throw new GameRuleError('weaponUpgradeLocked');
  if (progress.credits < price) throw new GameRuleError('insufficientCredits');
  if (kind) {
    if (!progress.ownedWeapons.includes(kind)) throw new GameRuleError('weaponNotOwned');
    return { ...progress, credits: progress.credits - price, weaponTiers: { ...progress.weaponTiers, [kind]: tier + 1 } };
  }
  return { ...progress, credits: progress.credits - price, [upgrade]: tier + 1 };
}

export function completedProgress(progress: Progress, level: number, run: RunCampaign): Progress {
  const campaign = progress.campaignProgress;
  assertPlayable(campaign, run, level);
  const difficulty = campaign.difficulties[run.difficulty];
  const nextLevel = run.levelIds[run.levelIds.indexOf(level) + 1] ?? level;
  const updated = { ...campaign, difficulties: { ...campaign.difficulties, [run.difficulty]: {
    ...difficulty,
    unlockedLevel: Math.max(difficulty.unlockedLevel, nextLevel),
    completedLevels: difficulty.completedLevels.includes(level)
      ? difficulty.completedLevels : [...difficulty.completedLevels, level],
  } } };
  return grantCampaignWeapons({
    ...progress,
    campaignProgress: unlockCompletedDifficulties(updated, run.levelIds),
  });
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function turnTowards(current: number, target: number, maxStep: number): number {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + clamp(delta, -maxStep, maxStep);
}

// Swept collision prevents fast projectiles from skipping small targets.
export function segmentHitsCircle(
  x1: number, y1: number, x2: number, y2: number,
  cx: number, cy: number, radius: number,
): boolean {
  return segmentCircleEntry(x1, y1, x2, y2, cx, cy, radius) !== null;
}

export function segmentCircleEntry(
  x1: number, y1: number, x2: number, y2: number,
  cx: number, cy: number, radius: number,
): number | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  const x = x1 - cx;
  const y = y1 - cy;
  const c = x * x + y * y - radius * radius;
  if (c <= 0) return 0;
  if (lengthSquared === 0) return null;
  const projection = x * dx + y * dy;
  const discriminant = projection * projection - lengthSquared * c;
  if (discriminant < 0) return null;
  const entry = (-projection - Math.sqrt(discriminant)) / lengthSquared;
  return entry >= 0 && entry <= 1 ? entry : null;
}
