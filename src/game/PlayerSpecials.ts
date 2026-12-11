import { Container, Graphics, Rectangle, Sprite, type Renderer, type Texture } from 'pixi.js';
import type { PlayerSpecial, SecondaryWeaponKind, WaveOrientation } from '@/types/weapon';
import { Pool } from '@/game/Pool';
import { ENEMY_TARGET_CAPACITY, secondaryWeaponFor, TERRAIN_SCROLL_SPEED } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';

interface SpecialVisual extends PlayerSpecial {
  body: Container;
  left: Sprite;
  right: Sprite;
  blast: Sprite;
}

export class PlayerSpecials extends Container {
  private pool: Pool<SpecialVisual>;
  private textures: [Texture, Texture, Texture];

  constructor(renderer: Renderer, targetCapacity: number = ENEMY_TARGET_CAPACITY, waveTier = 0) {
    super();
    // Higher energy-wave tiers render a stronger, deeper blue arc.
    const intensity = Math.min(1, waveTier / CORE_CONFIG.upgrades.weaponLimit);
    const mix = (from: number, to: number): number => Math.round(from + (to - from) * intensity);
    const waveColor = (mix(0x83, 0x46) << 16) | (mix(0xdd, 0xb4) << 8) | 0xff;
    const wave = new Graphics();
    for (const [width, alpha, color] of [
      [24 + 8 * intensity, 0.15 + 0.12 * intensity, waveColor],
      [9 + 3 * intensity, 0.8, waveColor],
      [2 + intensity, 1, 0xffffff],
    ] as const) {
      wave.moveTo(0, -55).arc(0, 0, 55, -Math.PI / 2, Math.PI / 2)
        .stroke({ width, alpha, color });
    }
    const bomb = new Graphics().circle(0, 0, 18).fill({ color: 0xffa05c, alpha: 0.15 })
      .circle(0, 0, 10).fill(0xffad68).circle(0, 0, 4).fill(0xffffff);
    const blast = new Graphics().circle(0, 0, 100).fill({ color: 0xffb26b, alpha: 0.1 })
      .circle(0, 0, 100).stroke({ color: 0xffd495, width: 4, alpha: 0.8 })
      .circle(0, 0, 75).stroke({ color: 0xffaa68, width: 12, alpha: 0.2 });
    const waveTexture = renderer.generateTexture({ target: wave, frame: new Rectangle(-75, -75, 150, 150) });
    const bombTexture = renderer.generateTexture({ target: bomb });
    const blastTexture = renderer.generateTexture({ target: blast, frame: new Rectangle(-110, -110, 220, 220) });
    wave.destroy(); bomb.destroy(); blast.destroy();
    this.textures = [waveTexture, bombTexture, blastTexture];
    this.pool = new Pool(CORE_CONFIG.pools.playerSpecials, () => {
      const body = new Container();
      const left = new Sprite(waveTexture);
      const right = new Sprite(waveTexture);
      const explosion = new Sprite(blastTexture);
      for (const sprite of [left, right, explosion]) {
        sprite.anchor.set(0.5);
        sprite.blendMode = 'add';
      }
      body.addChild(left, right, explosion);
      body.visible = false;
      this.addChild(body);
      const startRadius = CORE_CONFIG.weapons.playerSpecial.waveStartRadius;
      return { active: false, kind: 'energyWave', orientation: 'side', age: 0, x: 0, y: 0,
        previousDistance: startRadius, distance: startRadius, hits: new Array<number>(targetCapacity).fill(0),
        body, left, right, blast: explosion };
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
    const tilt = kind === 'energyWave' && orientation === 'forward' ? Math.PI / 4 : 0;
    effect.left.rotation = tilt;
    effect.right.rotation = -tilt;
    effect.left.alpha = effect.right.alpha = 0.8;
    effect.left.visible = true;
    effect.right.visible = kind === 'energyWave';
    effect.blast.visible = false;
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
        if (effect.orientation === 'forward') {
          const diagonal = offset * Math.SQRT1_2;
          effect.left.position.set(-diagonal, -diagonal);
          effect.right.position.set(diagonal, -diagonal);
        } else {
          effect.left.position.set(-offset, 0);
          effect.right.position.set(offset, 0);
        }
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
