import { Container, Sprite } from 'pixi.js';
import type { ProjectileKind } from '@/types/weapon';
import type { EnemyDamageTarget } from '@/game/enemies/EnemyCombat';
import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import type { ProjectileVisual } from '@/game/visuals';
import type { PlayerSpecial } from '@/types/weapon';
import { Pool } from '@/game/shared/Pool';
import { playerSpecialHits, segmentCircleEntry, segmentHitsCircle } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';

export interface PooledProjectile {
  active: boolean;
  kind: ProjectileKind;
  hostile: boolean;
  damage: number;
  vx: number;
  vy: number;
  previousX: number;
  previousY: number;
  sprite: Sprite;
  glow: Sprite;
}

export interface ProjectileSystemCallbacks {
  damagePlayer: (damage: number) => void;
  hitEnemy: (enemy: EnemyDamageTarget, damage: number) => boolean;
  killEnemy: (enemy: EnemyActor) => void;
  hitGate: (
    x1: number, y1: number, x2: number, y2: number, damage: number, maximumTime: number,
  ) => boolean;
  shouldStop: () => boolean;
}

export class ProjectileSystem {
  readonly pool: Pool<PooledProjectile>;

  constructor(
    private readonly visuals: Record<ProjectileKind, ProjectileVisual>,
    bulletLayer: Container,
    glowLayer: Container,
    private readonly callbacks: ProjectileSystemCallbacks,
  ) {
    const defaultProjectile = visuals.playerPlasma;
    this.pool = new Pool(CORE_CONFIG.pools.projectiles, () => {
      const sprite = new Sprite(defaultProjectile.core);
      const glow = new Sprite(defaultProjectile.glow);
      sprite.anchor.set(0.5);
      glow.anchor.set(0.5);
      sprite.visible = false;
      glow.visible = false;
      glow.blendMode = 'add';
      glow.alpha = 0.7;
      glowLayer.addChild(glow);
      bulletLayer.addChild(sprite);
      return {
        active: false, kind: 'playerPlasma', sprite, glow, hostile: false, damage: 0,
        vx: 0, vy: 0, previousX: 0, previousY: 0,
      };
    }, 'projectiles');
  }

  fire(x: number, y: number, vx: number, vy: number, kind: ProjectileKind, damage: number, width = 1): void {
    const bullet = this.pool.acquire();
    if (!bullet) return;
    const visual = this.visuals[kind];
    Object.assign(bullet, {
      kind,
      hostile: kind !== 'playerPlasma' && kind !== 'playerKinetic' && kind !== 'playerLaser',
      damage, vx, vy, previousX: x, previousY: y,
    });
    bullet.sprite.texture = visual.core;
    bullet.glow.texture = visual.glow;
    bullet.sprite.position.set(x, y);
    bullet.glow.position.set(x, y);
    bullet.sprite.scale.set(width, 1);
    bullet.glow.scale.set(width, 1);
    bullet.sprite.tint = 0xffffff;
    bullet.glow.tint = visual.color;
    bullet.sprite.rotation = Math.atan2(vx, -vy);
    bullet.glow.rotation = bullet.sprite.rotation;
    bullet.sprite.visible = true;
    bullet.glow.visible = true;
  }

  hasImminentThreat(playerX: number, playerY: number): boolean {
    const horizon = CORE_CONFIG.pickups.threatHorizon;
    for (const bullet of this.pool.items) {
      if (!bullet.active || !bullet.hostile) continue;
      if (segmentHitsCircle(bullet.sprite.x, bullet.sprite.y,
        bullet.sprite.x + bullet.vx * horizon, bullet.sprite.y + bullet.vy * horizon,
        playerX, playerY, CORE_CONFIG.player.collisionRadius)) return true;
    }
    return false;
  }

  update(
    dt: number,
    enemies: readonly EnemyDamageTarget[],
    player: { x: number; y: number },
  ): void {
    for (const bullet of this.pool.items) {
      if (!bullet.active) continue;
      bullet.previousX = bullet.sprite.x;
      bullet.previousY = bullet.sprite.y;
      bullet.sprite.x += bullet.vx * dt;
      bullet.sprite.y += bullet.vy * dt;
      bullet.glow.position.copyFrom(bullet.sprite.position);
      if (bullet.hostile) {
        if (segmentHitsCircle(bullet.previousX, bullet.previousY, bullet.sprite.x, bullet.sprite.y,
          player.x, player.y, CORE_CONFIG.player.collisionRadius)) {
          this.callbacks.damagePlayer(bullet.damage);
          bullet.active = false;
        }
      } else {
        let target: EnemyDamageTarget | null = null;
        let first = 1;
        for (const enemy of enemies) {
          if (!enemy.active) continue;
          const entry = segmentCircleEntry(bullet.previousX - enemy.previousX, bullet.previousY - enemy.previousY,
            bullet.sprite.x - enemy.sprite.x, bullet.sprite.y - enemy.sprite.y, 0, 0, enemy.radius);
          if (entry === null || entry > first) continue;
          target = enemy;
          first = entry;
        }
        if (this.callbacks.hitGate(bullet.previousX, bullet.previousY, bullet.sprite.x, bullet.sprite.y, bullet.damage, first)) {
          bullet.active = false;
        } else if (target) {
          const killed = this.callbacks.hitEnemy(target, bullet.damage);
          bullet.active = false;
          if (killed) this.callbacks.killEnemy(target);
        }
      }
      if (bullet.sprite.y < -50 || bullet.sprite.y > CORE_CONFIG.viewport.height + 50
        || bullet.sprite.x < -50 || bullet.sprite.x > CORE_CONFIG.viewport.width + 50) bullet.active = false;
      bullet.sprite.visible = bullet.active;
      bullet.glow.visible = bullet.active;
      if (this.callbacks.shouldStop()) return;
    }
  }

  sweepHostileProjectiles(effect: PlayerSpecial): void {
    const sweepRadius = CORE_CONFIG.weapons.playerSpecial.waveProjectileSweepRadius;
    for (const bullet of this.pool.items) {
      if (!bullet.active || !bullet.hostile) continue;
      if (!playerSpecialHits(effect, bullet.previousX, bullet.previousY,
        bullet.sprite.x, bullet.sprite.y, sweepRadius)) continue;
      bullet.active = false;
      bullet.sprite.visible = false;
      bullet.glow.visible = false;
    }
  }

  clear(): void {
    for (const bullet of this.pool.items) {
      bullet.active = false;
      bullet.sprite.visible = false;
      bullet.glow.visible = false;
    }
  }

  dispose(): void {
    for (const visual of Object.values(this.visuals)) {
      visual.core.destroy(true);
      visual.glow.destroy(true);
    }
  }
}
