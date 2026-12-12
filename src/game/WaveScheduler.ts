import type { Wave } from '@/types/game-state';

export class WaveScheduler {
  private nextWave = 0;

  advance(waves: readonly Wave[], elapsed: number, onDue: (wave: Wave) => void): void {
    while (this.nextWave < waves.length) {
      const wave = waves[this.nextWave];
      if (!wave || wave.at > elapsed) break;
      onDue(wave);
      this.nextWave++;
    }
  }
}
