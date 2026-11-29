import { Container, Graphics, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';
import { Pool } from './Pool';
import { clamp, SPECTRAL_DAMAGE, SPECTRAL_SPEED, SPECTRAL_WARNING, spectralWaveHits } from './rules';

interface Spark {
  sprite: Sprite;
  directionX: number;
  directionY: number;
  drift: number;
  size: number;
}

interface Wave {
  active: boolean;
  age: number;
  hit: boolean;
  damage: number;
  sprite: Sprite;
  sparks: Spark[];
}

export class SpectralWaves extends Container {
  private pool: Pool<Wave>;
  private texture: Texture;

  constructor(renderer: Renderer) {
    super();
    const art = new Graphics();
    art.circle(0, 0, 256).stroke({ color: 0x5577ff, width: 40, alpha: 0.08 })
      .circle(0, 0, 256).stroke({ color: 0x55ddff, width: 24, alpha: 0.22 })
      .circle(0, 0, 256).stroke({ color: 0x99eeff, width: 8 })
      .circle(0, 0, 256).stroke({ color: 0xffffff, width: 3 });
    this.texture = renderer.generateTexture({ target: art, frame: new Rectangle(-280, -280, 560, 560) });
    art.destroy();
    this.pool = new Pool(4, () => {
      const sprite = new Sprite(this.texture);
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add';
      sprite.visible = false;
      this.addChild(sprite);
      const sparks = Array.from({ length: 96 }, (_, index) => {
        const spark = new Sprite(Texture.WHITE);
        spark.anchor.set(0.5);
        spark.blendMode = 'add';
        spark.tint = index % 3 === 0 ? 0xffffff : 0x77ddff;
        spark.visible = false;
        this.addChild(spark);
        return { sprite: spark, directionX: 0, directionY: 0, drift: 0, size: 0 };
      });
      return { active: false, age: 0, hit: false, damage: 0, sprite, sparks };
    });
  }

  launch(x: number, y: number, multiplier: number): void {
    const wave = this.pool.acquire();
    if (!wave) throw new Error('Spectral wave pool exhausted');
    wave.age = 0;
    wave.hit = false;
    wave.damage = SPECTRAL_DAMAGE * multiplier;
    wave.sprite.position.set(x, y);
    wave.sprite.scale.set(100 / 256);
    wave.sprite.alpha = 0.25;
    wave.sprite.visible = true;
    for (const [index, spark] of wave.sparks.entries()) {
      const angle = (index + Math.random()) * Math.PI * 2 / wave.sparks.length;
      spark.directionX = Math.cos(angle);
      spark.directionY = Math.sin(angle);
      spark.drift = (Math.random() - 0.5) * 160;
      spark.size = 2 + Math.random() * 4;
      spark.sprite.visible = false;
      spark.sprite.alpha = 0;
      spark.sprite.rotation = angle;
    }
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
      const dispersion = clamp((radius - 350) / 1000, 0, 1);
      wave.sprite.alpha = 1 - dispersion * 0.8;
      for (const spark of wave.sparks) {
        const sparkRadius = radius + spark.drift * dispersion;
        spark.sprite.position.set(wave.sprite.x + spark.directionX * sparkRadius,
          wave.sprite.y + spark.directionY * sparkRadius);
        spark.sprite.width = spark.size * (1 + dispersion * 2);
        spark.sprite.height = spark.size;
        spark.sprite.alpha = dispersion * (1 - clamp((radius - 1200) / 400, 0, 1)) * 0.65;
        spark.sprite.visible = spark.sprite.alpha > 0;
      }
      const start = dt > 0 ? Math.max(0, SPECTRAL_WARNING - age) / dt : 0;
      if (!wave.hit && spectralWaveHits(
        previousX + (x - previousX) * start - wave.sprite.x, previousY + (y - previousY) * start - wave.sprite.y,
        x - wave.sprite.x, y - wave.sprite.y, Math.max(0, age - SPECTRAL_WARNING) * SPECTRAL_SPEED, radius,
      )) {
        wave.hit = true;
        damage += wave.damage;
      }
      if (radius > 1600) {
        wave.active = false;
        wave.sprite.visible = false;
        for (const spark of wave.sparks) spark.sprite.visible = false;
      }
    }
    return damage;
  }

  clear(): void {
    for (const wave of this.pool.items) {
      wave.active = false;
      wave.hit = false;
      wave.sprite.visible = false;
      for (const spark of wave.sparks) spark.sprite.visible = false;
    }
  }

  dispose(): void {
    this.texture.destroy(true);
  }
}
