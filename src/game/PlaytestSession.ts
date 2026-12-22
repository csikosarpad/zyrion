import { newCampaignProgress } from '@/game/progression/CampaignProgress';
import { CORE_CONFIG } from '@/game/config/config';
import { demoLoadout } from '@/game/DemoPilot';
import { defaultWeapons, MAX_WEAPON_UPGRADE } from '@/game/rules';
import { difficultyIds, type Difficulty, type Level, type Progress, type RunCampaign } from '@/types/game-state';
import type { PlayerWeaponKind, PrimaryWeaponKind, SecondaryWeaponKind } from '@/types/weapon';

export interface PlaytestSession {
  level: Level;
  progress: Progress;
  campaign: RunCampaign;
}

export interface PlaytestLoadout {
  primaryTier: number;
  secondaryTier: number;
  armor: number;
  generator: number;
}

const demo = demoLoadout('cyan');
export const playtestPresets: Readonly<Record<'basic' | 'advanced', Readonly<PlaytestLoadout>>> = {
  basic: { primaryTier: 0, secondaryTier: 0, armor: 0, generator: 0 },
  advanced: {
    primaryTier: demo.weaponTiers.plasma, secondaryTier: demo.weaponTiers.energyWave,
    armor: demo.armor, generator: demo.generator,
  },
};

export function createPlaytestSession(level: Level, levels: readonly Level[], difficulty: Difficulty, loadout: PlaytestLoadout,
  primary: PrimaryWeaponKind, secondary: SecondaryWeaponKind | null, contentHash: string): PlaytestSession {
  if (!levels.some(item => item.id === level.id)) throw new Error('Playtest level is not in the campaign.');
  for (const [value, maximum] of [
    [loadout.primaryTier, MAX_WEAPON_UPGRADE], [loadout.secondaryTier, MAX_WEAPON_UPGRADE],
    [loadout.armor, CORE_CONFIG.upgrades.defenseLimit], [loadout.generator, CORE_CONFIG.upgrades.defenseLimit],
  ] as const) {
    if (!Number.isInteger(value) || value < 0 || value > maximum) throw new Error('Invalid playtest upgrade.');
  }
  const maxLevel = Math.max(CORE_CONFIG.progression.calibrationUnlockLevel, ...levels.map(item => item.id));
  const campaignProgress = newCampaignProgress({ unlockedLevel: maxLevel, completedLevels: [], rewardClaims: {} });
  campaignProgress.unlockedDifficulties = [...difficultyIds];
  campaignProgress.difficulties[difficulty].unlockedLevel = maxLevel;
  const base = demoLoadout('cyan');
  const ownedWeapons: PlayerWeaponKind[] = ['plasma'];
  if (primary !== 'plasma') ownedWeapons.push(primary);
  if (secondary) ownedWeapons.push(secondary);
  const weaponTiers = { ...defaultWeapons.weaponTiers, [primary]: loadout.primaryTier };
  if (secondary) weaponTiers[secondary] = loadout.secondaryTier;
  const progress: Progress = {
    ...base, campaignProgress, primaryWeapon: primary, secondaryWeapon: secondary, ownedWeapons, weaponTiers,
    armor: loadout.armor, generator: loadout.generator,
  };
  return { level, progress, campaign: { difficulty, levelIds: levels.map(item => item.id), contentHash } };
}
