import type { RunPhase } from '@/types/game-state';

export class RunLifecycle {
  private currentPhase: RunPhase = 'waves';
  private isPaused = false;
  private _elapsed = 0;
  private _outroElapsed = 0;
  private outroBurstCooldown = 0;
  private _outroWon = false;

  get phase(): RunPhase { return this.currentPhase; }
  get paused(): boolean { return this.isPaused; }
  get elapsed(): number { return this._elapsed; }
  get outroElapsed(): number { return this._outroElapsed; }
  get outroWon(): boolean { return this._outroWon; }
  get isOutro(): boolean { return this.currentPhase === 'outro'; }
  get isEnded(): boolean { return this.currentPhase === 'won' || this.currentPhase === 'lost'; }

  setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  togglePause(): void {
    this.isPaused = !this.isPaused;
  }

  advance(seconds: number): void {
    if (this.isPaused || this.isEnded) return;
    this._elapsed += seconds;
  }

  beginBoss(): boolean {
    if (this.currentPhase !== 'waves') return false;
    this.currentPhase = 'boss';
    return true;
  }

  beginOutro(won: boolean): boolean {
    if (this.isOutro || this.isEnded) return false;
    this.currentPhase = 'outro';
    this._outroWon = won;
    this._outroElapsed = 0;
    this.outroBurstCooldown = 8;
    return true;
  }

  advanceOutro(deltaTime: number): boolean {
    if (!this.isOutro || this.isPaused) return false;
    this._outroElapsed += deltaTime;
    this.outroBurstCooldown -= deltaTime;
    if (this._outroElapsed >= 108 || this.outroBurstCooldown > 0) return false;
    this.outroBurstCooldown = 8;
    return true;
  }

  finish(won: boolean): boolean {
    if (this.isEnded) return false;
    this.currentPhase = won ? 'won' : 'lost';
    return true;
  }
}
