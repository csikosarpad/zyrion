import type { DefenseState, EnergyGateWave, Progress, Upgrade } from '../types/game-state.ts';
import { isPlayerWeapon, isPrimaryWeapon, type PlayerSpecial, type EnemyLoadout, type HostileWeapon, type HostileWeaponKind, type PlayerWeaponKind, type PrimaryWeaponKind, type SecondaryWeapon, type SecondaryWeaponKind, type Weapon } from '../types/weapon.ts';
import type { EnemyFleet, EnemyKind, EnemyScaling } from '../types/enemy.ts';
import { GameRuleError } from '../i18n.ts';

export const WIDTH = 720;
export const HEIGHT = 1280;
export const MAX_UPGRADE = 4;
export const TERRAIN_SCROLL_SPEED = 2.2;
export const GATE_DAMAGE_PER_SECOND = 90;
export const BOSS_CONTACT_DAMAGE_PER_SECOND = 90;
export const BOSS_CHASE_SPEED = 3;
export const SPECTRAL_WARNING = 48;
export const SPECTRAL_COOLDOWN = 180;
export const SPECTRAL_SPEED = 6;
export const SPECTRAL_DAMAGE = 35;
export const SPECTRAL_GAP = Math.PI / 3;
export const SPECTRAL_HALF_WIDTH = 1 / 64;

function spectralContactAt(x: number, y: number, dx: number, dy: number, radius: number, growth: number, gap: number, t: number): boolean {
  if (t < 0 || t > 1) return false;
  const px = x + dx * t;
  const py = y + dy * t;
  const r = radius + growth * t;
  const angle = Math.atan2(Math.sin(Math.atan2(py, px) - gap), Math.cos(Math.atan2(py, px) - gap));
  return Math.abs(Math.hypot(px, py) - r) <= 20 + r * SPECTRAL_HALF_WIDTH + 1e-7
    && Math.abs(angle) >= SPECTRAL_GAP / 2 - 1e-7;
}

function spectralBoundaryContact(x: number, y: number, dx: number, dy: number, radius: number, growth: number, gap: number, boundary: number, velocity: number): boolean {
  const a = dx * dx + dy * dy - velocity * velocity;
  const b = 2 * (x * dx + y * dy - boundary * velocity);
  const c = x * x + y * y - boundary * boundary;
  if (Math.abs(a) < 1e-10) {
    return Math.abs(b) > 1e-10 && spectralContactAt(x, y, dx, dy, radius, growth, gap, -c / b);
  }
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return false;
  const root = Math.sqrt(discriminant);
  return spectralContactAt(x, y, dx, dy, radius, growth, gap, (-b - root) / (2 * a))
    || spectralContactAt(x, y, dx, dy, radius, growth, gap, (-b + root) / (2 * a));
}

// Test annulus boundaries and gap-edge crossings, including a ring that crosses between frames.
export function spectralWaveHits(x1: number, y1: number, x2: number, y2: number, radius1: number, radius2: number, gap: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const growth = radius2 - radius1;
  if (spectralContactAt(x1, y1, dx, dy, radius1, growth, gap, 0)
    || spectralContactAt(x1, y1, dx, dy, radius1, growth, gap, 1)) return true;
  for (let side = -1; side <= 1; side += 2) {
    const scale = 1 + side * SPECTRAL_HALF_WIDTH;
    if (spectralBoundaryContact(x1, y1, dx, dy, radius1, growth, gap, radius1 * scale + side * 20, growth * scale)) return true;
    const angle = gap + side * SPECTRAL_GAP / 2;
    const denominator = dx * Math.sin(angle) - dy * Math.cos(angle);
    if (denominator !== 0 && spectralContactAt(x1, y1, dx, dy, radius1, growth, gap,
      (y1 * Math.cos(angle) - x1 * Math.sin(angle)) / denominator)) return true;
  }
  return false;
}

export function bossCombatPhase(health: number, maxHealth: number): 0 | 1 | 2 {
  const ratio = health / maxHealth;
  return ratio <= 0.1 ? 2 : ratio <= 0.5 ? 1 : 0;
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
    turret: { primary: 'flak', secondary: null }, boss: { primary: 'bossFan', secondary: 'bossCannon' },
  },
  fortress: {
    scout: { primary: 'laser', secondary: null }, fighter: { primary: 'plasmaSpread', secondary: null },
    turret: { primary: 'doubleFlak', secondary: null }, boss: { primary: 'laserRing', secondary: 'tripleCannon' },
  },
  reactor: {
    scout: { primary: 'greenLaser', secondary: null }, fighter: { primary: 'greenLaser', secondary: null },
    turret: { primary: 'reactorPlasma', secondary: null }, boss: { primary: 'reactorFan', secondary: 'wideCannon' },
  },
};

export function hostileWeaponFor(kind: HostileWeaponKind): HostileWeapon {
  return hostileWeapons[kind];
}

export function enemyLoadoutFor(kind: EnemyKind, fleet: EnemyFleet = 'harbor'): EnemyLoadout {
  return enemyLoadouts[fleet][kind];
}

export function hostileShotAngle(weapon: HostileWeapon, aim: number, age: number, index: number): number {
  return weapon.pattern === 'radial' ? age / 120 + index * Math.PI * 2 / weapon.shots
    : aim + (index - (weapon.shots - 1) / 2) * weapon.spread;
}

export function enemyHorizontalOffset(kind: EnemyKind, fleet: EnemyFleet, age: number): number {
  if (kind === 'turret') return 0;
  if (kind === 'boss') return Math.sin(age / 90) * 190;
  if (kind === 'fighter' && fleet === 'fortress') return Math.asin(Math.sin(age / 35)) * 96 / Math.PI;
  return Math.sin(age / 40) * 28;
}

export function bossHoverOffset(fleet: EnemyFleet, age: number): number {
  return fleet === 'reactor' && age >= 180 ? Math.sin((age - 180) / 90) * 22 : 0;
}

export const defaultWeapons: Pick<Progress, 'primaryWeapon' | 'secondaryWeapon' | 'ownedWeapons'> = {
  primaryWeapon: 'plasma', secondaryWeapon: null, ownedWeapons: ['plasma'],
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
export function secondaryWeaponFor(kind: SecondaryWeaponKind): SecondaryWeapon { return secondaryWeapons[kind]; }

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
    damage: 6 + tier * 2, cooldown: 12 - tier, speed: kind === 'plasma' ? 17 : kind === 'kinetic' ? 20 : 24,
    barrels: tier >= 2 ? 3 : 2, sound: kind === 'laser' ? 'enemyLaser' : tier >= 2 ? 'triplePlasma' : 'plasma',
  };
}

export function enemyScalingFor(progress: Progress, elapsed: number, duration: number, kind: EnemyKind): EnemyScaling {
  const weapon = weaponFor(progress.weapon, progress.primaryWeapon);
  const base = weaponFor(0);
  const firepower = (weapon.damage * weapon.barrels / weapon.cooldown) / (base.damage * base.barrels / base.cooldown);
  const defense = (160 + progress.armor * 30 + progress.generator * 25) / 160;
  const approach = kind === 'boss' ? 0 : clamp(elapsed / Math.max(1, duration), 0, 1);
  return {
    healthMultiplier: Math.min(2.25, Math.sqrt(firepower)) * (1 + approach * 1.2),
    damageMultiplier: Math.min(1.5, Math.sqrt(defense)) * (1 + approach * 0.4),
    cooldownMultiplier: 1 / (1 + approach * 0.25),
  };
}

export function upgradePrice(tier: number): number {
  return 150 * (tier + 1);
}

export function purchase(progress: Progress, upgrade: Upgrade): Progress {
  const tier = progress[upgrade];
  const price = upgradePrice(tier);
  if (tier >= MAX_UPGRADE) throw new GameRuleError('maxUpgrade');
  if (progress.credits < price) throw new GameRuleError('insufficientCredits');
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
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : clamp(((cx - x1) * dx + (cy - y1) * dy) / lengthSquared, 0, 1);
  return (x1 + t * dx - cx) ** 2 + (y1 + t * dy - cy) ** 2 <= radius * radius;
}
