import { Container, Graphics } from 'pixi.js';
import { Pool } from '@/game/shared/Pool';

const DURATION = 36;
const FADE_DURATION = 18;

interface BlockEffect {
  active: boolean;
  age: number;
  speed: number;
  visual: Graphics;
}

export class BlockEffects {
  private readonly pool: Pool<BlockEffect>;

  constructor(layer: Container) {
    this.pool = new Pool(16, () => {
      const visual = new Graphics()
        .poly([-35, -28, -48, -12, -48, 12, -35, 28], false)
        .poly([35, -28, 48, -12, 48, 12, 35, 28], false)
        .stroke({ color: 0x209dff, alpha: 0.8, width: 9, cap: 'round', join: 'round' })
        .poly([-35, -28, -48, -12, -48, 12, -35, 28], false)
        .poly([35, -28, 48, -12, 48, 12, 35, 28], false)
        .stroke({ color: 0xb9f7ff, width: 3, cap: 'round', join: 'round' });
      visual.blendMode = 'add';
      visual.visible = false;
      layer.addChild(visual);
      return { active: false, age: 0, speed: 0, visual };
    }, 'block effects');
  }

  spawn(x: number, y: number, speed: number): void {
    const effect = this.pool.acquire();
    if (!effect) return;
    effect.age = 0;
    effect.speed = speed;
    effect.visual.position.set(x, y);
    effect.visual.alpha = 1;
    effect.visual.visible = true;
  }

  update(dt: number): void {
    for (const effect of this.pool.items) {
      if (!effect.active) continue;
      effect.age += dt;
      effect.visual.y += effect.speed * dt;
      effect.visual.alpha = Math.max(0, Math.min(1, (DURATION - effect.age) / FADE_DURATION));
      if (effect.age >= DURATION) {
        effect.active = false;
        effect.visual.visible = false;
      }
    }
  }

  clear(): void {
    for (const effect of this.pool.items) {
      effect.active = false;
      effect.visual.visible = false;
    }
  }
}
