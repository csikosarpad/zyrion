import { Container, Graphics, Sprite, TilingSprite, Texture, type Renderer } from 'pixi.js';
import { HEIGHT, TERRAIN_SCROLL_SPEED, WIDTH } from '@/game/rules';
import type { SpriteAssets, TerrainProp } from '@/game/assets/SpriteAssets';
import type { Level, TerrainStructureKind } from '@/types/game-state';
import { CORE_CONFIG } from '@/game/config/config';

interface TerrainObject { body: Sprite; shadow: Sprite; light: Sprite; frame: Sprite; phase: number; lightStrength: number }
interface Chunk { terrain: Container; lights: Container; props: TerrainObject[]; structures: TerrainObject[] }

export class Background extends Container {
  readonly ground = new Container();
  readonly air = new Container();
  private floor: TilingSprite;
  private chunks: Chunk[] = [];
  private lightLayer = new Container();
  private lights: TerrainObject[] = [];
  private pulseTime = 0;
  private stars: Sprite[] = [];
  private atmosphere: Sprite[] = [];
  private fog: Sprite[] = [];
  private cloudSpeed = 5.8;
  private footprint: Texture | null = null;
  private textures: Texture[] = [];
  private assets: SpriteAssets;
  private accent: number;
  private props: TerrainProp[];
  private structureKinds: TerrainStructureKind[];

  constructor(renderer: Renderer, level: Level, assets: SpriteAssets) {
    super();
    const accent = level.accent;
    this.assets = assets;
    this.accent = accent;
    this.props = level.terrain.props.map(kind => {
      const texture = assets.props[kind];
      if (!texture) throw new Error(`Missing level prop sprite: ${kind}`);
      return texture;
    });
    this.structureKinds = level.terrain.structures;
    this.floor = new TilingSprite({ texture: assets.floor, width: WIDTH, height: HEIGHT });
    this.addChild(this.ground, this.air);
    this.ground.addChild(this.floor);
    const clouds = level.terrain.decorations === 'clouds';
    if (clouds) {
      if (!assets.clouds) throw new Error('Missing level cloud sprites');
      this.air.addChild(this.createCloudLayer(assets.clouds.low, 5, true));
    } else {
      const frame = new Graphics().roundRect(2, 2, 156, 64, 8).stroke({ color: 0xffffff, width: 2 });
      this.footprint = renderer.generateTexture({ target: frame });
      frame.destroy();
      this.textures.push(this.footprint);
      for (let i = 0; i < 3; i++) {
        const chunk = new Container();
        const lights = new Container();
        chunk.y = (i - 1) * HEIGHT;
        lights.y = chunk.y;
        const props = this.decorate(chunk, lights, 6);
        const structures = this.decorate(chunk, lights, this.structureKinds.length);
        this.randomize(props);
        this.randomizeStructures(structures);
        this.chunks.push({ terrain: chunk, lights, props, structures });
        this.ground.addChild(chunk);
        this.lightLayer.addChild(lights);
      }
    }
    this.ground.addChild(this.lightLayer);
    if (clouds) {
      if (!assets.clouds) throw new Error('Missing level cloud sprites');
      this.cloudSpeed = 4.6;
      this.air.addChild(this.createCloudLayer(assets.clouds.high, 6, false));
    } else {
      const mist = new Graphics();
      for (let i = 8; i >= 1; i--) {
        mist.ellipse(0, 0, 140 + i * 12, 12 + i * 5).fill({ color: 0xffffff, alpha: 0.012 });
      }
      const mistTexture = renderer.generateTexture({ target: mist });
      mist.destroy();
      this.textures.push(mistTexture);
      const atmosphereLayer = new Container();
      for (let i = 0; i < 6; i++) {
        const cloud = new Sprite(mistTexture);
        cloud.anchor.set(0.5);
        cloud.tint = 0x88a1b3;
        cloud.alpha = 0.25;
        cloud.width = 320 + Math.random() * 220;
        cloud.height = 70 + Math.random() * 65;
        cloud.rotation = -0.35;
        cloud.position.set(Math.random() * WIDTH, i * HEIGHT / 3 - HEIGHT / 2);
        atmosphereLayer.addChild(cloud);
        this.atmosphere.push(cloud);
      }
      this.air.addChild(atmosphereLayer);
    }
    for (let i = 0; i < 45; i++) {
      const star = new Sprite({ texture: Texture.WHITE });
      star.tint = accent;
      star.alpha = 0.3 + Math.random() * 0.3;
      star.width = 1 + Math.random() * 2;
      star.height = 4 + Math.random() * 9;
      star.position.set(Math.random() * WIDTH, Math.random() * HEIGHT);
      this.stars.push(star);
      this.air.addChild(star);
    }
  }

  private createCloudLayer(textures: readonly Texture[], count: number, low: boolean): Container {
    const layer = new Container();
    for (let i = 0; i < count; i++) {
      const texture = textures[i % textures.length];
      if (!texture) throw new Error('Missing cloud atlas frame');
      const cloud = new Sprite(texture);
      cloud.anchor.set(0.5);
      cloud.tint = low ? 0x8aa3b0 : 0x9ab7c4;
      cloud.alpha = low ? 0.1 : 0.18;
      if (low) {
        cloud.width = 340 + Math.random() * 120;
        cloud.height = 90 + Math.random() * 40;
      } else {
        cloud.scale.set((texture.orig.width > 400 ? 350 + Math.random() * 120 : 190 + Math.random() * 100) / texture.orig.width);
        cloud.rotation = -0.25;
      }
      cloud.position.set(low ? WIDTH / 2 + (Math.random() - 0.5) * 140 : Math.random() * WIDTH,
        i * HEIGHT * 2 / count - HEIGHT / 2);
      layer.addChild(cloud);
      (low ? this.fog : this.atmosphere).push(cloud);
    }
    return layer;
  }

  private decorate(chunk: Container, lights: Container, count: number): TerrainObject[] {
    const prop = this.props[0];
    if (!prop || !this.footprint) throw new Error('Missing terrain sprite');
    const props: TerrainObject[] = [];
    for (let i = 0; i < count; i++) {
      const building = new Sprite(prop.body);
      building.alpha = 0.4;
      const shadow = new Sprite(prop.body);
      shadow.tint = 0x000000;
      shadow.alpha = 0.5;
      const frame = new Sprite(this.footprint);
      frame.tint = this.accent;
      frame.alpha = 0.12;
      frame.blendMode = 'add';
      chunk.addChild(frame, shadow, building);
      const light = new Sprite(prop.light);
      light.tint = this.accent;
      light.blendMode = 'add';
      lights.addChild(light);
      const object = { body: building, shadow, light, frame, phase: 0, lightStrength: 0.28 };
      props.push(object);
      this.lights.push(object);
    }
    return props;
  }

  private randomize(props: TerrainObject[]): void {
    for (let i = 0; i < props.length; i++) {
      const object = props[i];
      const prop = this.props[Math.floor(Math.random() * this.props.length)];
      if (!object || !prop) throw new Error('Missing terrain sprite');
      object.body.texture = object.shadow.texture = prop.body;
      object.light.texture = prop.light;
      const size = 90 + Math.random() * 65;
      object.body.scale.set(Math.min(size / prop.body.orig.width, size / prop.body.orig.height));
      const cellWidth = WIDTH / 3;
      const cellHeight = HEIGHT / 4;
      const cell = i * 2;
      const x = (cell % 3) * cellWidth + 25 + Math.random() * (cellWidth - object.body.width - 50);
      const y = Math.floor(cell / 3) * cellHeight + 25 + Math.random() * (cellHeight - object.body.height - 50);
      object.body.position.set(x, y);
      object.phase = Math.random() * Math.PI * 2;
      this.align(object);
    }
  }

  private randomizeStructures(objects: TerrainObject[]): void {
    for (let i = 0; i < objects.length; i++) {
      const object = objects[i];
      const kind = this.structureKinds[i];
      if (!object || !kind) throw new Error('Missing structural terrain sprite');
      const prop = this.assets.structures[kind];
      if (!prop) throw new Error(`Missing level structure sprite: ${kind}`);
      object.body.texture = object.shadow.texture = prop.body;
      object.light.texture = prop.light;
      const arrows = kind === 'arrows';
      object.body.anchor.set(0.5);
      object.shadow.anchor.set(0.5);
      object.light.anchor.set(0.5);
      object.body.scale.set((arrows ? 180 : kind === 'panel' ? 180 : 150) / prop.body.orig.width);
      object.body.rotation = arrows ? -Math.PI / 2 : 0;
      object.body.alpha = arrows ? 0.18 : 0.4;
      object.shadow.visible = object.frame.visible = !arrows;
      object.lightStrength = arrows ? 0.16 : 0.12;
      const cell = i * 2 + 1;
      object.body.position.set((cell % 3 + 0.5) * WIDTH / 3 + Math.random() * 24 - 12,
        (Math.floor(cell / 3) + 0.5) * HEIGHT / 4 + Math.random() * 44 - 22);
      object.phase = Math.random() * Math.PI * 2;
      this.align(object);
    }
  }

  private align(object: TerrainObject): void {
    object.shadow.position.set(object.body.x + 15, object.body.y + 18);
    object.shadow.scale.copyFrom(object.body.scale);
    object.light.position.copyFrom(object.body.position);
    object.light.scale.copyFrom(object.body.scale);
    object.shadow.rotation = object.light.rotation = object.body.rotation;
    object.light.alpha = object.lightStrength * (0.8 + 0.2 * Math.sin(this.pulseTime + object.phase));
    object.frame.width = object.body.width + 12;
    object.frame.height = object.body.height * 0.35 + 10;
    object.frame.position.set(object.body.x - object.body.width * object.body.anchor.x - 6,
      object.body.y + object.body.height * (0.65 - object.body.anchor.y));
  }

  update(dt: number): void {
    this.floor.tilePosition.y = (this.floor.tilePosition.y + dt * TERRAIN_SCROLL_SPEED) % this.floor.texture.orig.height;
    this.pulseTime = (this.pulseTime + dt / CORE_CONFIG.timing.framesPerSecond * 1.4) % (Math.PI * 2);
    for (const light of this.lights) {
      light.light.alpha = light.lightStrength * (0.8 + 0.2 * Math.sin(this.pulseTime + light.phase));
    }
    for (const { terrain: chunk, lights, props, structures } of this.chunks) {
      chunk.y += dt * TERRAIN_SCROLL_SPEED;
      if (chunk.y >= HEIGHT) {
        chunk.y -= HEIGHT * 3;
        this.randomize(props);
        this.randomizeStructures(structures);
      }
      lights.position.copyFrom(chunk.position);
    }
    for (const fog of this.fog) {
      fog.y += dt * 0.9;
      fog.x += Math.sin(this.pulseTime + fog.width * 0.01) * dt * 0.06;
      if (fog.y > HEIGHT + fog.height) {
        fog.y -= HEIGHT * 2;
        fog.x = WIDTH / 2 + (Math.random() - 0.5) * 140;
      }
    }
    for (const cloud of this.atmosphere) {
      cloud.y += dt * this.cloudSpeed;
      if (cloud.y > HEIGHT + cloud.height) {
        cloud.y -= HEIGHT * 2;
        cloud.x = Math.random() * WIDTH;
      }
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
