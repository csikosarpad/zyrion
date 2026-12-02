import { Application, type Ticker } from 'pixi.js';
import type { Skin } from '@/types/game-state';
import { loadHangarSpriteAssets, type HangarSpriteAssets } from '@/game/SpriteAssets';
import { Ship } from '@/game/visuals';
import { CORE_CONFIG } from '@/game/config/config';

export class HangarPreview {
  private app = new Application();
  private host: HTMLElement;
  private skin: Skin;
  private ship: Ship | null = null;
  private assets: HangarSpriteAssets | null = null;
  private initialized = false;
  private disposed = false;
  private animationTime = 0;

  constructor(host: HTMLElement, skin: Skin) {
    this.host = host;
    this.skin = skin;
  }

  async init(): Promise<void> {
    await this.app.init({
      width: 320, height: 320, backgroundAlpha: 0, antialias: true, autoStart: false,
      resolution: Math.min(window.devicePixelRatio, 2), autoDensity: true,
    });
    this.initialized = true;
    if (this.disposed) { this.app.destroy(true, { children: true }); return; }
    const assets = await loadHangarSpriteAssets();
    if (this.disposed) { assets.destroy(); return; }
    this.assets = assets;
    this.ship = new Ship(assets.player, assets.paint, assets.shield, this.skin);
    this.ship.position.set(160, 160);
    this.ship.scale.set(2.4);
    this.ship.flame.scale.y = 0.36;
    this.ship.shield.visible = false;
    this.app.stage.addChild(this.ship);
    this.app.canvas.style.width = '100%';
    this.app.canvas.style.height = '100%';
    this.host.appendChild(this.app.canvas);
    this.app.renderer.render(this.app.stage);
    this.app.ticker.add(this.animate);
    this.app.start();
  }

  private animate = (ticker: Ticker): void => {
    if (!this.ship || this.disposed) return;
    this.animationTime = (this.animationTime + Math.min(ticker.deltaTime, CORE_CONFIG.timing.maximumDeltaTime)
      / CORE_CONFIG.timing.framesPerSecond) % (Math.PI * 2);
    this.ship.position.set(160 + Math.sin(this.animationTime) * 8, 160 + Math.sin(this.animationTime * 2) * 6);
    this.ship.flame.scale.y = 0.36 + Math.sin(this.animationTime * 24) * 0.04;
  };

  setSkin(skin: Skin): void {
    this.skin = skin;
    this.ship?.setSkin(skin);
    if (this.ship && !this.disposed) this.app.renderer.render(this.app.stage);
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (!this.initialized) return;
    this.app.destroy(true, { children: true });
    this.assets?.destroy();
  }
}
