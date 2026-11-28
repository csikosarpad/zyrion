import { Container, Graphics, Sprite, TilingSprite, Texture, type Renderer } from 'pixi.js';
import { HEIGHT, TERRAIN_SCROLL_SPEED, WIDTH } from './rules';
import type { SpriteAssets } from './SpriteAssets';

interface TerrainObject { body: Sprite; shadow: Sprite; light: Sprite; phase: number }
interface Chunk { terrain: Container; lights: Container; props: TerrainObject[] }

export class Background extends Container {
  private floor: TilingSprite;
  private chunks: Chunk[] = [];
  private lightLayer = new Container();
  private lights: TerrainObject[] = [];
  private pulseTime = 0;
  private stars: Sprite[] = [];
  private textures: Texture[] = [];
  private assets: SpriteAssets;
  private accent: number;

  constructor(renderer: Renderer, accent: number, assets: SpriteAssets) {
    super();
    this.assets = assets;
    this.accent = accent;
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
      const props = this.decorate(chunk, lights);
      this.randomize(props);
      this.chunks.push({ terrain: chunk, lights, props });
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

  private decorate(chunk: Container, lights: Container): TerrainObject[] {
    const prop = this.assets.props[0];
    if (!prop) throw new Error('Missing terrain sprite');
    const props: TerrainObject[] = [];
    for (let i = 0; i < 12; i++) {
      const building = new Sprite(prop.body);
      building.alpha = 0.4;
      const shadow = new Sprite(prop.body);
      shadow.tint = 0x000000;
      shadow.alpha = 0.4;
      chunk.addChild(shadow, building);
      const light = new Sprite(prop.light);
      light.tint = this.accent;
      light.blendMode = 'add';
      lights.addChild(light);
      const object = { body: building, shadow, light, phase: 0 };
      props.push(object);
      this.lights.push(object);
    }
    return props;
  }

  private randomize(props: TerrainObject[]): void {
    for (let i = 0; i < props.length; i++) {
      const object = props[i];
      const prop = this.assets.props[Math.floor(Math.random() * this.assets.props.length)];
      if (!object || !prop) throw new Error('Missing terrain sprite');
      object.body.texture = object.shadow.texture = prop.body;
      object.light.texture = prop.light;
      const size = 90 + Math.random() * 65;
      object.body.scale.set(Math.min(size / prop.body.orig.width, size / prop.body.orig.height));
      const cellWidth = WIDTH / 3;
      const cellHeight = HEIGHT / 4;
      const x = (i % 3) * cellWidth + 25 + Math.random() * (cellWidth - object.body.width - 50);
      const y = Math.floor(i / 3) * cellHeight + 25 + Math.random() * (cellHeight - object.body.height - 50);
      object.body.position.set(x, y);
      object.shadow.position.set(x + 15, y + 18);
      object.shadow.scale.copyFrom(object.body.scale);
      object.light.position.copyFrom(object.body.position);
      object.light.scale.copyFrom(object.body.scale);
      object.phase = Math.random() * Math.PI * 2;
      object.light.alpha = 0.28 + 0.08 * Math.sin(this.pulseTime + object.phase);
    }
  }

  update(dt: number): void {
    this.floor.tilePosition.y = (this.floor.tilePosition.y + dt * 1.3) % 240;
    this.pulseTime = (this.pulseTime + dt / 60 * 1.4) % (Math.PI * 2);
    for (const light of this.lights) {
      light.light.alpha = 0.28 + 0.08 * Math.sin(this.pulseTime + light.phase);
    }
    for (const { terrain: chunk, lights, props } of this.chunks) {
      chunk.y += dt * TERRAIN_SCROLL_SPEED;
      if (chunk.y >= HEIGHT) {
        chunk.y -= HEIGHT * 3;
        this.randomize(props);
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
