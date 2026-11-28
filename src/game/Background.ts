import { Container, Graphics, Sprite, TilingSprite, Texture, type Renderer } from 'pixi.js';
import { HEIGHT, WIDTH } from './rules';

export class Background extends Container {
  private floor: TilingSprite;
  private chunks: { terrain: Container; lights: Container }[] = [];
  private lightLayer = new Container();
  private lights: { sprite: Graphics; phase: number }[] = [];
  private pulseTime = 0;
  private stars: Sprite[] = [];
  private textures: Texture[] = [];

  constructor(renderer: Renderer, accent: number) {
    super();
    const tile = new Graphics().rect(0, 0, 180, 240).fill(0x0b1527)
      .rect(8, 8, 164, 224).stroke({ color: 0x172c41, width: 2 })
      .rect(87, 0, 6, 240).fill({ color: accent, alpha: 0.11 })
      .rect(0, 119, 180, 2).fill(0x1a354a);
    const texture = renderer.generateTexture({ target: tile });
    tile.destroy();
    this.textures.push(texture);
    this.floor = new TilingSprite({ texture, width: WIDTH, height: HEIGHT });
    this.addChild(this.floor);
    for (let i = 0; i < 3; i++) {
      const chunk = new Container();
      const lights = new Container();
      chunk.y = (i - 1) * HEIGHT;
      lights.y = chunk.y;
      this.decorate(chunk, lights, accent, i);
      this.chunks.push({ terrain: chunk, lights });
      this.addChild(chunk);
      this.lightLayer.addChild(lights);
    }
    this.addChild(this.lightLayer);
    for (let i = 0; i < 45; i++) {
      const star = new Sprite({ texture: Texture.WHITE });
      star.tint = accent;
      star.alpha = 0.3 + Math.random() * 0.3;
      star.width = 1 + Math.random() * 2;
      star.height = 4 + Math.random() * 9;
      star.position.set(Math.random() * WIDTH, Math.random() * HEIGHT);
      this.stars.push(star);
      this.addChild(star);
    }
  }

  private decorate(chunk: Container, lights: Container, accent: number, chunkIndex: number): void {
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0;
      const x = side ? -25 : WIDTH - 120;
      const y = Math.floor(i / 2) * 200;
      const building = new Graphics().roundRect(x + 15, y + 18, 160, 160, 5).fill({ color: 0x000000, alpha: 0.45 })
        .poly([x, y, x + 135, y, x + 155, y + 25, x + 155, y + 160, x, y + 160])
        .fill(0x18283e).stroke({ color: 0x32435a, width: 2 })
        .rect(x + 12, y + 12, 110, 100).fill(0x111e30)
        .rect(x + 135, y + 25, 12, 125).fill(0x0c1626);
      chunk.addChild(building);
      const light = new Graphics();
      for (let j = 0; j < 5; j++) {
        light.rect(x + 17 + j * 19, y + 122, 15, 11).fill({ color: accent, alpha: 0.12 })
          .rect(x + 20 + j * 19, y + 125, 9, 5).fill(accent);
      }
      for (const [width, alpha] of [[12, 0.06], [6, 0.16], [2, 1]] as const) {
        light.moveTo(x + 15, y + 145).lineTo(x + 105, y + 145).lineTo(x + 125, y + 125)
          .stroke({ color: accent, width, alpha });
      }
      light.blendMode = 'add';
      const phase = i * 1.7 + chunkIndex * 0.8;
      light.alpha = 0.38 + 0.12 * Math.sin(phase);
      lights.addChild(light);
      this.lights.push({ sprite: light, phase });
    }
  }

  update(dt: number): void {
    this.floor.tilePosition.y = (this.floor.tilePosition.y + dt * 1.3) % 240;
    this.pulseTime = (this.pulseTime + dt / 60 * 1.4) % (Math.PI * 2);
    for (const light of this.lights) {
      light.sprite.alpha = 0.38 + 0.12 * Math.sin(this.pulseTime + light.phase);
    }
    for (const { terrain: chunk, lights } of this.chunks) {
      chunk.y += dt * 2.2;
      if (chunk.y >= HEIGHT) {
        chunk.y -= HEIGHT * 3;
        chunk.x = Math.random() * 12 - 6;
      }
      lights.position.copyFrom(chunk.position);
    }
    for (const star of this.stars) {
      star.y += dt * (4 + star.width);
      if (star.y > HEIGHT) { star.y -= HEIGHT; star.x = Math.random() * WIDTH; }
    }
  }

  dispose(): void {
    this.destroy({ children: true });
    for (const texture of this.textures) texture.destroy(true);
  }
}
