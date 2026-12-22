import { Container, Graphics, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';
import type { PlayerSpecial, SecondaryWeaponKind, WaveOrientation } from '@/types/weapon';
import { Pool } from '@/game/shared/Pool';
import { ENEMY_TARGET_CAPACITY, secondaryWeaponFor, TERRAIN_SCROLL_SPEED } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';
import { waveDirections } from '@/game/waveDirections';

interface SpecialVisual extends PlayerSpecial {
  body: Container;
  left: Sprite;
  right: Sprite;
  blast: Sprite;
  flash: Sprite;
  sparks: WaveSpark[];
  sparkTimer: number;
}

interface WaveSpark {
  sprite: Sprite;
  age: number;
  lifetime: number;
  velocityX: number;
  velocityY: number;
}

export class PlayerSpecials extends Container {
  private pool: Pool<SpecialVisual>;
  private textures: [Texture, Texture, Texture, Texture];

  constructor(renderer: Pick<Renderer, 'generateTexture'>, targetCapacity: number = ENEMY_TARGET_CAPACITY, waveTier = 0) {
    super();
    // Higher energy-wave tiers render a stronger, deeper blue arc.
    const intensity = Math.min(1, waveTier / CORE_CONFIG.weapons.playerSpecial.waveFullIntensityTier);
    const mix = (from: number, to: number): number => Math.round(from + (to - from) * intensity);
    const waveColor = (mix(0x83, 0x46) << 16) | (mix(0xdd, 0xb4) << 8) | 0xff;
    const wave = new Graphics();
    for (const [width, alpha, color] of [
      [40 + 8 * intensity, 0.12 + 0.08 * intensity, waveColor],
      [24 + 6 * intensity, 0.35, waveColor],
      [10 + 3 * intensity, 0.85, waveColor],
      [4 + intensity, 1, 0xffffff],
    ] as const) {
      wave.moveTo(0, -55).arc(0, 0, 55, -Math.PI / 2, Math.PI / 2)
        .stroke({ width, alpha, color });
    }
    const bomb = new Graphics().circle(0, 0, 18).fill({ color: 0xffa05c, alpha: 0.15 })
      .circle(0, 0, 10).fill(0xffad68).circle(0, 0, 4).fill(0xffffff);
    const blast = new Graphics().circle(0, 0, 100).fill({ color: 0xffb26b, alpha: 0.1 })
      .circle(0, 0, 100).stroke({ color: 0xffd495, width: 4, alpha: 0.8 })
      .circle(0, 0, 75).stroke({ color: 0xffaa68, width: 12, alpha: 0.2 });
    const flash = new Graphics();
    for (let i = 7; i >= 1; i--) {
      flash.circle(0, 0, 8 + i * 7).fill({ color: i > 3 ? waveColor : 0xffffff, alpha: i > 3 ? 0.08 : 0.25 });
    }
    const waveTexture = renderer.generateTexture({ target: wave, frame: new Rectangle(-85, -85, 170, 170) });
    const bombTexture = renderer.generateTexture({ target: bomb });
    const blastTexture = renderer.generateTexture({ target: blast, frame: new Rectangle(-110, -110, 220, 220) });
    const flashTexture = renderer.generateTexture({ target: flash, frame: new Rectangle(-60, -60, 120, 120) });
    wave.destroy(); bomb.destroy(); blast.destroy(); flash.destroy();
    this.textures = [waveTexture, bombTexture, blastTexture, flashTexture];
    this.pool = new Pool(CORE_CONFIG.pools.playerSpecials, () => {
      const body = new Container();
      const left = new Sprite(waveTexture);
      const right = new Sprite(waveTexture);
      const explosion = new Sprite(blastTexture);
      const flare = new Sprite(flashTexture);
      for (const sprite of [left, right, explosion, flare]) {
        sprite.anchor.set(0.5);
        sprite.blendMode = 'add';
      }
      body.addChild(left, right, explosion, flare);
      const sparks = Array.from({ length: 24 }, () => {
        const sprite = new Sprite(Texture.WHITE);
        sprite.anchor.set(0.5);
        sprite.blendMode = 'add';
        sprite.tint = waveColor;
        sprite.visible = false;
        body.addChild(sprite);
        return { sprite, age: 0, lifetime: 0, velocityX: 0, velocityY: 0 };
      });
      body.visible = false;
      this.addChild(body);
      const startRadius = CORE_CONFIG.weapons.playerSpecial.waveStartRadius;
      return { active: false, kind: 'energyWave', orientation: 'side', age: 0, x: 0, y: 0,
        previousDistance: startRadius, distance: startRadius, hits: new Array<number>(targetCapacity).fill(0),
        body, left, right, blast: explosion, flash: flare, sparks, sparkTimer: 0 };
    }, 'playerSpecials');
  }

  launch(kind: SecondaryWeaponKind, x: number, y: number, orientation: WaveOrientation = 'side'): void {
    const effect = this.pool.acquire();
    if (!effect) throw new Error('Player special pool exhausted');
    effect.kind = kind;
    effect.orientation = orientation;
    effect.age = 0;
    effect.x = x;
    effect.y = y;
    effect.previousDistance = effect.distance = CORE_CONFIG.weapons.playerSpecial.waveStartRadius;
    effect.hits.fill(0);
    effect.body.position.set(x, y);
    effect.body.visible = true;
    effect.left.texture = kind === 'bomb' ? this.textures[1] : this.textures[0];
    effect.left.position.set(0, 0);
    effect.right.position.set(0, 0);
    effect.left.scale.set(kind === 'bomb' ? 1 : -1, 1);
    effect.right.scale.set(1);
    const [leftDirection, rightDirection] = waveDirections[orientation];
    effect.left.rotation = kind === 'energyWave' ? Math.atan2(-leftDirection[1], -leftDirection[0]) : 0;
    effect.right.rotation = kind === 'energyWave' && rightDirection ? Math.atan2(rightDirection[1], rightDirection[0]) : 0;
    effect.left.alpha = effect.right.alpha = 0.8;
    effect.left.visible = true;
    effect.right.visible = kind === 'energyWave' && rightDirection !== undefined;
    effect.blast.visible = false;
    effect.flash.visible = kind === 'energyWave';
    effect.flash.alpha = 1;
    effect.flash.scale.set(0.7);
    effect.sparkTimer = 0;
    for (const spark of effect.sparks) spark.sprite.visible = false;
  }

  update(dt: number, attack: (effect: PlayerSpecial) => void): void {
    for (const effect of this.pool.items) {
      if (!effect.active) continue;
      const age = effect.age;
      effect.age += dt;
      const config = secondaryWeaponFor(effect.kind);
      if (effect.kind === 'energyWave') {
        const startRadius = CORE_CONFIG.weapons.playerSpecial.waveStartRadius;
        effect.previousDistance = effect.distance;
        effect.distance = Math.min(config.range,
          startRadius + effect.age * CORE_CONFIG.weapons.playerSpecial.waveExpansionSpeed);
        const offset = effect.distance - startRadius;
        const [leftDirection, rightDirection] = waveDirections[effect.orientation];
        effect.left.position.set(offset * leftDirection[0], offset * leftDirection[1]);
        if (rightDirection) effect.right.position.set(offset * rightDirection[0], offset * rightDirection[1]);
        effect.flash.scale.set(0.7 + Math.min(effect.age, 12) * 0.05);
        effect.flash.alpha = Math.max(0, 1 - effect.age / 12);
        effect.flash.visible = effect.flash.alpha > 0;
        this.updateSparks(effect, dt);
        attack(effect);
        if (!effect.active) continue;
        if (effect.distance >= config.range) effect.active = false;
      } else {
        if (age < config.delay) {
          effect.y += Math.min(dt, config.delay - age) * TERRAIN_SCROLL_SPEED;
          effect.body.y = effect.y;
        }
        if (age < config.delay && effect.age >= config.delay) {
          attack(effect);
          if (!effect.active) continue;
          effect.left.visible = false;
          effect.blast.visible = true;
          effect.blast.scale.set(config.range / 100);
        }
        effect.blast.alpha = Math.max(0, 0.8
          * (1 - (effect.age - config.delay) / CORE_CONFIG.weapons.playerSpecial.blastVisualDuration));
        if (effect.age >= config.delay + CORE_CONFIG.weapons.playerSpecial.blastVisualDuration) effect.active = false;
      }
      effect.body.visible = effect.active;
    }
  }

  private updateSparks(effect: SpecialVisual, dt: number): void {
    for (const spark of effect.sparks) {
      if (!spark.sprite.visible) continue;
      spark.age += dt;
      if (spark.age >= spark.lifetime) {
        spark.sprite.visible = false;
        continue;
      }
      spark.sprite.x += spark.velocityX * dt;
      spark.sprite.y += spark.velocityY * dt;
      spark.sprite.alpha = 0.75 * (1 - spark.age / spark.lifetime);
    }
    effect.sparkTimer -= dt;
    if (effect.sparkTimer > 0) return;
    effect.sparkTimer = 3;
    for (let side = -1; side <= 1; side += 2) {
      const front = side === 1 ? effect.right : effect.left;
      if (!front.visible) continue;
      let spark: WaveSpark | undefined;
      for (const item of effect.sparks) {
        if (!item.sprite.visible) { spark = item; break; }
      }
      if (!spark) break;
      const angle = (Math.random() - 0.5) * Math.PI;
      const direction = side === 1 ? angle + effect.right.rotation : Math.PI - angle + effect.left.rotation;
      const dx = Math.cos(direction), dy = Math.sin(direction);
      const speed = 1 + Math.random() * 2;
      spark.age = 0;
      spark.lifetime = 8 + Math.random() * 8;
      spark.velocityX = dx * speed;
      spark.velocityY = dy * speed;
      spark.sprite.position.set(front.x + dx * CORE_CONFIG.weapons.playerSpecial.waveStartRadius,
        front.y + dy * CORE_CONFIG.weapons.playerSpecial.waveStartRadius);
      spark.sprite.rotation = direction;
      spark.sprite.width = 3 + Math.random() * 4;
      spark.sprite.height = 2;
      spark.sprite.alpha = 0.75;
      spark.sprite.visible = true;
    }
  }

  clear(): void {
    for (const effect of this.pool.items) {
      effect.active = false;
      effect.body.visible = false;
      effect.hits.fill(0);
    }
  }

  dispose(): void {
    for (const texture of this.textures) texture.destroy(true);
  }
}
