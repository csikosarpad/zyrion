import { Container, Sprite } from 'pixi.js';
import type { ProjectileKind } from '@/types/weapon';
import type { EnemyDamageTarget } from '@/game/enemies/EnemyCombat';
import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import type { ProjectileVisual } from '@/game/visuals';
import type { PlayerSpecial, Weapon } from '@/types/weapon';
import type { ProjectileHitResult } from '@/game/enemies/EnemyCombat';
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
  remainingDistance: number;
  weapon: Weapon | null;
  laserHit: boolean;
  sprite: Sprite;
  glow: Sprite;
}

export interface ProjectileSystemCallbacks {
  damagePlayer: (damage: number) => void;
  hitEnemy: (enemy: EnemyDamageTarget, damage: number, shieldMultiplier?: number) => boolean;
  projectileHit?: (enemy: EnemyDamageTarget, damage: number, shieldMultiplier: number) => ProjectileHitResult;
  killEnemy: (enemy: EnemyActor) => void;
  hitGate: (
    x1: number, y1: number, x2: number, y2: number, damage: number, maximumTime: number, minimumTime: number,
    impact: { x: number; y: number },
  ) => boolean;
  shouldStop: () => boolean;
}

export class ProjectileSystem {
  readonly pool: Pool<PooledProjectile>;
  private readonly gateImpact = { x: 0, y: 0 };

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
        vx: 0, vy: 0, previousX: 0, previousY: 0, remainingDistance: Infinity, weapon: null, laserHit: false,
      };
    }, 'projectiles');
  }

  fire(
    x: number, y: number, vx: number, vy: number, kind: ProjectileKind, damage: number, width = 1,
    weapon: Weapon | null = null, maximumDistance = Infinity,
  ): void {
    const bullet = this.pool.acquire();
    if (!bullet) return;
    const visual = this.visuals[kind];
    Object.assign(bullet, {
      kind,
      hostile: kind !== 'playerPlasma' && kind !== 'playerKinetic' && kind !== 'playerLaser',
      damage, vx, vy, previousX: x, previousY: y, remainingDistance: maximumDistance, weapon, laserHit: false,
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
      const speed = Math.hypot(bullet.vx, bullet.vy);
      const duration = speed > 0 ? Math.min(horizon, bullet.remainingDistance / speed) : horizon;
      if (segmentHitsCircle(bullet.sprite.x, bullet.sprite.y,
        bullet.sprite.x + bullet.vx * duration, bullet.sprite.y + bullet.vy * duration,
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
      const speed = Math.hypot(bullet.vx, bullet.vy);
      const travelTime = speed > 0 ? Math.min(dt, bullet.remainingDistance / speed) : dt;
      bullet.sprite.x += bullet.vx * travelTime;
      bullet.sprite.y += bullet.vy * travelTime;
      if (Number.isFinite(bullet.remainingDistance)) {
        bullet.remainingDistance = Math.max(0, bullet.remainingDistance - speed * travelTime);
      }
      bullet.glow.position.copyFrom(bullet.sprite.position);
      if (bullet.hostile) {
        if (segmentHitsCircle(bullet.previousX, bullet.previousY, bullet.sprite.x, bullet.sprite.y,
          player.x, player.y, CORE_CONFIG.player.collisionRadius)) {
          this.callbacks.damagePlayer(bullet.damage);
          bullet.active = false;
        }
      } else {
        this.hitEnemies(bullet, enemies);
      }
      if (bullet.remainingDistance === 0) bullet.active = false;
      if (bullet.sprite.y < -50 || bullet.sprite.y > CORE_CONFIG.viewport.height + 50
        || bullet.sprite.x < -50 || bullet.sprite.x > CORE_CONFIG.viewport.width + 50) {
        if (!bullet.hostile && bullet.kind === 'playerLaser' && bullet.weapon?.heatFocus && !bullet.laserHit) {
          this.resetLaserHeat();
        }
        bullet.active = false;
      }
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
    this.resetLaserHeat();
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

  private hitEnemies(bullet: PooledProjectile, enemies: readonly EnemyDamageTarget[]): void {
    let earliestAllowed = 0;
    for (let hitCount = 0; hitCount <= enemies.length; hitCount++) {
      let target: EnemyDamageTarget | null = null;
      let first = 1;
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const entry = segmentCircleEntry(bullet.previousX - enemy.previousX, bullet.previousY - enemy.previousY,
          bullet.sprite.x - enemy.sprite.x, bullet.sprite.y - enemy.sprite.y, 0, 0,
          enemy.radius + (bullet.weapon?.collisionRadius ?? 0));
        if (entry === null || entry < earliestAllowed || entry > first) continue;
        target = enemy;
        first = entry;
      }
      if (this.callbacks.hitGate(
        bullet.previousX, bullet.previousY, bullet.sprite.x, bullet.sprite.y, bullet.damage, first, earliestAllowed, this.gateImpact,
      )) {
        const weapon = bullet.weapon;
        if (weapon?.splashRadius && weapon.splashDamageMultiplier) {
          this.hitSplash(null, enemies, bullet.damage * weapon.splashDamageMultiplier, weapon,
            this.gateImpact.x, this.gateImpact.y);
        }
        this.resetLaserHeatForMiss(bullet);
        bullet.active = false;
        return;
      }
      if (!target) return;

      const weapon = bullet.weapon;
      const shieldMultiplier = weapon?.shieldMultiplier ?? 1;
      const damage = weapon?.heatFocus && bullet.kind === 'playerLaser'
        ? this.laserDamage(target, bullet.damage) : bullet.damage;
      if (weapon?.piercing && !this.callbacks.projectileHit) {
        throw new Error('Piercing projectiles require a projectileHit callback.');
      }
      const result = this.callbacks.projectileHit
        ? this.callbacks.projectileHit(target, damage, shieldMultiplier)
        : {
          destroyed: this.callbacks.hitEnemy(target, damage, shieldMultiplier),
          remainingDamage: 0,
          applied: true,
        };
      if (!result.applied) {
        this.resetLaserHeatForMiss(bullet);
        bullet.active = false;
        return;
      }
      if (bullet.kind === 'playerLaser' && weapon?.heatFocus) {
        bullet.laserHit = true;
        this.recordLaserHit(target);
      }
      if (result.destroyed) {
        this.callbacks.killEnemy(target);
        if (this.callbacks.shouldStop()) {
          bullet.active = false;
          return;
        }
      }
      if (weapon?.splashRadius && weapon.splashDamageMultiplier) {
        this.hitSplash(target, enemies, damage * weapon.splashDamageMultiplier, weapon, target.sprite.x, target.sprite.y);
      }

      if (!weapon?.piercing || !result.destroyed || result.remainingDamage <= 0 || this.callbacks.shouldStop()) {
        bullet.active = false;
        return;
      }
      bullet.damage = result.remainingDamage;
      earliestAllowed = first;
    }
  }

  private hitSplash(
    source: EnemyDamageTarget | null, enemies: readonly EnemyDamageTarget[], damage: number, weapon: Weapon,
    x: number, y: number,
  ): void {
    const radius = weapon.splashRadius!;
    const radiusSquared = radius * radius;
    for (const enemy of enemies) {
      if (!enemy.active || enemy === source) continue;
      const dx = enemy.sprite.x - x;
      const dy = enemy.sprite.y - y;
      if (dx * dx + dy * dy > radiusSquared) continue;
      if (this.callbacks.hitEnemy(enemy, damage, weapon.shieldMultiplier)
        && enemy.active) this.callbacks.killEnemy(enemy);
      if (this.callbacks.shouldStop()) return;
    }
  }

  private laserDamage(target: EnemyDamageTarget, damage: number): number {
    return this.laserHeatTarget === target && this.laserHeatSpawnId === target.spawnId
      && this.laserHeatHits >= CORE_CONFIG.weapons.primary.laserHeatHits
      ? damage * CORE_CONFIG.weapons.primary.laserHeatDamageMultiplier : damage;
  }

  private recordLaserHit(target: EnemyDamageTarget): void {
    if (this.laserHeatTarget === target && this.laserHeatSpawnId === target.spawnId) this.laserHeatHits++;
    else {
      this.laserHeatTarget = target;
      this.laserHeatSpawnId = target.spawnId;
      this.laserHeatHits = 1;
    }
  }

  private resetLaserHeatForMiss(bullet: PooledProjectile): void {
    if (bullet.kind === 'playerLaser' && bullet.weapon?.heatFocus) this.resetLaserHeat();
  }

  private resetLaserHeat(): void {
    this.laserHeatTarget = null;
    this.laserHeatHits = 0;
  }

  private laserHeatTarget: EnemyDamageTarget | null = null;
  private laserHeatSpawnId = 0;
  private laserHeatHits = 0;
}
