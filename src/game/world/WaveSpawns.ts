import { CORE_CONFIG } from '@/game/config/config';
import { enemyProfileFor, WIDTH } from '@/game/rules';
import type { SpawnZone, Wave } from '@/types/game-state';

const SPAWN_GAP = 12;

export function zonedWaveBounds(kind: Wave['kind'], count: number, zone: SpawnZone): { min: number; max: number; step: number } {
  const width = enemyProfileFor(kind).width;
  const margin = kind === 'turret' ? CORE_CONFIG.enemies.spawn.turretMargin : CORE_CONFIG.enemies.spawn.normalMargin;
  const start = zone === 'center' ? WIDTH / 3 : zone === 'right' ? 2 * WIDTH / 3 : 0;
  const end = zone === 'left' ? WIDTH / 3 : zone === 'center' ? 2 * WIDTH / 3 : WIDTH;
  const step = width + SPAWN_GAP;
  const span = (count - 1) * step;
  return {
    min: Math.max(start + width / 2, margin),
    max: Math.min(end - width / 2 - span, WIDTH - margin - span),
    step,
  };
}

export class WaveSpawns {
  private state: number;

  constructor(seed = Math.floor(Math.random() * 0x100000000)) {
    this.state = seed >>> 0;
  }

  forEach(wave: Wave, spawn: (x: number, index: number) => void): void {
    if (!wave.zone) {
      const margin = wave.kind === 'turret' ? CORE_CONFIG.enemies.spawn.turretMargin : CORE_CONFIG.enemies.spawn.normalMargin;
      for (let i = 0; i < wave.count; i++) {
        spawn(margin + i * (WIDTH - margin * 2) / Math.max(1, wave.count - 1), i);
      }
      return;
    }

    const { min, max, step } = zonedWaveBounds(wave.kind, wave.count, wave.zone);
    if (max <= min) throw new Error(`Wave does not fit spawn zone ${wave.zone} with room for random placement.`);
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    const random = ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
    const x = min + random * (max - min);
    for (let i = 0; i < wave.count; i++) spawn(x + i * step, i);
  }
}
