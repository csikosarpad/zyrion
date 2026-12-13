import type { EnergyGateWave, Progress, RewardClaimSet, RunCampaign, RunEarnings, Wave } from '@/types/game-state';
import { CORE_CONFIG } from '@/game/config/config';
import { assertPlayable } from '@/game/CampaignProgress';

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
  private readonly rewardPercent: number;
  private credits = 0;
  private xp = 0;

  constructor(level: number, progress: Progress, run: RunCampaign) {
    assertPlayable(progress.campaignProgress, run, level);
    const difficulty = progress.campaignProgress.difficulties[run.difficulty];
    this.completed = difficulty.completedLevels.includes(level);
    this.claims = { ...difficulty.rewardClaims[level] };
    this.rewardPercent = CORE_CONFIG.difficulties[run.difficulty].rewardPercent;
  }

  award(id: string, value: number): Pick<RunEarnings, 'credits' | 'xp'> {
    if (this.seen.has(id)) throw new Error(`Duplicate run reward: ${id}`);
    this.seen.add(id);
    if (!this.completed) {
      const previous = this.claims[id];
      const reward = this.rewardPercent === 100 ? value : Math.floor(value * this.rewardPercent / 100);
      this.credits += previous === undefined ? reward : Math.floor(reward * CORE_CONFIG.progression.repeatCreditPercent / 100);
      this.xp += previous === undefined ? reward : Math.floor(reward * CORE_CONFIG.progression.repeatXpPercent / 100);
      if (previous === undefined) this.claims[id] = 1;
    }
    return { credits: this.credits, xp: this.xp };
  }

  earnings(): RunEarnings {
    return { credits: this.credits, xp: this.xp, claims: { ...this.claims } };
  }
}
