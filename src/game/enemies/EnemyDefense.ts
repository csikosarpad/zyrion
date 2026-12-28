import type { EnemyDamageTarget } from '@/game/enemies/EnemyCombat';
import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import type { PooledProjectile } from '@/game/combat/ProjectileSystem';
import { CORE_CONFIG } from '@/game/config/config';
import { clamp, enemyProfileFor, segmentCircleEntry } from '@/game/rules';
import { hookRadius } from '@/game/enemies/SpecialEnemyMotion';

export class EnemyDefense {
  constructor(private readonly level: number, private readonly random: () => number = Math.random,
    private readonly onBlock: (enemy: EnemyDamageTarget) => void = () => {}) {}

  block(enemy: EnemyDamageTarget): boolean {
    if (enemy.kind !== 'turret' && enemy.kind !== 'bomber') return false;
    const config = CORE_CONFIG.enemies.defense[enemy.kind];
    if (this.random() >= Math.min(config.max, config.base + (this.level - 1) * config.perLevel)) return false;
    enemy.hitGlow.flash(enemy.sprite.texture, 0x4aa2ff, undefined, true);
    this.onBlock(enemy);
    return true;
  }

  move(enemy: EnemyActor, x: number, dt: number, projectiles: readonly PooledProjectile[], rawX = x): number {
    if (enemy.kind !== 'scout' && enemy.kind !== 'fighter' && enemy.kind !== 'hook') return x;
    const hook = enemy.kind === 'hook';
    const config = hook ? CORE_CONFIG.enemies.defense.hookEvasion : CORE_CONFIG.enemies.defense.evasion;
    enemy.evadeCooldown = Math.max(0, enemy.evadeCooldown - dt);
    if (enemy.evadeRemaining <= 0 && enemy.evadeCooldown <= 0) {
      let first = Infinity;
      let threatX = 0;
      const speedY = hook && dt > 0 ? (enemy.sprite.y - enemy.previousY) / dt : enemyProfileFor(enemy.kind).speed;
      const speedX = hook && dt > 0 ? (x - enemy.previousX) / dt : 0;
      for (const bullet of projectiles) {
        if (!bullet.active || bullet.hostile) continue;
        const time = segmentCircleEntry(bullet.sprite.x - x, bullet.sprite.y - enemy.sprite.y,
          bullet.sprite.x - x + (bullet.vx - speedX) * config.horizon,
          bullet.sprite.y - enemy.sprite.y + (bullet.vy - speedY) * config.horizon,
          0, 0, enemy.radius);
        if (time === null || time >= first) continue;
        first = time;
        threatX = bullet.sprite.x + bullet.vx * config.horizon * time;
      }
      if (first !== Infinity) {
        enemy.evadeCooldown = config.cooldown;
        if (this.random() < Math.min(config.max, config.base + (this.level - 1) * config.perLevel)) {
          const inset = Math.max(45, enemy.radius);
          let direction = threatX === x ? (x < CORE_CONFIG.viewport.width / 2 ? 1 : -1) : (threatX < x ? 1 : -1);
          const position = hook ? enemy.specialMotion.originX : x;
          const minimum = inset + (hook && enemy.specialMotion.side === -1 ? hookRadius * 2 : 0);
          const maximum = CORE_CONFIG.viewport.width - inset - (hook && enemy.specialMotion.side === 1 ? hookRadius * 2 : 0);
          if ((direction < 0 && position <= minimum) || (direction > 0 && position >= maximum)) direction = -direction;
          enemy.evadeDirection = direction;
          enemy.evadeRemaining = config.duration;
        }
      }
    }
    if (enemy.evadeRemaining <= 0) return x;
    const distance = config.speed * Math.min(dt, enemy.evadeRemaining) * enemy.evadeDirection;
    const inset = Math.max(45, enemy.radius);
    if (hook) {
      const motion = enemy.specialMotion;
      const min = inset + (motion.side === -1 ? hookRadius * 2 : 0);
      const max = CORE_CONFIG.viewport.width - inset - (motion.side === 1 ? hookRadius * 2 : 0);
      const nextOrigin = clamp(motion.originX + distance, min, max);
      const nextX = x + nextOrigin - motion.originX;
      motion.originX = nextOrigin;
      enemy.evadeRemaining = Math.max(0, enemy.evadeRemaining - dt);
      return nextX;
    }
    const nextX = clamp(x + distance, Math.min(x, inset), Math.max(x, CORE_CONFIG.viewport.width - inset));
    enemy.originX += nextX - rawX;
    enemy.evadeRemaining = Math.max(0, enemy.evadeRemaining - dt);
    return nextX;
  }
}
