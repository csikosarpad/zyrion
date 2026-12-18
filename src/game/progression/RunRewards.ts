import type { EnergyGateWave, Progress, RewardClaimSet, RewardRulesSnapshot, RunCampaign, RunEarnings, RunRewardEvidence, Wave } from '@/types/game-state';
import { assertPlayable } from '@/game/progression/CampaignProgress';
import { rewardRulesSnapshot } from '@/game/progression/RewardRules';

export function waveRewardId(wave: Wave, slot: number): string {
  if (!wave.id) throw new Error('Missing wave reward identity');
  return `enemy:${wave.id}:${slot}`;
}

export function gateRewardId(gate: EnergyGateWave | undefined): string {
  if (!gate?.id) throw new Error('Missing gate reward identity');
  return `gate:${gate.id}`;
}

export class RunRewards {
  private readonly completed: boolean;
  private readonly seen = new Set<string>();
  private readonly claims: RewardClaimSet;
  private readonly rules: RewardRulesSnapshot;
  private readonly difficulty: RunCampaign['difficulty'];
  private credits = 0;
  private xp = 0;

  constructor(level: number, progress: Progress, run: RunCampaign) {
    assertPlayable(progress.campaignProgress, run, level);
    const difficulty = progress.campaignProgress.difficulties[run.difficulty];
    this.completed = difficulty.completedLevels.includes(level);
    this.claims = { ...difficulty.rewardClaims[level] };
    this.rules = rewardRulesSnapshot();
    this.difficulty = run.difficulty;
  }

  award(id: string, value: number): Pick<RunEarnings, 'credits' | 'xp'> {
    if (this.seen.has(id)) throw new Error(`Duplicate run reward: ${id}`);
    this.seen.add(id);
    if (!this.completed) {
      const previous = this.claims[id];
      const percent = this.rules.difficultyPercent[this.difficulty];
      const reward = percent === 100 ? value : Math.floor(value * percent / 100);
      this.credits += previous === undefined ? reward : Math.floor(reward * this.rules.repeatCreditPercent / 100);
      this.xp += previous === undefined ? reward : Math.floor(reward * this.rules.repeatXpPercent / 100);
      if (previous === undefined) this.claims[id] = 1;
    }
    return { credits: this.credits, xp: this.xp };
  }

  earnings(): RunEarnings {
    return { credits: this.credits, xp: this.xp, claims: { ...this.claims } };
  }

  evidence(): RunRewardEvidence {
    return {
      rules: {
        ...this.rules,
        baseRewards: { ...this.rules.baseRewards },
        difficultyPercent: { ...this.rules.difficultyPercent },
      },
      defeatedTargets: [...this.seen],
    };
  }
}
