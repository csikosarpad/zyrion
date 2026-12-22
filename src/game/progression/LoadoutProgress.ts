import type { Progress, RunCampaign, Upgrade } from '@/types/game-state';
import { isPlayerWeapon, isPrimaryWeapon, type PlayerWeaponKind } from '@/types/weapon';
import { GameRuleError } from '@/i18n';
import { CORE_CONFIG } from '@/game/config/config';
import { assertPlayable, unlockCompletedDifficulties } from '@/game/progression/CampaignProgress';

export const MAX_UPGRADE = CORE_CONFIG.upgrades.defenseLimit;
export const MAX_WEAPON_UPGRADE = CORE_CONFIG.upgrades.weaponLimitByDifficulty.nightmare;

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
