import type { Progress, Upgrade } from '../types/game-state.ts';
import type { Weapon } from '../types/weapon.ts';
import { GameRuleError } from '../i18n.ts';

export const WIDTH = 720;
export const HEIGHT = 1280;
export const MAX_UPGRADE = 4;

export function weaponFor(tier: number): Weapon {
  return {
    damage: 6 + tier * 2, cooldown: 12 - tier, speed: 17,
    barrels: tier >= 2 ? 3 : 2, sound: tier >= 2 ? 'triplePlasma' : 'plasma',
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
