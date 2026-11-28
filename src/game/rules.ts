import type { DefenseState, EnergyGateWave, Progress, Upgrade } from '../types/game-state.ts';
import type { EnemyLoadout, HostileWeapon, HostileWeaponKind, Weapon } from '../types/weapon.ts';
import type { EnemyKind, EnemyScaling } from '../types/enemy.ts';
import { GameRuleError } from '../i18n.ts';

export const WIDTH = 720;
export const HEIGHT = 1280;
export const MAX_UPGRADE = 4;
export const TERRAIN_SCROLL_SPEED = 2.2;
export const GATE_DAMAGE_PER_SECOND = 90;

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
  laser: { projectile: 'laser', damage: 12, cooldown: 150, speed: 4.5, shots: 1, spread: 0, sound: 'enemyLaser' },
  plasma: { projectile: 'plasma', damage: 16, cooldown: 180, speed: 3.6, shots: 1, spread: 0, sound: 'enemyPlasma' },
  bossFan: { projectile: 'laser', damage: 18, cooldown: 65, speed: 4.5, shots: 5, spread: 0.22, sound: 'bossLaser' },
  bossCannon: { projectile: 'heavyPlasma', damage: 24, cooldown: 140, speed: 3.2, shots: 2, spread: 0.18, sound: 'bossCannon' },
  flak: { projectile: 'flak', damage: 14, cooldown: 120, speed: 3.8, shots: 1, spread: 0, sound: 'turretCannon' },
};
const enemyLoadouts: Record<EnemyKind, EnemyLoadout> = {
  scout: { primary: 'laser', secondary: null },
  fighter: { primary: 'plasma', secondary: null },
  turret: { primary: 'flak', secondary: null },
  boss: { primary: 'bossFan', secondary: 'bossCannon' },
};

export function hostileWeaponFor(kind: HostileWeaponKind): HostileWeapon {
  return hostileWeapons[kind];
}

export function enemyLoadoutFor(kind: EnemyKind): EnemyLoadout {
  return enemyLoadouts[kind];
}

export function weaponFor(tier: number): Weapon {
  return {
    damage: 6 + tier * 2, cooldown: 12 - tier, speed: 17,
    barrels: tier >= 2 ? 3 : 2, sound: tier >= 2 ? 'triplePlasma' : 'plasma',
  };
}

export function enemyScalingFor(progress: Progress, elapsed: number, duration: number, kind: EnemyKind): EnemyScaling {
  const weapon = weaponFor(progress.weapon);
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
