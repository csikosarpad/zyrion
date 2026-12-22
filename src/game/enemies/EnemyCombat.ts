import type { Texture } from 'pixi.js';
import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import { applyDefenseDamage, enemyProfileFor } from '@/game/rules';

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

  hit(enemy: EnemyDamageTarget, damage: number): boolean {
    const color = enemy.shield > 0 ? 0x70edff : 0xffb05c;
    applyDefenseDamage(enemy, damage);
    enemy.hitGlow.flash(enemy.sprite.texture, color);
    return enemy.health <= 0;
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
