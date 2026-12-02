import { Container, Graphics, Sprite, type Texture, type Renderer } from 'pixi.js';
import type { Skin } from '@/types/game-state';
import type { ProjectileKind } from '@/types/weapon';
import { CORE_CONFIG } from '@/game/config/config';

export const skinColors: Record<Skin, number> = { cyan: 0x50edff, violet: 0xb877ff, gold: 0xffce70 };

export interface ProjectileVisual { core: Texture; glow: Texture; color: number }

export function projectileTextures(renderer: Renderer): Record<ProjectileKind, ProjectileVisual> {
  const make = (color: number, rx: number, ry: number): ProjectileVisual => {
    const core = new Graphics().ellipse(0, 0, rx, ry).fill(color)
      .ellipse(0, 0, rx * 0.45, ry * 0.85).fill(0xffffff);
    const glow = new Graphics();
    for (let i = 10; i >= 1; i--) {
      const scale = 1 + i * 0.28;
      glow.ellipse(0, 0, rx * scale + 3, ry * scale).fill({ color: 0xffffff, alpha: 0.018 + (10 - i) * 0.006 });
    }
    const result = {
      core: renderer.generateTexture({ target: core }),
      glow: renderer.generateTexture({ target: glow }), color,
    };
    core.destroy();
    glow.destroy();
    return result;
  };
  return {
    playerPlasma: make(0x53efff, 3.5, 17),
    playerKinetic: make(0xffd67a, 4, 7),
    playerLaser: make(0x91eaff, 2.5, 24),
    laser: make(0xff527e, 3, 13),
    greenLaser: make(0x9dff5e, 2.5, 17),
    plasma: make(0xed89ff, 6, 9),
    heavyPlasma: make(0xff8e55, 9, 13),
    flak: make(0xffd675, 5, 5),
    turretBolt: make(0xff3348, 6, 9),
  };
}

export class HitGlow extends Sprite {
  private remaining = 0;
  private duration = CORE_CONFIG.visuals.hitGlowDuration;
  private readonly defaultTexture: Texture;

  constructor(texture: Texture, color: number) {
    super(texture);
    this.defaultTexture = texture;
    this.anchor.set(0.5);
    this.tint = color;
    this.blendMode = 'add';
    this.visible = false;
  }

  flash(texture = this.defaultTexture, color = this.tint, duration = CORE_CONFIG.visuals.hitGlowDuration): void {
    this.texture = texture;
    this.tint = color;
    this.remaining = duration;
    this.duration = duration;
    this.alpha = CORE_CONFIG.visuals.hitGlowAlpha;
    this.visible = true;
  }

  update(dt: number): void {
    this.remaining = Math.max(0, this.remaining - dt);
    this.alpha = CORE_CONFIG.visuals.hitGlowAlpha * this.remaining / this.duration;
    this.visible = this.remaining > 0;
  }

  reset(): void {
    this.remaining = 0;
    this.visible = false;
  }
}

export class Ship extends Container {
  readonly nose = new Container();
  readonly leftWing = new Container();
  readonly rightWing = new Container();
  readonly noseCannon: Sprite;
  readonly flame = new Graphics().poly([-19, 0, -14, 65, -9, 0]).fill(0xffffff)
    .poly([9, 0, 14, 65, 19, 0]).fill(0xffffff);
  private paintMask: Sprite;

  constructor(texture: Texture, paint: Texture, noseCannon: Texture, skin: Skin) {
    super();
    const hull = new Sprite(texture);
    hull.anchor.set(0.5);
    hull.scale.set(84 / texture.orig.width);
    const mask = new Sprite(paint);
    mask.anchor.set(0.5);
    mask.scale.copyFrom(hull.scale);
    this.paintMask = mask;
    // Canvas-aligned upgrade layer: same box as the hull, so no extra offset is needed.
    this.noseCannon = new Sprite(noseCannon);
    this.noseCannon.anchor.set(0.5);
    this.noseCannon.scale.copyFrom(hull.scale);
    this.noseCannon.visible = false;
    this.flame.position.set(0, 35);
    this.nose.position.set(0, -45);
    this.leftWing.position.set(-22, -10);
    this.rightWing.position.set(22, -10);
    this.addChild(this.flame, hull, mask, this.noseCannon, this.nose, this.leftWing, this.rightWing);
    this.setSkin(skin);
  }

  setSkin(skin: Skin): void {
    this.paintMask.tint = skinColors[skin];
    this.flame.tint = skinColors[skin];
  }
}
