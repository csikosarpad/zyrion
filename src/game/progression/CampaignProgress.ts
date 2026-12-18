import { difficultyIds, type CampaignProgress, type Difficulty, type DifficultyProgress, type RunCampaign } from '@/types/game-state';
import { GameRuleError } from '@/i18n';

const enabledDifficulties: readonly Difficulty[] = ['easy', 'normal', 'hard', 'nightmare'];

export function difficultyAvailability(campaign: CampaignProgress, difficulty: Difficulty): 'ready' | 'locked' | 'pending' {
  if (!campaign.unlockedDifficulties.includes(difficulty)) return 'locked';
  return enabledDifficulties.includes(difficulty) ? 'ready' : 'pending';
}

export function levelRewardEligibility(progress: DifficultyProgress, level: number): 'full' | 'partial' | 'none' {
  if (progress.completedLevels.includes(level)) return 'none';
  return Object.keys(progress.rewardClaims[level] ?? {}).length > 0 ? 'partial' : 'full';
}

export function defaultLevelId(progress: DifficultyProgress, levelIds: readonly number[]): number {
  const available = levelIds.filter(id => id <= progress.unlockedLevel);
  if (available.length === 0) throw new GameRuleError('invalidLevel');
  const unfinished = available.filter(id => !progress.completedLevels.includes(id));
  return Math.max(...(unfinished.length ? unfinished : available));
}

export function newDifficultyProgress(): DifficultyProgress {
  return { rewardClaims: {}, unlockedLevel: 1, completedLevels: [] };
}

export function newCampaignProgress(easy = newDifficultyProgress()): CampaignProgress {
  return {
    version: 1,
    unlockedDifficulties: ['easy'],
    difficulties: { easy, normal: newDifficultyProgress(), hard: newDifficultyProgress(), nightmare: newDifficultyProgress() },
  };
}

export function assertPlayable(campaign: CampaignProgress, run: RunCampaign, level: number): void {
  if (!campaign.unlockedDifficulties.includes(run.difficulty)
    || run.levelIds.length === 0 || !run.levelIds.includes(level)
    || level > campaign.difficulties[run.difficulty].unlockedLevel) {
    throw new GameRuleError('invalidLevel');
  }
}

export function unlockCompletedDifficulties(campaign: CampaignProgress, levelIds: readonly number[]): CampaignProgress {
  if (levelIds.length === 0) throw new GameRuleError('invalidLevel');
  const unlocked = [...campaign.unlockedDifficulties];
  while (unlocked.length < difficultyIds.length) {
    const current = unlocked[unlocked.length - 1]!;
    if (!levelIds.every(id => campaign.difficulties[current].completedLevels.includes(id))) break;
    unlocked.push(difficultyIds[unlocked.length]!);
  }
  return unlocked.length === campaign.unlockedDifficulties.length
    ? campaign : { ...campaign, unlockedDifficulties: unlocked };
}

export function isRewardClaims(value: unknown): value is DifficultyProgress['rewardClaims'] {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.entries(value).every(([level, claims]) =>
      /^[1-9]\d*$/.test(level) && Number.isSafeInteger(Number(level))
      && typeof claims === 'object' && claims !== null && !Array.isArray(claims)
      && Object.entries(claims).every(([id, count]) =>
        /^(boss|enemy:[a-zA-Z0-9_-]{1,48}:\d+|gate:[a-zA-Z0-9_-]{1,48})$/.test(id)
        && (count === 1 || count === 2)));
}

export function isCompletedLevels(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(level => Number.isSafeInteger(level) && level >= 1)
    && new Set(value).size === value.length;
}

function hasKeys(value: object, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function isDifficultyProgress(value: unknown): value is DifficultyProgress {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && hasKeys(value, ['rewardClaims', 'unlockedLevel', 'completedLevels'])
    && 'rewardClaims' in value && isRewardClaims(value.rewardClaims)
    && 'unlockedLevel' in value && Number.isSafeInteger(value.unlockedLevel) && Number(value.unlockedLevel) >= 1
    && 'completedLevels' in value && isCompletedLevels(value.completedLevels);
}

export function isCampaignProgress(value: unknown): value is CampaignProgress {
  if (typeof value !== 'object' || value === null || Array.isArray(value)
    || !hasKeys(value, ['version', 'unlockedDifficulties', 'difficulties'])
    || !('version' in value) || value.version !== 1
    || !('unlockedDifficulties' in value) || !Array.isArray(value.unlockedDifficulties)
    || value.unlockedDifficulties.length < 1 || value.unlockedDifficulties.length > difficultyIds.length
    || !value.unlockedDifficulties.every((difficulty: unknown, index: number) => difficulty === difficultyIds[index])
    || !('difficulties' in value) || typeof value.difficulties !== 'object'
    || value.difficulties === null || Array.isArray(value.difficulties)
    || !hasKeys(value.difficulties, difficultyIds)) return false;
  const difficulties = value.difficulties;
  return difficultyIds.every(id => isDifficultyProgress(Reflect.get(difficulties, id)));
}
