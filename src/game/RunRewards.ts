import type { EnergyGateWave, Progress, RewardClaimSet, RunEarnings, Wave } from '@/types/game-state';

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
  private credits = 0;
  private xp = 0;

  constructor(level: number, progress: Progress) {
    this.completed = progress.completedLevels.includes(level);
    this.claims = { ...progress.rewardClaims[level] };
  }

  award(id: string, value: number): void {
    if (this.seen.has(id)) throw new Error(`Duplicate run reward: ${id}`);
    this.seen.add(id);
    this.xp += value;
    if (this.completed) return;
    const previous = this.claims[id] ?? 0;
    if (previous === 2) return;
    this.credits += previous === 0 ? value : Math.floor(value * 0.75);
    this.claims[id] = previous === 0 ? 1 : 2;
  }

  earnings(): RunEarnings {
    return { credits: this.credits, xp: this.xp, claims: { ...this.claims } };
  }
}
