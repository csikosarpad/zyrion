import type { Texture } from 'pixi.js';
import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import { applyEnemyDamage, enemyProfileFor } from '@/game/rules';

export interface ProjectileHitResult {
  destroyed: boolean;
  remainingDamage: number;
  applied: boolean;
}

export interface EnemyDamageTarget extends EnemyActor {
  sprite: EnemyActor['sprite'] & { texture: Texture };
  hitGlow: EnemyActor['hitGlow'] & {
    flash(texture: Texture, color: number, duration?: number, protectFlash?: boolean): void;
  };
}

export interface EnemyCombatCallbacks {
  turretDestroyed: (enemy: EnemyActor) => void;
  explode: (enemy: EnemyActor) => void;
  reward: (credits: number, enemy: EnemyActor) => void;
  bossDestroyed: (enemy: EnemyActor) => void;
}

export class EnemyCombat {
  constructor(private readonly callbacks: EnemyCombatCallbacks) {}

  hit(enemy: EnemyDamageTarget, damage: number, shieldMultiplier = 1): boolean {
    return this.applyHit(enemy, damage, shieldMultiplier).destroyed;
  }

  hitProjectile(enemy: EnemyDamageTarget, damage: number, shieldMultiplier = 1): ProjectileHitResult {
    return this.applyHit(enemy, damage, shieldMultiplier);
  }

  private applyHit(enemy: EnemyDamageTarget, damage: number, shieldMultiplier: number): ProjectileHitResult {
    const color = enemy.shield > 0 ? 0x70edff : 0xffb05c;
    const remainingDamage = applyEnemyDamage(enemy, damage, shieldMultiplier);
    enemy.hitGlow.flash(enemy.sprite.texture, color);
    const destroyed = enemy.health <= 0;
    return { destroyed, remainingDamage: destroyed ? remainingDamage : 0, applied: true };
  }

  remove(enemy: EnemyActor, killed: boolean): void {
    enemy.active = false;
    enemy.sprite.visible = false;
    enemy.paint.visible = false;
    enemy.head.visible = enemy.headPaint.visible = enemy.shadow.visible = enemy.baseLight.visible = false;
    enemy.hitGlow.reset();
    if (!killed) return;
    if (enemy.kind === 'turret') this.callbacks.turretDestroyed(enemy);
    if (enemy.kind !== 'boss') this.callbacks.explode(enemy);
    this.callbacks.reward(enemyProfileFor(enemy.kind).reward, enemy);
    if (enemy.kind === 'boss') this.callbacks.bossDestroyed(enemy);
  }
}
