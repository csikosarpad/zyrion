import { Container, Graphics, Sprite, Texture, type Renderer } from 'pixi.js';
import type { Skin } from '../types/game-state';
import type { ProjectileKind } from '../types/weapon';
import { clamp } from './rules';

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
    laser: make(0xff527e, 3, 13),
    plasma: make(0xed89ff, 6, 9),
    heavyPlasma: make(0xff8e55, 9, 13),
    flak: make(0xffd675, 5, 5),
  };
}

export class HealthBar extends Container {
  private segments: Sprite[] = [];

  constructor(color: number, frameColor = 0x66b7c4) {
    super();
    const frame = new Graphics().poly([-232, -6, -226, -12, 226, -12, 232, -6, 232, 6, 226, 12, -226, 12, -232, 6])
      .fill({ color: 0x091725, alpha: 0.95 }).stroke({ color: frameColor, width: 1.5 })
      .moveTo(-237, -5).lineTo(-237, 5).moveTo(237, -5).lineTo(237, 5)
      .stroke({ color: frameColor, width: 2 });
    for (let i = 0; i < 64; i++) {
      frame.rect(-224 + i * 7, -7, 5, 14).fill(0x223344);
    }
    this.addChild(frame);
    for (let i = 0; i < 64; i++) {
      const segment = new Sprite(Texture.WHITE);
      segment.position.set(-224 + i * 7, -7);
      segment.width = 5;
      segment.height = 14;
      segment.tint = color;
      this.segments.push(segment);
      this.addChild(segment);
    }
    this.visible = false;
  }

  setHealth(health: number, maxHealth: number): void {
    const filled = clamp(health / maxHealth, 0, 1) * this.segments.length;
    for (let i = 0; i < this.segments.length; i++) {
      const segment = this.segments[i];
      if (segment) segment.width = 5 * clamp(filled - i, 0, 1);
    }
    this.visible = true;
  }
}

export function hitGlowTexture(renderer: Renderer): Texture {
  const glow = new Graphics().ellipse(0, 0, 48, 58).fill({ color: 0xffffff, alpha: 0.06 });
  for (const [width, alpha] of [[16, 0.04], [8, 0.1], [2, 0.65]] as const) {
    glow.ellipse(0, 0, 48, 58).stroke({ color: 0xffffff, width, alpha });
  }
  const texture = renderer.generateTexture({ target: glow });
  glow.destroy();
  return texture;
}

export class HitGlow extends Sprite {
  private remaining = 0;

  constructor(texture: Texture, color: number) {
    super(texture);
    this.anchor.set(0.5);
    this.tint = color;
    this.blendMode = 'add';
    this.visible = false;
  }

  flash(): void {
    this.remaining = 18;
    this.alpha = 0.65;
    this.visible = true;
  }

  update(dt: number): void {
    this.remaining = Math.max(0, this.remaining - dt);
    this.alpha = 0.65 * this.remaining / 18;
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
  readonly shield: Sprite;
  readonly flame = new Graphics().poly([-19, 0, -14, 65, -9, 0]).fill(0xffffff)
    .poly([9, 0, 14, 65, 19, 0]).fill(0xffffff);
  private paintMask: Sprite;

  constructor(texture: Texture, paint: Texture, shield: Texture, skin: Skin) {
    super();
    const hull = new Sprite(texture);
    hull.anchor.set(0.5);
    hull.scale.set(84 / texture.orig.width);
    const mask = new Sprite(paint);
    mask.anchor.set(0.5);
    mask.scale.copyFrom(hull.scale);
    this.paintMask = mask;
    this.shield = new Sprite(shield);
    this.shield.anchor.set(0.5);
    this.shield.width = this.shield.height = 118;
    this.flame.position.set(0, 35);
    this.nose.position.set(0, -45);
    this.leftWing.position.set(-22, -10);
    this.rightWing.position.set(22, -10);
    this.addChild(this.flame, this.shield, hull, mask, this.nose, this.leftWing, this.rightWing);
    this.setSkin(skin);
  }

  setSkin(skin: Skin): void {
    this.paintMask.tint = skinColors[skin];
    this.flame.tint = skinColors[skin];
  }
}
