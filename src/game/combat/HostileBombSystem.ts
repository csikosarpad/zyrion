import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { Pool } from '@/game/shared/Pool';
import { playerSpecialHits, steerBomberBomb, HEIGHT, WIDTH } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';
import type { PlayerSpecial } from '@/types/weapon';

const BOMB_WIDTH = 32;
const BOMB_HEIGHT = 96;

interface PlayerTarget {
  x: number;
  y: number;
}

interface HostileBomb {
  active: boolean;
  warning: number;
  age: number;
  velocityX: number;
  velocityY: number;
  damage: number;
  previousX: number;
  previousY: number;
  pendingDetonation: boolean;
  sprite: Sprite;
  indicator: Graphics;
}

interface HostileBombCallbacks {
  damagePlayer: (damage: number) => void;
  explode: (x: number, y: number) => void;
  shot: () => void;
  shouldStop: () => boolean;
}

export class HostileBombSystem extends Container {
  private readonly pool: Pool<HostileBomb>;

  get items(): readonly HostileBomb[] { return this.pool.items; }

  constructor(texture: Texture, private readonly callbacks: HostileBombCallbacks) {
    super();
    this.pool = new Pool(CORE_CONFIG.pools.hostileBombs, () => {
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.width = BOMB_WIDTH;
      sprite.height = BOMB_HEIGHT;
      sprite.visible = false;
      const indicator = new Graphics();
      indicator.visible = false;
      this.addChild(indicator, sprite);
      return {
        active: false, warning: CORE_CONFIG.bomber.warning, age: 0,
        velocityX: 0, velocityY: CORE_CONFIG.bomber.speed, damage: CORE_CONFIG.bomber.damage,
        previousX: 0, previousY: 0, pendingDetonation: false,
        sprite, indicator,
      };
    }, 'hostileBombs');
  }

  launch(x: number, y: number, damageMultiplier: number, player: PlayerTarget | null): void {
    const bomb = this.pool.acquire();
    if (!bomb) return;
    const targetX = player?.x ?? x;
    const targetY = player?.y ?? Math.min(y + 190, HEIGHT - 140);
    const launchY = y + CORE_CONFIG.bomber.launchOffset;
    const dx = targetX - x;
    const dy = targetY - launchY;
    const length = Math.hypot(dx, dy) || 1;
    bomb.warning = CORE_CONFIG.bomber.warning;
    bomb.age = 0;
    bomb.velocityX = dx / length * CORE_CONFIG.bomber.speed;
    bomb.velocityY = dy / length * CORE_CONFIG.bomber.speed;
    bomb.damage = Math.round(CORE_CONFIG.bomber.damage * damageMultiplier);
    bomb.previousX = x;
    bomb.previousY = launchY;
    bomb.pendingDetonation = false;
    bomb.sprite.position.set(x, launchY);
    bomb.sprite.visible = true;
    bomb.sprite.alpha = 1;
    bomb.indicator.position.set(x, targetY);
    bomb.indicator.clear()
      .circle(0, 0, 55).stroke({ color: 0xff4b3d, width: 2, alpha: 0.85 })
      .circle(0, 0, 8).stroke({ color: 0xffc05c, width: 2, alpha: 0.9 })
      .moveTo(-55, 0).lineTo(-38, 0).moveTo(38, 0).lineTo(55, 0)
      .moveTo(0, -55).lineTo(0, -38).moveTo(0, 38).lineTo(0, 55)
      .stroke({ color: 0xff4b3d, width: 3, alpha: 0.85 });
    bomb.indicator.alpha = 1;
    bomb.indicator.visible = true;
    this.callbacks.shot();
  }

  update(deltaTime: number, player: PlayerTarget | null, intercept?: (deltaTime: number) => void): void {
    if (!player) {
      intercept?.(deltaTime);
      return;
    }
    for (const bomb of this.pool.items) {
      if (!bomb.active) continue;
      bomb.previousX = bomb.sprite.x;
      bomb.previousY = bomb.sprite.y;
      if (bomb.warning > 0) {
        bomb.warning -= deltaTime;
        bomb.indicator.position.set(player.x, player.y);
        bomb.indicator.alpha = 0.35 + 0.35 * (1 + Math.sin(bomb.warning * 0.45));
        if (bomb.warning > 0) continue;
        bomb.indicator.visible = false;
      }
      bomb.age += deltaTime;
      const dx = player.x - bomb.sprite.x;
      const dy = player.y - bomb.sprite.y;
      const distance = Math.hypot(dx, dy) || 1;
      const velocity = steerBomberBomb(
        bomb.velocityX, bomb.velocityY, bomb.sprite.x, bomb.sprite.y, player.x, player.y, deltaTime);
      bomb.velocityX = velocity.x;
      bomb.velocityY = velocity.y;
      bomb.sprite.x += bomb.velocityX * deltaTime;
      bomb.sprite.y += bomb.velocityY * deltaTime;
      if (distance > 34 + 20 && bomb.age < CORE_CONFIG.bomber.maximumAge
        && bomb.sprite.x > -50 && bomb.sprite.x < WIDTH + 50
        && bomb.sprite.y > -50 && bomb.sprite.y < HEIGHT + 50) continue;
      if (intercept) bomb.pendingDetonation = true;
      else if (this.detonate(bomb, player)) return;
    }
    if (intercept) {
      intercept(deltaTime);
      if (this.callbacks.shouldStop()) return;
      for (const bomb of this.pool.items) {
        if (bomb.active && bomb.pendingDetonation && this.detonate(bomb, player)) return;
      }
    }
  }

  sweepEnergyWave(effect: PlayerSpecial): void {
    if (effect.kind !== 'energyWave') return;
    const radius = BOMB_WIDTH / 2;
    const offset = (BOMB_HEIGHT - BOMB_WIDTH) / 2;
    for (const bomb of this.pool.items) {
      if (!bomb.active) continue;
      for (let i = -1; i <= 1; i++) {
        const y = i * offset;
        if (!playerSpecialHits(effect, bomb.previousX, bomb.previousY + y,
          bomb.sprite.x, bomb.sprite.y + y, radius)) continue;
        this.deactivate(bomb);
        break;
      }
    }
  }

  private detonate(bomb: HostileBomb, player: PlayerTarget): boolean {
    this.deactivate(bomb);
    this.callbacks.explode(bomb.sprite.x, bomb.sprite.y);
    if (Math.hypot(player.x - bomb.sprite.x, player.y - bomb.sprite.y) <= CORE_CONFIG.bomber.detonationRadius) {
      this.callbacks.damagePlayer(bomb.damage);
      return this.callbacks.shouldStop();
    }
    return false;
  }

  private deactivate(bomb: HostileBomb): void {
    bomb.active = false;
    bomb.pendingDetonation = false;
    bomb.sprite.visible = false;
    bomb.indicator.visible = false;
  }

  clear(): void {
    for (const bomb of this.pool.items) this.deactivate(bomb);
  }
}
