import type { DefenseState, EnergyGateDefense, EnergyGateWave, GateSide, Progress, SpectralPattern, Upgrade } from '../types/game-state.ts';
import { isPlayerWeapon, isPrimaryWeapon, type LoadoutDps, type PlayerSpecial, type EnemyLoadout, type HostileWeapon, type HostileWeaponKind, type PlayerWeaponKind, type PrimaryWeaponKind, type SecondaryWeapon, type SecondaryWeaponKind, type Weapon } from '../types/weapon.ts';
import type { EnemyFleet, EnemyKind, EnemyScaling } from '../types/enemy.ts';
import { GameRuleError } from '../i18n.ts';

export interface EnemyProfile {
  health: number;
  width: number;
  height: number;
  speed: number;
  radius: number;
  reward: number;
}

export const WIDTH = 720;
export const HEIGHT = 1280;
export const MAX_UPGRADE = 4;
export const MAX_WEAPON_UPGRADE = 5;
export const MAX_ENEMY_POOL_SIZE = 40;
export const TERRAIN_SCROLL_SPEED = 1.3;
export const PLAYER_SPEED = 7;
export const PLAYER_POINTER_SPEED = 8;
export const GATE_DAMAGE_PER_SECOND = 90;
export const GATE_POLE_HEALTH = 150;
export const GATE_POLE_RADIUS = 37;
export const GATE_REWARD = 35;
export const EXPLOSION_FRAME_TIME = 4;
export const BOSS_CONTACT_DAMAGE_PER_SECOND = 90;
export const BOSS_CHASE_SPEED = 3;
export const SPECTRAL_WARNING = 48;
export const SPECTRAL_COOLDOWN = 180;
export const SPECTRAL_SPEED = 6;
export const SPECTRAL_DAMAGE = 35;
export const SPECTRAL_HALF_WIDTH = 1 / 64;

const enemyProfiles: Record<EnemyKind, EnemyProfile> = {
  scout: { health: 12, width: 56, height: 62, speed: 3.5, radius: 24, reward: 10 },
  fighter: { health: 24, width: 72, height: 78, speed: 2.5, radius: 28, reward: 15 },
  heavy: { health: 48, width: 92, height: 98, speed: 1.9, radius: 36, reward: 25 },
  bomber: { health: 36, width: 96, height: 78, speed: 1.8, radius: 36, reward: 30 },
  turret: { health: 90, width: 76, height: 85, speed: TERRAIN_SCROLL_SPEED, radius: 37, reward: 35 },
  boss: { health: 0, width: 210, height: 228, speed: 2, radius: 65, reward: 150 },
};

const spectralPatterns: Record<EnemyFleet, readonly SpectralPattern[]> = {
  harbor: [{ gapCount: 6, gapWidth: Math.PI / 9, rotationSpeed: 0, delay: 0 }],
  fortress: [{ gapCount: 6, gapWidth: Math.PI / 9, rotationSpeed: Math.PI / 360, delay: 0 }],
  reactor: [
    { gapCount: 4, gapWidth: Math.PI / 6, rotationSpeed: 0, delay: 0 },
    { gapCount: 8, gapWidth: Math.PI / 12, rotationSpeed: 0, delay: 36 },
  ],
};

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
  return ratio <= 0.3 ? 2 : ratio <= 0.5 ? 1 : 0;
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

export function gatePhase(mode: EnergyGateWave['mode'], age: number): 'off' | 'warning' | 'active' {
  if (mode === 'constant') return 'active';
  const phase = age % 6;
  return phase < 3 ? 'off' : phase < 4 ? 'warning' : 'active';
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
  const cumulative = (age: number) => Math.floor(age / 6) * 2 + clamp(age % 6 - 4, 0, 2);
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

const hostileWeapons: Record<HostileWeaponKind, HostileWeapon> = {
  laser: { pattern: 'aimed', projectile: 'laser', damage: 12, cooldown: 150, speed: 4.5, shots: 1, spread: 0, sound: 'enemyLaser' },
  plasma: { pattern: 'aimed', projectile: 'plasma', damage: 16, cooldown: 180, speed: 3.6, shots: 1, spread: 0, sound: 'enemyPlasma' },
  bossFan: { pattern: 'aimed', projectile: 'laser', damage: 18, cooldown: 65, speed: 4.5, shots: 5, spread: 0.22, sound: 'bossLaser' },
  bossCannon: { pattern: 'aimed', projectile: 'heavyPlasma', damage: 24, cooldown: 140, speed: 3.2, shots: 2, spread: 0.18, sound: 'bossCannon' },
  flak: { pattern: 'aimed', projectile: 'turretBolt', damage: 14, cooldown: 120, speed: 7.6, shots: 1, spread: 0, sound: 'turretCannon' },
  plasmaSpread: { pattern: 'aimed', projectile: 'plasma', damage: 14, cooldown: 240, speed: 3.6, shots: 3, spread: 0.2, sound: 'enemyPlasma' },
  doubleFlak: { pattern: 'aimed', projectile: 'turretBolt', damage: 14, cooldown: 150, speed: 7.6, shots: 2, spread: 0, sound: 'turretCannon' },
  laserRing: { pattern: 'radial', projectile: 'laser', damage: 18, cooldown: 110, speed: 3.8, shots: 8, spread: 0, sound: 'bossLaser' },
  tripleCannon: { pattern: 'aimed', projectile: 'heavyPlasma', damage: 24, cooldown: 200, speed: 3.2, shots: 3, spread: 0.16, sound: 'bossCannon' },
  greenLaser: { pattern: 'aimed', projectile: 'greenLaser', damage: 14, cooldown: 135, speed: 5.4, shots: 1, spread: 0, sound: 'enemyLaser' },
  reactorFan: { pattern: 'aimed', projectile: 'greenLaser', damage: 18, cooldown: 90, speed: 5, shots: 3, spread: 0.12, sound: 'bossLaser' },
  wideCannon: { pattern: 'aimed', projectile: 'heavyPlasma', damage: 24, cooldown: 220, speed: 2.8, shots: 5, spread: 0.24, sound: 'bossCannon' },
  reactorPlasma: { pattern: 'aimed', projectile: 'turretBolt', damage: 16, cooldown: 240, speed: 7.6, shots: 3, spread: 0.18, sound: 'enemyPlasma' },
  bossAssault: { pattern: 'aimed', projectile: 'flak', damage: 14, cooldown: 180, speed: 3.8, shots: 3, spread: 0.18, sound: 'turretCannon' },
};
const enemyLoadouts: Record<EnemyFleet, Record<EnemyKind, EnemyLoadout>> = {
  harbor: {
    scout: { primary: 'laser', secondary: null }, fighter: { primary: 'plasma', secondary: null },
    heavy: { primary: 'plasmaSpread', secondary: null }, bomber: { primary: 'plasma', secondary: null },
    turret: { primary: 'flak', secondary: null }, boss: { primary: 'bossFan', secondary: 'bossCannon' },
  },
  fortress: {
    scout: { primary: 'laser', secondary: null }, fighter: { primary: 'plasmaSpread', secondary: null },
    heavy: { primary: 'plasmaSpread', secondary: null }, bomber: { primary: 'plasmaSpread', secondary: null },
    turret: { primary: 'doubleFlak', secondary: null }, boss: { primary: 'laserRing', secondary: 'tripleCannon' },
  },
  reactor: {
    scout: { primary: 'greenLaser', secondary: null }, fighter: { primary: 'greenLaser', secondary: null },
    heavy: { primary: 'reactorFan', secondary: null }, bomber: { primary: 'greenLaser', secondary: null },
    turret: { primary: 'reactorPlasma', secondary: null }, boss: { primary: 'reactorFan', secondary: 'wideCannon' },
  },
};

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

export function enemySpriteRotation(kind: EnemyKind, fleet: EnemyFleet): number {
  return kind === 'boss' || kind === 'turret' || fleet === 'harbor' ? 0 : Math.PI;
}

export function steerBomberBomb(
  velocityX: number, velocityY: number, x: number, y: number,
  targetX: number, targetY: number, dt: number,
): { x: number; y: number } {
  const dx = targetX - x;
  const dy = targetY - y;
  const length = Math.hypot(dx, dy) || 1;
  const desiredX = dx / length * 2.4;
  const desiredY = dy / length * 2.4;
  const turn = Math.min(1, 0.075 * dt);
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
  if (kind === 'heavy') return Math.sin(age / 58) * 18;
  if (kind === 'bomber') return Math.sin(age / 52) * 10;
  if (kind === 'fighter' && fleet === 'fortress') return Math.asin(Math.sin(age / 35)) * 96 / Math.PI;
  return Math.sin(age / 40) * 28;
}

export function bossHoverOffset(fleet: EnemyFleet, age: number): number {
  return fleet === 'reactor' && age >= 180 ? Math.sin((age - 180) / 90) * 22 : 0;
}

export const defaultWeapons: Pick<Progress, 'primaryWeapon' | 'secondaryWeapon' | 'ownedWeapons' | 'weaponTiers'> = {
  primaryWeapon: 'plasma', secondaryWeapon: null, ownedWeapons: ['plasma'],
  weaponTiers: { plasma: 0, kinetic: 0, laser: 0, energyWave: 0, bomb: 0 },
};
export const playerWeaponPrices: Record<PlayerWeaponKind, number> = {
  plasma: 0, kinetic: 300, laser: 450, energyWave: 500, bomb: 750,
};

export function equipWeapon(progress: Progress, kind: PlayerWeaponKind | null): Progress {
  if (kind === null) return { ...progress, secondaryWeapon: null };
  if (!progress.ownedWeapons.includes(kind)) throw new GameRuleError('weaponNotOwned');
  return isPrimaryWeapon(kind) ? { ...progress, primaryWeapon: kind } : { ...progress, secondaryWeapon: kind };
}

export function purchaseWeapon(progress: Progress, kind: PlayerWeaponKind): Progress {
  if (!isPlayerWeapon(kind)) throw new GameRuleError('weaponNotOwned');
  if (progress.ownedWeapons.includes(kind)) throw new GameRuleError('weaponOwned');
  const price = playerWeaponPrices[kind];
  if (progress.credits < price) throw new GameRuleError('insufficientCredits');
  return equipWeapon({ ...progress, credits: progress.credits - price, ownedWeapons: [...progress.ownedWeapons, kind] }, kind);
}

const secondaryWeapons: Record<SecondaryWeaponKind, SecondaryWeapon> = {
  energyWave: { damage: 30, cooldown: 180, range: 520, delay: 0, sound: 'bossLaser' },
  bomb: { damage: 80, cooldown: 480, range: 220, delay: 36, sound: 'bossCannon' },
};
export function secondaryWeaponFor(kind: SecondaryWeaponKind, tier = 0): SecondaryWeapon {
  const config = secondaryWeapons[kind];
  if (tier === 0) return config;
  return { ...config, damage: config.damage * (1 + tier * 0.25) };
}

export function playerSpecialHits(effect: Pick<PlayerSpecial, 'kind' | 'x' | 'y' | 'previousDistance' | 'distance'>,
  previousX: number, previousY: number, x: number, y: number, radius: number): boolean {
  const range = secondaryWeaponFor(effect.kind).range;
  x -= effect.x; y -= effect.y;
  if (effect.kind === 'bomb') return Math.hypot(x, y) <= range + radius;
  previousX -= effect.x; previousY -= effect.y;
  const previous = effect.previousDistance - 55;
  const distance = effect.distance - 55;
  return segmentHitsCircle(previousX - previous, previousY, x - distance, y, 0, 0, radius + 55)
    || segmentHitsCircle(previousX + previous, previousY, x + distance, y, 0, 0, radius + 55);
}

export function weaponFor(tier: number, kind: PrimaryWeaponKind = 'plasma'): Weapon {
  return {
    projectile: kind === 'plasma' ? 'playerPlasma' : kind === 'kinetic' ? 'playerKinetic' : 'playerLaser',
    damage: (kind === 'plasma' ? 6 : kind === 'kinetic' ? 8 : 10) + tier * 2,
    cooldown: 12 - tier, speed: kind === 'plasma' ? 17 : kind === 'kinetic' ? 20 : 24,
    barrels: tier >= 2 ? 3 : 2, sound: kind === 'laser' ? 'enemyLaser' : tier >= 2 ? 'triplePlasma' : 'plasma',
  };
}

export function playerWeaponPower(kind: PlayerWeaponKind, tier: number): number {
  if (!isPrimaryWeapon(kind)) return secondaryWeaponFor(kind, tier).damage;
  const weapon = weaponFor(tier, kind);
  return weapon.damage * weapon.barrels * 60 / weapon.cooldown;
}

export function playerWeaponPowerFraction(kind: PlayerWeaponKind, tier: number): number {
  const maximum = isPrimaryWeapon(kind)
    ? playerWeaponPower('laser', MAX_WEAPON_UPGRADE) : playerWeaponPower('bomb', MAX_WEAPON_UPGRADE);
  return clamp(playerWeaponPower(kind, tier) / maximum, 0, 1);
}

export function loadoutDps(progress: Progress): LoadoutDps {
  const primary = playerWeaponPower(progress.primaryWeapon, progress.weaponTiers[progress.primaryWeapon]);
  const weapon = progress.secondaryWeapon
    ? secondaryWeaponFor(progress.secondaryWeapon, progress.weaponTiers[progress.secondaryWeapon]) : null;
  const secondary = weapon ? weapon.damage * 60 / weapon.cooldown : 0;
  return { primary, secondary, total: primary + secondary };
}

export function enemyBaseHealth(kind: Exclude<EnemyKind, 'boss'>, level: number): number {
  return enemyProfiles[kind].health
    + (kind === 'turret' ? (level - 1) * 30 : kind === 'scout' || kind === 'fighter' ? (level - 1) * 6 : 0);
}

export function enemyScalingFor(progress: Progress, elapsed: number, duration: number, kind: EnemyKind, level = 1): EnemyScaling {
  const healthMultiplier = loadoutHealthMultiplier(progress);
  const defense = (160 + progress.armor * 30 + progress.generator * 25) / 160;
  const approach = kind === 'boss' || kind === 'turret'
    ? 0 : clamp(elapsed / Math.max(1, duration), 0, 1);
  const levelDamage = kind === 'scout' || kind === 'fighter' ? 1 + (level - 1) * 0.15 : 1;
  return {
    healthMultiplier: healthMultiplier * (1 + approach * 1.2),
    damageMultiplier: Math.min(1.5, Math.sqrt(defense)) * (1 + approach * 0.4) * levelDamage,
    cooldownMultiplier: 1 / (1 + approach * 0.25),
  };
}

export function loadoutHealthMultiplier(progress: Progress): number {
  const weapon = weaponFor(progress.weaponTiers[progress.primaryWeapon], progress.primaryWeapon);
  const base = weaponFor(0);
  const firepower = (weapon.damage * weapon.barrels / weapon.cooldown) / (base.damage * base.barrels / base.cooldown);
  return Math.min(2.25, Math.sqrt(firepower));
}

export function upgradePrice(tier: number): number {
  return 150 * (tier + 1);
}

export function purchase(progress: Progress, upgrade: Upgrade): Progress {
  const kind = upgrade === 'weapon' ? progress.primaryWeapon : upgrade === 'secondaryWeapon' ? progress.secondaryWeapon : null;
  if (upgrade === 'secondaryWeapon' && kind === null) throw new GameRuleError('weaponNotOwned');
  const tier = kind ? progress.weaponTiers[kind] : progress[upgrade === 'armor' ? 'armor' : 'generator'];
  const price = upgradePrice(tier);
  if (tier >= (kind ? MAX_WEAPON_UPGRADE : MAX_UPGRADE)) throw new GameRuleError('maxUpgrade');
  if (progress.credits < price) throw new GameRuleError('insufficientCredits');
  if (kind) {
    if (!progress.ownedWeapons.includes(kind)) throw new GameRuleError('weaponNotOwned');
    return { ...progress, credits: progress.credits - price, weaponTiers: { ...progress.weaponTiers, [kind]: tier + 1 } };
  }
  return { ...progress, credits: progress.credits - price, [upgrade]: tier + 1 };
}

export function completedProgress(progress: Progress, level: number, totalLevels: number): Progress {
  if (level > progress.unlockedLevel || level < 1 || level > totalLevels) {
    throw new GameRuleError('invalidLevel');
  }
  return { ...progress, unlockedLevel: Math.max(progress.unlockedLevel, Math.min(totalLevels, level + 1)) };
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
