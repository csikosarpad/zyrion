import { gateRewardId, waveRewardId } from '@/game/progression/RunRewards';
import type { Level, RunDefeatStats } from '@/types/game-state';

export class RunDefeats {
  private readonly scheduled = new Set<string>();
  private readonly defeated = new Set<string>();

  constructor(level: Level) {
    this.addTarget('boss');
    for (const wave of level.waves) {
      for (let slot = 0; slot < wave.count; slot++) this.addTarget(waveRewardId(wave, slot));
    }
    for (const gate of level.gates) this.addTarget(gateRewardId(gate));
  }

  private addTarget(id: string): void {
    if (this.scheduled.has(id)) throw new Error(`Duplicate scheduled target: ${id}`);
    this.scheduled.add(id);
  }

  record(id: string): void {
    if (!this.scheduled.has(id)) throw new Error(`Unknown scheduled target: ${id}`);
    if (this.defeated.has(id)) throw new Error(`Duplicate defeated target: ${id}`);
    this.defeated.add(id);
  }

  stats(): RunDefeatStats {
    return { defeated: this.defeated.size, total: this.scheduled.size };
  }
}
