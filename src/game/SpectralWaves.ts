import { Container, Graphics, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';
import { Pool } from '@/game/Pool';
import type { SpectralPattern } from '@/types/game-state';
import type { EnemyFleet } from '@/types/enemy';
import { clamp, HEIGHT, SPECTRAL_DAMAGE, SPECTRAL_SPEED, SPECTRAL_WARNING, spectralPatternsFor, spectralWaveHits, WIDTH } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';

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
  flash: Sprite;
  pattern: SpectralPattern;
  rotation: number;
}

export class SpectralWaves extends Container {
  private pool: Pool<Wave>;
  private texture: Texture;
  private frames: Record<4 | 6 | 8, Texture>;
  private flashTexture: Texture;
  private patterns: readonly SpectralPattern[];

  constructor(renderer: Renderer, fleet: EnemyFleet) {
    super();
    this.patterns = spectralPatternsFor(fleet);
    const first = this.patterns[0];
    if (!first) throw new Error('Missing spectral pattern');
    const art = new Graphics();
    const patterns = [spectralPatternsFor('harbor')[0], ...spectralPatternsFor('reactor')];
    for (const [index, pattern] of patterns.entries()) {
      if (!pattern) throw new Error('Missing spectral atlas pattern');
      const x = index * 560 + 280;
      const period = Math.PI * 2 / pattern.gapCount;
      for (let sector = 0; sector < pattern.gapCount; sector++) {
        const start = sector * period + pattern.gapWidth / 2;
        const end = (sector + 1) * period - pattern.gapWidth / 2;
        for (const [color, width, alpha] of [[0x5577ff, 40, 0.08], [0x55ddff, 24, 0.22], [0x99eeff, 8, 1], [0xffffff, 3, 1]]) {
          art.moveTo(x + Math.cos(start) * 256, 280 + Math.sin(start) * 256)
            .arc(x, 280, 256, start, end).stroke({ color, width, alpha, cap: 'butt' });
        }
      }
    }
    const flashX = 3 * 560 + 280;
    for (let i = 8; i >= 1; i--) {
      art.circle(flashX, 280, 12 + i * 7).fill({ color: i > 3 ? 0x66ddff : 0xffffff, alpha: i > 3 ? 0.08 : 0.25 });
    }
    this.texture = renderer.generateTexture({ target: art, frame: new Rectangle(0, 0, 2240, 560) });
    art.destroy();
    this.frames = {
      6: new Texture({ source: this.texture.source, frame: new Rectangle(0, 0, 560, 560) }),
      4: new Texture({ source: this.texture.source, frame: new Rectangle(560, 0, 560, 560) }),
      8: new Texture({ source: this.texture.source, frame: new Rectangle(1120, 0, 560, 560) }),
    };
    this.flashTexture = new Texture({ source: this.texture.source, frame: new Rectangle(1680, 0, 560, 560) });
    this.pool = new Pool(CORE_CONFIG.pools.spectralWaves, () => {
      const sprite = new Sprite(this.frames[first.gapCount]);
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add';
      sprite.visible = false;
      this.addChild(sprite);
      const flash = new Sprite(this.flashTexture);
      flash.anchor.set(0.5);
      flash.blendMode = 'add';
      flash.visible = false;
      this.addChild(flash);
      const sparks = Array.from({ length: 96 }, (_, index) => {
        const spark = new Sprite(Texture.WHITE);
        spark.anchor.set(0.5);
        spark.blendMode = 'add';
        spark.tint = index % 3 === 0 ? 0xffffff : 0x77ddff;
        spark.visible = false;
        this.addChild(spark);
        return { sprite: spark, directionX: 0, directionY: 0, drift: 0, size: 0 };
      });
      return { active: false, age: 0, hit: false, damage: 0, sprite, sparks, flash, pattern: first, rotation: 0 };
    }, 'spectralWaves');
  }

  launch(x: number, y: number, multiplier: number): void {
    for (const pattern of this.patterns) this.launchPattern(x, y, multiplier, pattern);
  }

  private launchPattern(x: number, y: number, multiplier: number, pattern: SpectralPattern): void {
    const wave = this.pool.acquire();
    if (!wave) throw new Error('Spectral wave pool exhausted');
    wave.age = -pattern.delay;
    wave.pattern = pattern;
    wave.rotation = Math.atan2(HEIGHT / 2 - y, WIDTH / 2 - x);
    wave.hit = false;
    wave.damage = SPECTRAL_DAMAGE * multiplier;
    wave.sprite.position.set(x, y);
    wave.sprite.texture = this.frames[pattern.gapCount];
    wave.sprite.rotation = wave.rotation;
    wave.sprite.scale.set(100 / 256);
    wave.sprite.alpha = 0.25;
    wave.sprite.visible = pattern.delay === 0;
    wave.flash.position.set(x, y);
    wave.flash.visible = false;
    const period = Math.PI * 2 / pattern.gapCount;
    for (const [index, spark] of wave.sparks.entries()) {
      const angle = (index % pattern.gapCount) * period + pattern.gapWidth / 2
        + (Math.floor(index / pattern.gapCount) + Math.random()) / (wave.sparks.length / pattern.gapCount) * (period - pattern.gapWidth);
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
      if (wave.age < 0) continue;
      wave.sprite.visible = true;
      if (wave.age < SPECTRAL_WARNING) {
        wave.sprite.alpha = 0.25 + 0.2 * wave.age / SPECTRAL_WARNING;
        continue;
      }
      const radius = (wave.age - SPECTRAL_WARNING) * SPECTRAL_SPEED;
      const rotation = wave.rotation + (wave.age - SPECTRAL_WARNING) * wave.pattern.rotationSpeed;
      wave.sprite.rotation = rotation;
      wave.sprite.scale.set(Math.max(0.001, radius / 256));
      const blastAge = wave.age - SPECTRAL_WARNING;
      wave.flash.scale.set(0.05 + Math.min(blastAge, 36) / 18);
      wave.flash.alpha = Math.max(0, 1 - blastAge / 36);
      wave.flash.visible = wave.flash.alpha > 0;
      const dispersion = clamp((radius - 350) / 1000, 0, 1);
      wave.sprite.alpha = 1 - dispersion * 0.8;
      const cos = Math.cos(rotation);
      const sin = Math.sin(rotation);
      for (const spark of wave.sparks) {
        const sparkRadius = radius + spark.drift * dispersion;
        const directionX = spark.directionX * cos - spark.directionY * sin;
        const directionY = spark.directionX * sin + spark.directionY * cos;
        spark.sprite.position.set(wave.sprite.x + directionX * sparkRadius,
          wave.sprite.y + directionY * sparkRadius);
        spark.sprite.rotation = Math.atan2(directionY, directionX);
        spark.sprite.width = spark.size * (1 + dispersion * 2);
        spark.sprite.height = spark.size;
        spark.sprite.alpha = dispersion * (1 - clamp((radius - 1200) / 400, 0, 1)) * 0.65;
        spark.sprite.visible = spark.sprite.alpha > 0;
      }
      const start = dt > 0 ? Math.max(0, SPECTRAL_WARNING - age) / dt : 0;
      if (!wave.hit && spectralWaveHits(
        previousX + (x - previousX) * start - wave.sprite.x, previousY + (y - previousY) * start - wave.sprite.y,
        x - wave.sprite.x, y - wave.sprite.y, Math.max(0, age - SPECTRAL_WARNING) * SPECTRAL_SPEED, radius,
        wave.pattern, wave.rotation + Math.max(0, age - SPECTRAL_WARNING) * wave.pattern.rotationSpeed, rotation,
      )) {
        wave.hit = true;
        damage += wave.damage;
      }
      if (radius > CORE_CONFIG.boss.spectral.maximumRadius) {
        wave.active = false;
        wave.sprite.visible = false;
        wave.flash.visible = false;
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
      wave.flash.visible = false;
      for (const spark of wave.sparks) spark.sprite.visible = false;
    }
  }

  dispose(): void {
    for (const texture of Object.values(this.frames)) texture.destroy();
    this.flashTexture.destroy();
    this.texture.destroy(true);
  }
}
