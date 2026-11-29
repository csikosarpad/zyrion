import { Container, Graphics, Rectangle, Sprite, type Renderer, type Texture } from 'pixi.js';
import { Pool } from './Pool';
import { HEIGHT, SPECTRAL_DAMAGE, SPECTRAL_GAP, SPECTRAL_SPEED, SPECTRAL_WARNING, spectralWaveHits, WIDTH } from './rules';

interface Wave {
  active: boolean;
  age: number;
  hit: boolean;
  damage: number;
  sprite: Sprite;
}

export class SpectralWaves extends Container {
  private pool: Pool<Wave>;
  private texture: Texture;

  constructor(renderer: Renderer) {
    super();
    const art = new Graphics();
    const colors = [0xff5577, 0xffa455, 0xffed77, 0x77ff99, 0x66eeff, 0x7777ff, 0xdd77ff];
    const start = SPECTRAL_GAP / 2;
    const length = Math.PI * 2 - SPECTRAL_GAP;
    for (let i = 0; i < 56; i++) {
      const angle = start + length * i / 56;
      const end = start + length * (i + 1) / 56;
      const color = colors[Math.floor(i / 8)]!;
      art.moveTo(Math.cos(angle) * 256, Math.sin(angle) * 256).arc(0, 0, 256, angle, end)
        .stroke({ color, width: 20, alpha: 0.18 });
      art.moveTo(Math.cos(angle) * 256, Math.sin(angle) * 256).arc(0, 0, 256, angle, end)
        .stroke({ color, width: 8 });
      art.moveTo(Math.cos(angle) * 256, Math.sin(angle) * 256).arc(0, 0, 256, angle, end)
        .stroke({ color: 0xffffff, width: 2, alpha: 0.7 });
    }
    this.texture = renderer.generateTexture({ target: art, frame: new Rectangle(-272, -272, 544, 544) });
    art.destroy();
    this.pool = new Pool(4, () => {
      const sprite = new Sprite(this.texture);
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add';
      sprite.visible = false;
      this.addChild(sprite);
      return { active: false, age: 0, hit: false, damage: 0, sprite };
    });
  }

  launch(x: number, y: number, multiplier: number): void {
    const wave = this.pool.acquire();
    if (!wave) throw new Error('Spectral wave pool exhausted');
    wave.age = 0;
    wave.hit = false;
    wave.damage = SPECTRAL_DAMAGE * multiplier;
    wave.sprite.position.set(x, y);
    wave.sprite.rotation = Math.atan2(HEIGHT / 2 - y, WIDTH / 2 - x);
    wave.sprite.scale.set(100 / 256);
    wave.sprite.alpha = 0.25;
    wave.sprite.visible = true;
  }

  update(dt: number, previousX: number, previousY: number, x: number, y: number): number {
    let damage = 0;
    for (const wave of this.pool.items) {
      if (!wave.active) continue;
      const age = wave.age;
      wave.age += dt;
      if (wave.age < SPECTRAL_WARNING) {
        wave.sprite.alpha = 0.25 + 0.2 * wave.age / SPECTRAL_WARNING;
        continue;
      }
      const radius = (wave.age - SPECTRAL_WARNING) * SPECTRAL_SPEED;
      wave.sprite.scale.set(Math.max(0.001, radius / 256));
      wave.sprite.alpha = 0.85;
      const start = dt > 0 ? Math.max(0, SPECTRAL_WARNING - age) / dt : 0;
      if (!wave.hit && spectralWaveHits(
        previousX + (x - previousX) * start - wave.sprite.x, previousY + (y - previousY) * start - wave.sprite.y,
        x - wave.sprite.x, y - wave.sprite.y, Math.max(0, age - SPECTRAL_WARNING) * SPECTRAL_SPEED, radius, wave.sprite.rotation,
      )) {
        wave.hit = true;
        damage += wave.damage;
      }
      if (radius > 1600) {
        wave.active = false;
        wave.sprite.visible = false;
      }
    }
    return damage;
  }

  clear(): void {
    for (const wave of this.pool.items) {
      wave.active = false;
      wave.hit = false;
      wave.sprite.visible = false;
    }
  }

  dispose(): void {
    this.texture.destroy(true);
  }
}
