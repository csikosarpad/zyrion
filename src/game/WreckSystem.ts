import { Container, Sprite } from 'pixi.js';
import type { PaintedSprite } from '@/game/assets/SpriteAssets';
import { Pool } from '@/game/shared/Pool';
import { HEIGHT, TERRAIN_SCROLL_SPEED } from '@/game/rules';

interface Wreck {
  active: boolean;
  sprite: Sprite;
  paint: Sprite;
}

export class WreckSystem {
  private readonly pool: Pool<Wreck>;

  constructor(capacity: number, appearance: PaintedSprite, accent: number, layer: Container) {
    this.pool = new Pool(capacity, () => {
      const sprite = new Sprite(appearance.body);
      const paint = new Sprite(appearance.mask);
      for (const visual of [sprite, paint]) {
        visual.anchor.set(0.5);
        visual.visible = false;
      }
      paint.tint = accent;
      layer.addChild(sprite, paint);
      return { active: false, sprite, paint };
    }, 'wrecks');
  }

  spawn(x: number, y: number, appearance: PaintedSprite, width: number, height: number, rotation = 0): void {
    const wreck = this.pool.acquire();
    if (!wreck) return;
    wreck.sprite.texture = appearance.body;
    wreck.paint.texture = appearance.mask;
    wreck.sprite.position.set(x, y);
    wreck.sprite.scale.set(Math.min(width / appearance.body.orig.width, height / appearance.body.orig.height));
    wreck.sprite.rotation = rotation;
    wreck.sprite.visible = true;
    wreck.paint.position.copyFrom(wreck.sprite.position);
    wreck.paint.scale.copyFrom(wreck.sprite.scale);
    wreck.paint.rotation = rotation;
    wreck.paint.visible = true;
  }

  update(dt: number): void {
    for (const wreck of this.pool.items) {
      if (!wreck.active) continue;
      wreck.sprite.y += TERRAIN_SCROLL_SPEED * dt;
      wreck.paint.y = wreck.sprite.y;
      if (wreck.sprite.y > HEIGHT + Math.max(wreck.sprite.width, wreck.sprite.height) / 2) {
        wreck.active = false;
        wreck.sprite.visible = false;
        wreck.paint.visible = false;
      }
    }
  }
}
