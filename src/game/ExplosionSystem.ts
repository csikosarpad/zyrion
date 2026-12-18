import { Container, Sprite, type Texture } from 'pixi.js';
import type { ExplosionKind, ExplosionState } from '@/types/game-state';
import { Pool } from '@/game/shared/Pool';
import { clamp, EXPLOSION_FRAME_TIME, TERRAIN_SCROLL_SPEED } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';

interface Explosion extends ExplosionState {
  sprite: Sprite;
}

export class ExplosionSystem {
  private readonly pool: Pool<Explosion>;

  constructor(private readonly frames: Partial<Record<ExplosionKind, readonly Texture[]>>, layer: Container) {
    const firstFrame = frames.ship?.[0];
    if (!firstFrame) throw new Error('Missing ship explosion sprite.');
    this.pool = new Pool(CORE_CONFIG.pools.explosions, () => {
      const sprite = new Sprite(firstFrame);
      sprite.anchor.set(0.5);
      sprite.visible = false;
      layer.addChild(sprite);
      return { active: false, age: 0, size: 1, kind: 'ship', ground: false, sprite };
    }, 'explosions');
  }

  spawn(x: number, y: number, size = 1, kind: ExplosionKind = 'ship', ground = false): void {
    const explosion = this.pool.acquire();
    if (!explosion) return;
    explosion.age = 0;
    explosion.size = size;
    explosion.kind = kind;
    explosion.ground = ground;
    const texture = this.frames[kind]?.[0];
    if (!texture) throw new Error('Missing explosion sprite.');
    explosion.sprite.texture = texture;
    explosion.sprite.position.set(x, y);
    explosion.sprite.scale.set(size * 0.5);
    explosion.sprite.alpha = 1;
    explosion.sprite.visible = true;
  }

  update(dt: number): void {
    for (const explosion of this.pool.items) {
      if (!explosion.active) continue;
      explosion.age += dt;
      const frames = this.frames[explosion.kind];
      if (!frames) throw new Error(`Explosion sprite was not loaded: ${explosion.kind}`);
      const texture = frames[Math.floor(explosion.age / EXPLOSION_FRAME_TIME)];
      if (!texture) { explosion.active = false; explosion.sprite.visible = false; continue; }
      explosion.sprite.texture = texture;
      const fade = clamp((frames.length * EXPLOSION_FRAME_TIME - explosion.age)
        / ((frames.length - 4) * EXPLOSION_FRAME_TIME), 0, 1);
      explosion.sprite.alpha = fade * fade;
      if (explosion.ground) explosion.sprite.y += TERRAIN_SCROLL_SPEED * dt;
    }
  }
}
