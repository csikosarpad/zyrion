import { CORE_CONFIG } from '@/game/config/config';
import type { RewardRulesSnapshot } from '@/types/game-state';

export function rewardRulesSnapshot(): RewardRulesSnapshot {
  const { profiles } = CORE_CONFIG.enemies;
  const { difficulties, progression } = CORE_CONFIG;
  return {
    version: 2,
    algorithm: 'scaled-floor-then-repeat-floor',
    completedRewards: 'none',
    baseRewards: {
      scout: profiles.scout.reward,
      fighter: profiles.fighter.reward,
      heavy: profiles.heavy.reward,
      bomber: profiles.bomber.reward,
      raider: profiles.raider.reward,
      backstabber: profiles.backstabber.reward,
      hook: profiles.hook.reward,
      turret: profiles.turret.reward,
      boss: profiles.boss.reward,
      gate: CORE_CONFIG.gates.reward,
    },
    difficultyPercent: {
      easy: difficulties.easy.rewardPercent,
      normal: difficulties.normal.rewardPercent,
      hard: difficulties.hard.rewardPercent,
      nightmare: difficulties.nightmare.rewardPercent,
    },
    repeatCreditPercent: progression.repeatCreditPercent,
    repeatXpPercent: progression.repeatXpPercent,
  };
}

export function serializeRewardRules(rules: RewardRulesSnapshot): string {
  return `${JSON.stringify(rules)}\n`;
}
