import { Container, Graphics } from 'pixi.js';
import { CORE_CONFIG } from '@/game/config/config';
import { Pool } from '@/game/shared/Pool';

interface Warning {
  active: boolean;
  remaining: number;
  x: number;
  id: string;
  visual: Graphics;
}

export class AmbushWarnings extends Container {
  private readonly pool = new Pool(CORE_CONFIG.pools.enemies, (): Warning => {
    const visual = new Graphics()
      .poly([-24, 0, 0, -30, 24, 0]).fill({ color: 0xff5038, alpha: 0.6 })
      .poly([-24, 0, 0, -30, 24, 0]).stroke({ color: 0xffd0a0, width: 3 });
    visual.visible = false;
    this.addChild(visual);
    return { active: false, remaining: 0, x: 0, id: '', visual };
  }, 'ambushWarnings');

  schedule(x: number, id: string): void {
    const warning = this.pool.acquire();
    if (!warning) return;
    warning.remaining = 0.8 * CORE_CONFIG.timing.framesPerSecond;
    warning.x = x;
    warning.id = id;
    warning.visual.position.set(x, CORE_CONFIG.viewport.height - 105);
    warning.visual.alpha = 1;
    warning.visual.visible = true;
  }

  update(dt: number, spawn: (x: number, id: string) => void): void {
    for (const warning of this.pool.items) {
      if (!warning.active) continue;
      warning.remaining -= dt;
      if (warning.remaining <= 0) {
        warning.active = false;
        warning.visual.visible = false;
        spawn(warning.x, warning.id);
      } else {
        warning.visual.alpha = 0.5 + 0.5 * Math.abs(Math.sin(warning.remaining * 0.2));
      }
    }
  }

  clear(): void {
    for (const warning of this.pool.items) {
      warning.active = false;
      warning.visual.visible = false;
    }
  }
}
