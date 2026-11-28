import { Container, Graphics, Sprite, type Renderer, type Texture } from 'pixi.js';
import type { Skin } from '../types/game-state';

export const skinColors: Record<Skin, number> = { cyan: 0x50edff, violet: 0xb877ff, gold: 0xffce70 };

export function shipTexture(renderer: Renderer, enemy = false): Texture {
  const g = new Graphics();
  g.poly([0, -48, 14, -13, 42, 25, 40, 40, 15, 27, 9, 43, -9, 43, -15, 27, -40, 40, -42, 25, -14, -13])
    .fill(enemy ? 0x39253e : 0x7194ad).stroke({ color: 0xb3d6df, width: 2 });
  g.poly([0, -35, 8, -6, 7, 27, 0, 35, -7, 27, -8, -6]).fill(enemy ? 0xff6686 : 0xd1e4e9);
  g.poly([0, -21, 5, -7, 4, 8, -4, 8, -5, -7]).fill(0x12213a).stroke({ color: 0x54cadb, width: 1 });
  g.moveTo(-17, 5).lineTo(-31, 26).moveTo(17, 5).lineTo(31, 26).stroke({ color: 0x1c344d, width: 4 });
  const texture = renderer.generateTexture({ target: g });
  g.destroy();
  return texture;
}

export function bulletTexture(renderer: Renderer): Texture {
  const g = new Graphics().ellipse(7, 20, 7, 20).fill({ color: 0x47eaff, alpha: 0.2 })
    .ellipse(7, 20, 3, 17).fill(0xffffff);
  const texture = renderer.generateTexture({ target: g });
  g.destroy();
  return texture;
}

export class Ship extends Container {
  readonly nose = new Container();
  readonly leftWing = new Container();
  readonly rightWing = new Container();
  readonly shield = new Graphics().circle(0, 0, 59).stroke({ color: 0x54eaff, width: 2, alpha: 0.45 });
  readonly flame = new Graphics().poly([-5, 0, 0, 65, 5, 0]).fill(0x70edff);

  constructor(texture: Texture, skin: Skin) {
    super();
    const hull = new Sprite(texture);
    hull.anchor.set(0.5);
    const mask = new Graphics().poly([-17, 5, -31, 31, -20, 23]).fill(skinColors[skin])
      .poly([17, 5, 31, 31, 20, 23]).fill(skinColors[skin]);
    this.flame.position.set(0, 35);
    this.nose.position.set(0, -45);
    this.leftWing.position.set(-22, -10);
    this.rightWing.position.set(22, -10);
    this.addChild(this.flame, this.shield, hull, mask, this.nose, this.leftWing, this.rightWing);
  }
}
