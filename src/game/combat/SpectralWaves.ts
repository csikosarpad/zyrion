import { BlurFilter, Container, Graphics, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';
import { Pool } from '@/game/shared/Pool';
import type { SpectralPattern } from '@/types/game-state';
import type { EnemyFleet } from '@/types/enemy';
import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import { clamp, HEIGHT, SPECTRAL_DAMAGE, SPECTRAL_SPEED, SPECTRAL_WARNING, spectralPatternsFor, spectralWaveHits, WIDTH } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';

interface Spark {
  sprite: Sprite;
  directionX: number;
  directionY: number;
  drift: number;
  size: number;
}

interface DetachedSpark {
  sprite: Sprite;
  age: number;
  lifetime: number;
  angle: number;
  radius: number;
  speed: number;
}

interface Wave {
  active: boolean;
  age: number;
  hit: boolean;
  damage: number;
  sprite: Sprite;
  sparks: Spark[];
  flash: Sprite;
  front: Sprite;
  core: Sprite;
  charge: Sprite;
  detached: DetachedSpark[];
  sparkTimer: number;
  source: EnemyActor | null;
  sourceId: number;
  sourceScaleX: number;
  sourceScaleY: number;
  lightScaleX: number;
  lightScaleY: number;
  lightAlpha: number;
  pattern: SpectralPattern;
  rotation: number;
}

export class SpectralWaves extends Container {
  private pool: Pool<Wave>;
  private texture: Texture;
  private frames: Record<4 | 6 | 8, Texture>;
  private flashTexture: Texture;
  private patterns: readonly SpectralPattern[];
  private readonly sentinel: boolean;

  constructor(renderer: Pick<Renderer, 'generateTexture'>, fleet: EnemyFleet, private readonly accent: number,
    private readonly onBlast?: (first: boolean) => void) {
    super();
    this.sentinel = fleet === 'harbor';
    this.patterns = spectralPatternsFor(fleet);
    const first = this.patterns[0];
    if (!first) throw new Error('Missing spectral pattern');
    const frameSize = 640;
    const atlas = new Container();
    const art = new Graphics();
    const blur = new BlurFilter({ strength: 6, quality: 4 });
    art.filters = [blur];
    atlas.addChild(art);
    const patterns = [spectralPatternsFor('harbor')[0], ...spectralPatternsFor('reactor')];
    for (const [index, pattern] of patterns.entries()) {
      if (!pattern) throw new Error('Missing spectral atlas pattern');
      const x = (index % 2 + 0.5) * frameSize;
      const y = (Math.floor(index / 2) + 0.5) * frameSize;
      const period = Math.PI * 2 / pattern.gapCount;
      for (let sector = 0; sector < pattern.gapCount; sector++) {
        const start = sector * period + pattern.gapWidth / 2;
        const end = (sector + 1) * period - pattern.gapWidth / 2;
        for (const [width, alpha] of [[46, 0.18], [26, 0.35], [8, 1], [3, 1]]) {
          art.moveTo(x + Math.cos(start) * 256, y + Math.sin(start) * 256)
            .arc(x, y, 256, start, end).stroke({ color: 0xffffff, width, alpha, cap: 'butt' });
        }
      }
    }
    const flash = new Graphics();
    for (let i = 8; i >= 1; i--) {
      flash.circle(frameSize * 1.5, frameSize * 1.5, 12 + i * 7)
        .fill({ color: 0xffffff, alpha: i > 3 ? 0.08 : 0.25 });
    }
    atlas.addChild(flash);
    try {
      this.texture = renderer.generateTexture({
        target: atlas, frame: new Rectangle(0, 0, frameSize * 2, frameSize * 2), resolution: 1,
      });
    } finally {
      atlas.destroy({ children: true });
      blur.blurXFilter.destroy();
      blur.blurYFilter.destroy();
      blur.destroy();
    }
    this.frames = {
      6: new Texture({ source: this.texture.source, frame: new Rectangle(0, 0, frameSize, frameSize) }),
      4: new Texture({ source: this.texture.source, frame: new Rectangle(frameSize, 0, frameSize, frameSize) }),
      8: new Texture({ source: this.texture.source, frame: new Rectangle(0, frameSize, frameSize, frameSize) }),
    };
    this.flashTexture = new Texture({ source: this.texture.source, frame: new Rectangle(frameSize, frameSize, frameSize, frameSize) });
    this.pool = new Pool(CORE_CONFIG.pools.spectralWaves, () => {
      const sprite = new Sprite(this.frames[first.gapCount]);
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add';
      sprite.tint = this.accent;
      sprite.visible = false;
      this.addChild(sprite);
      const front = new Sprite(this.frames[first.gapCount]);
      const core = new Sprite(this.frames[first.gapCount]);
      for (const layer of [front, core]) {
        layer.anchor.set(0.5);
        layer.blendMode = 'add';
        layer.visible = false;
        this.addChild(layer);
      }
      front.tint = this.accent;
      const charge = new Sprite(this.flashTexture);
      charge.anchor.set(0.5);
      charge.blendMode = 'add';
      charge.visible = false;
      this.addChild(charge);
      const flash = new Sprite(this.flashTexture);
      flash.anchor.set(0.5);
      flash.blendMode = 'add';
      flash.visible = false;
      this.addChild(flash);
      const sparks = Array.from({ length: 96 }, (_, index) => {
        const spark = new Sprite(Texture.WHITE);
        spark.anchor.set(0.5);
        spark.blendMode = 'add';
        spark.tint = index % 3 === 0 ? 0xffffff : this.accent;
        spark.visible = false;
        this.addChild(spark);
        return { sprite: spark, directionX: 0, directionY: 0, drift: 0, size: 0 };
      });
      const detached = Array.from({ length: 32 }, () => {
        const spark = new Sprite(Texture.WHITE);
        spark.anchor.set(0.5);
        spark.blendMode = 'add';
        spark.tint = this.accent;
        spark.visible = false;
        this.addChild(spark);
        return { sprite: spark, age: 0, lifetime: 0, angle: 0, radius: 0, speed: 0 };
      });
      return {
        active: false, age: 0, hit: false, damage: 0, sprite, sparks, flash, front, core, charge,
        detached, sparkTimer: 0, source: null, sourceId: 0, sourceScaleX: 1, sourceScaleY: 1,
        lightScaleX: 1, lightScaleY: 1, lightAlpha: 1, pattern: first, rotation: 0,
      };
    }, 'spectralWaves');
  }

  launch(x: number, y: number, multiplier: number, source: EnemyActor | null = null): void {
    for (const pattern of this.patterns) this.launchPattern(x, y, multiplier, pattern, source);
  }

  private launchPattern(x: number, y: number, multiplier: number, pattern: SpectralPattern, source: EnemyActor | null): void {
    const wave = this.pool.acquire();
    if (!wave) throw new Error('Spectral wave pool exhausted');
    wave.age = -pattern.delay;
    wave.pattern = pattern;
    wave.rotation = Math.atan2(HEIGHT / 2 - y, WIDTH / 2 - x);
    wave.hit = false;
    wave.damage = SPECTRAL_DAMAGE * multiplier;
    wave.source = source;
    wave.sourceId = source?.spawnId ?? 0;
    wave.sourceScaleX = source?.sprite.scale.x ?? 1;
    wave.sourceScaleY = source?.sprite.scale.y ?? 1;
    wave.lightScaleX = source?.baseLight.scale.x ?? 1;
    wave.lightScaleY = source?.baseLight.scale.y ?? 1;
    wave.lightAlpha = source?.baseLight.alpha ?? 1;
    wave.sparkTimer = 0;
    wave.charge.visible = false;
    wave.front.visible = false;
    wave.core.visible = false;
    for (const spark of wave.detached) spark.sprite.visible = false;
    wave.sprite.position.set(x, y);
    wave.sprite.texture = this.frames[pattern.gapCount];
    wave.sprite.rotation = wave.rotation;
    wave.sprite.scale.set(100 / 256);
    wave.sprite.alpha = 0.25;
    wave.sprite.visible = pattern.delay === 0;
    wave.flash.position.set(x, y);
    wave.flash.visible = false;
    for (const layer of [wave.front, wave.core]) {
      layer.position.set(x, y);
      layer.texture = this.frames[pattern.gapCount];
      layer.rotation = wave.rotation;
    }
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
        this.updateCharge(wave, wave.age - SPECTRAL_WARNING);
        continue;
      }
      const blastAge = wave.age - SPECTRAL_WARNING;
      if (age < SPECTRAL_WARNING) this.onBlast?.(wave.pattern.delay === 0);
      this.updateCharge(wave, blastAge);
      const radius = this.radiusAt(blastAge);
      const rotation = wave.rotation + (wave.age - SPECTRAL_WARNING) * wave.pattern.rotationSpeed;
      wave.sprite.rotation = rotation;
      wave.sprite.scale.set(Math.max(0.001, radius / 256));
      wave.flash.scale.set(0.05 + Math.min(blastAge, 36) / 18);
      wave.flash.alpha = Math.max(0, 1 - blastAge / 36);
      wave.flash.visible = wave.flash.alpha > 0;
      const dispersion = clamp((radius - 350) / 1000, 0, 1);
      wave.sprite.alpha = 1 - dispersion * 0.8;
      this.updateFront(wave, radius, rotation, dt);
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
        x - wave.sprite.x, y - wave.sprite.y, this.radiusAt(Math.max(0, age - SPECTRAL_WARNING)), radius,
        wave.pattern, wave.rotation + Math.max(0, age - SPECTRAL_WARNING) * wave.pattern.rotationSpeed, rotation,
      )) {
        wave.hit = true;
        damage += wave.damage;
      }
      if (this.sentinel ? blastAge >= CORE_CONFIG.boss.spectral.maximumRadius / SPECTRAL_SPEED
        : radius > CORE_CONFIG.boss.spectral.maximumRadius) this.release(wave);
    }
    return damage;
  }

  private radiusAt(age: number): number {
    if (!this.sentinel) return age * SPECTRAL_SPEED;
    const maximum = CORE_CONFIG.boss.spectral.maximumRadius;
    const progress = clamp(age / (maximum / SPECTRAL_SPEED), 0, 1);
    return maximum * (1 - (1 - progress) ** 3);
  }

  private updateCharge(wave: Wave, blastAge: number): void {
    const source = wave.source;
    const valid = source && source.active && source.spawnId === wave.sourceId;
    wave.charge.position.set(valid ? source.sprite.x : wave.sprite.x, valid ? source.sprite.y : wave.sprite.y);
    if (blastAge < 0) {
      const progress = clamp((blastAge + SPECTRAL_WARNING) / SPECTRAL_WARNING, 0, 1);
      wave.charge.tint = this.accent;
      wave.charge.scale.set(0.35 + progress * 0.65);
      wave.charge.alpha = (0.25 + 0.55 * progress) * (0.8 + 0.2 * Math.sin(progress * Math.PI * 8));
      wave.charge.visible = true;
      if (valid) source.baseLight.alpha = Math.max(source.baseLight.alpha, 0.35 + progress * 0.4);
      return;
    }
    wave.charge.tint = 0xffffff;
    wave.charge.scale.set(0.9 + blastAge * 0.05);
    wave.charge.alpha = Math.max(0, 1 - blastAge / 7);
    wave.charge.visible = wave.charge.alpha > 0;
    if (valid && blastAge < 18) {
      const pulse = 1 + 0.08 * Math.sin(Math.PI * blastAge / 18);
      source.sprite.scale.x = wave.sourceScaleX * pulse;
      source.sprite.scale.y = wave.sourceScaleY * pulse;
      source.baseLight.scale.x = wave.lightScaleX * pulse;
      source.baseLight.scale.y = wave.lightScaleY * pulse;
      source.baseLight.alpha = Math.max(source.baseLight.alpha, 0.9 * (1 - blastAge / 18));
    } else if (blastAge >= 18) {
      this.restoreSource(wave);
    }
  }

  private updateFront(wave: Wave, radius: number, rotation: number, dt: number): void {
    wave.front.visible = wave.core.visible = true;
    wave.front.rotation = wave.core.rotation = rotation;
    wave.front.scale.set(Math.max(0.001, radius * 0.99 / 256));
    wave.core.scale.set(Math.max(0.001, radius * 0.975 / 256));
    wave.front.alpha = wave.sprite.alpha * 0.7;
    wave.core.alpha = wave.sprite.alpha * 0.9;
    for (const spark of wave.detached) {
      if (!spark.sprite.visible) continue;
      spark.age += dt;
      if (spark.age >= spark.lifetime) {
        spark.sprite.visible = false;
        continue;
      }
      spark.radius += spark.speed * dt;
      const angle = rotation + spark.angle;
      spark.sprite.position.set(wave.sprite.x + Math.cos(angle) * spark.radius,
        wave.sprite.y + Math.sin(angle) * spark.radius);
      spark.sprite.rotation = angle;
      spark.sprite.alpha = 0.75 * (1 - spark.age / spark.lifetime);
    }
    wave.sparkTimer -= dt;
    if (wave.sparkTimer > 0) return;
    wave.sparkTimer = 3;
    const spark = wave.detached.find(item => !item.sprite.visible);
    if (!spark) return;
    const period = Math.PI * 2 / wave.pattern.gapCount;
    const sector = Math.floor(Math.random() * wave.pattern.gapCount);
    const relativeAngle = sector * period + wave.pattern.gapWidth / 2
      + Math.random() * (period - wave.pattern.gapWidth);
    const angle = rotation + relativeAngle;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    spark.age = 0;
    spark.lifetime = 10 + Math.random() * 8;
    spark.angle = relativeAngle;
    spark.radius = radius;
    spark.speed = 1 + Math.random() * 2;
    spark.sprite.position.set(wave.sprite.x + dx * radius, wave.sprite.y + dy * radius);
    spark.sprite.rotation = angle;
    spark.sprite.width = 3 + Math.random() * 4;
    spark.sprite.height = 2;
    spark.sprite.alpha = 0.75;
    spark.sprite.visible = true;
  }

  private restoreSource(wave: Wave): void {
    const source = wave.source;
    if (source && source.spawnId === wave.sourceId) {
      source.sprite.scale.x = wave.sourceScaleX;
      source.sprite.scale.y = wave.sourceScaleY;
      source.baseLight.scale.x = wave.lightScaleX;
      source.baseLight.scale.y = wave.lightScaleY;
      source.baseLight.alpha = wave.lightAlpha;
    }
    wave.source = null;
  }

  private release(wave: Wave): void {
    this.restoreSource(wave);
    wave.active = false;
    wave.hit = false;
    wave.sprite.visible = false;
    wave.flash.visible = false;
    wave.front.visible = false;
    wave.core.visible = false;
    wave.charge.visible = false;
    for (const spark of wave.sparks) spark.sprite.visible = false;
    for (const spark of wave.detached) spark.sprite.visible = false;
  }

  clear(): void {
    for (const wave of this.pool.items) this.release(wave);
  }

  dispose(): void {
    for (const texture of Object.values(this.frames)) texture.destroy();
    this.flashTexture.destroy();
    this.texture.destroy(true);
  }
}
