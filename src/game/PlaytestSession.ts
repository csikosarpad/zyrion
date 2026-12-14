import { newCampaignProgress } from '@/game/CampaignProgress';
import { CORE_CONFIG } from '@/game/config/config';
import { demoLoadout } from '@/game/DemoPilot';
import { defaultWeapons } from '@/game/rules';
import { difficultyIds, type Difficulty, type Level, type Progress, type RunCampaign } from '@/types/game-state';
import type { PlayerWeaponKind, PrimaryWeaponKind, SecondaryWeaponKind } from '@/types/weapon';

export interface PlaytestSession {
  level: Level;
  progress: Progress;
  campaign: RunCampaign;
}

export function createPlaytestSession(level: Level, levels: readonly Level[], difficulty: Difficulty, advanced: boolean,
  primary: PrimaryWeaponKind, secondary: SecondaryWeaponKind | null, contentHash: string): PlaytestSession {
  if (!levels.some(item => item.id === level.id)) throw new Error('Playtest level is not in the campaign.');
  const maxLevel = Math.max(CORE_CONFIG.progression.calibrationUnlockLevel, ...levels.map(item => item.id));
  const campaignProgress = newCampaignProgress({ unlockedLevel: maxLevel, completedLevels: [], rewardClaims: {} });
  campaignProgress.unlockedDifficulties = [...difficultyIds];
  campaignProgress.difficulties[difficulty].unlockedLevel = maxLevel;
  const base = demoLoadout('cyan');
  const ownedWeapons: PlayerWeaponKind[] = ['plasma'];
  if (primary !== 'plasma') ownedWeapons.push(primary);
  if (secondary) ownedWeapons.push(secondary);
  const weaponTiers = { ...defaultWeapons.weaponTiers, [primary]: advanced ? 5 : 0 };
  if (secondary) weaponTiers[secondary] = advanced ? 3 : 0;
  const progress: Progress = {
    ...base, campaignProgress, primaryWeapon: primary, secondaryWeapon: secondary, ownedWeapons, weaponTiers,
    armor: advanced ? base.armor : 0, generator: advanced ? base.generator : 0,
  };
  return { level, progress, campaign: { difficulty, levelIds: levels.map(item => item.id), contentHash } };
}
