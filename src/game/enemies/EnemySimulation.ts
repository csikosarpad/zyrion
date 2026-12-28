import type { Enemy, EnemyFleet } from '@/types/enemy';
import { isSpecialEnemyKind } from '@/types/enemy';
import { specialEnemyCanFire, specialEnemyEscaped, updateSpecialEnemyMotion, type SpecialEnemyMotion } from '@/game/enemies/SpecialEnemyMotion';
import type { HostileWeaponKind } from '@/types/weapon';
import { CORE_CONFIG } from '@/game/config/config';
import {
  BOSS_CHASE_SPEED, BOSS_CONTACT_DAMAGE_PER_SECOND, ENEMY_ESCAPE_Y, HEIGHT, WIDTH, bossCombatPhase,
  bossHoverOffset, circleContactFraction, clamp, enemyHorizontalOffset, enemyProfileFor,
  hostileWeaponFor, SPECTRAL_COOLDOWN, turnTowards,
} from '@/game/rules';

interface Position {
  x: number;
  y: number;
  set(x: number, y: number): void;
  copyFrom(point: { x: number; y: number }): void;
}

interface Scale {
  x: number;
  y: number;
  copyFrom(scale: { x: number; y: number }): void;
}

interface EnemyDisplay {
  x: number;
  y: number;
  rotation: number;
  visible: boolean;
  alpha: number;
  position: Position;
  scale: Scale;
  texture: { orig: { height: number }; trim?: { y: number } | null };
}

interface EnemyHitGlow {
  position: Position;
  rotation: number;
  update(dt: number): void;
  reset(): void;
}

export interface EnemyActor extends Enemy {
  specialMotion: SpecialEnemyMotion;
  sprite: EnemyDisplay;
  paint: EnemyDisplay;
  head: EnemyDisplay;
  headPaint: EnemyDisplay;
  shadow: EnemyDisplay;
  baseLight: EnemyDisplay;
  hitGlow: EnemyHitGlow;
}

export interface EnemySimulationCallbacks {
  moveEvasive: (enemy: EnemyActor, x: number, dt: number, rawX: number) => number;
  fireWeapon: (enemy: EnemyActor, weapon: HostileWeaponKind) => void;
  launchBomberBomb: (enemy: EnemyActor) => void;
  launchSpectralWave: (enemy: EnemyActor) => void;
  damagePlayer: (damage: number, continuous?: boolean) => void;
  removeEnemy: (enemy: EnemyActor, killed: boolean) => void;
  shouldStop: () => boolean;
}

export class EnemySimulation {
  constructor(private readonly fleet: EnemyFleet, private readonly callbacks: EnemySimulationCallbacks) {}

  update(
    enemies: readonly EnemyActor[],
    dt: number,
    elapsed: number,
    player: { x: number; y: number },
    previousPlayerX: number,
    previousPlayerY: number,
  ): void {
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      enemy.age += dt;
      const boss = enemy.kind === 'boss';
      const turret = enemy.kind === 'turret';
      const assault = boss && bossCombatPhase(enemy.health, enemy.maxHealth) >= 1;
      const oldX = enemy.sprite.x;
      const oldY = enemy.sprite.y;
      enemy.previousX = oldX;
      enemy.previousY = oldY;
      if (isSpecialEnemyKind(enemy.kind)) {
        updateSpecialEnemyMotion(enemy.specialMotion, dt, player.y);
        enemy.sprite.position.set(enemy.specialMotion.x, enemy.specialMotion.y);
        if (enemy.kind === 'hook') {
          enemy.sprite.x = this.callbacks.moveEvasive(enemy, enemy.specialMotion.x, dt, enemy.specialMotion.x);
          enemy.specialMotion.x = enemy.sprite.x;
        }
        enemy.sprite.rotation = enemy.specialMotion.rotation;
      } else if (assault) {
        const dx = player.x - oldX;
        const dy = player.y - oldY;
        const distance = Math.hypot(dx, dy);
        const step = Math.min(distance, BOSS_CHASE_SPEED * dt);
        if (distance > 0) {
          enemy.sprite.x = clamp(oldX + dx / distance * step,
            CORE_CONFIG.boss.movement.left, WIDTH - CORE_CONFIG.boss.movement.rightInset);
          enemy.sprite.y = clamp(oldY + dy / distance * step, Math.min(0, oldY),
            HEIGHT - CORE_CONFIG.boss.movement.bottomInset);
        }
      } else {
        enemy.sprite.y = boss
          ? enemy.age >= CORE_CONFIG.boss.entryAge
            ? CORE_CONFIG.boss.targetY + bossHoverOffset(this.fleet, enemy.age)
            : Math.min(CORE_CONFIG.boss.targetY, enemy.sprite.y + dt * CORE_CONFIG.boss.approachSpeed)
          : enemy.sprite.y + dt * enemyProfileFor(enemy.kind).speed;
        const x = enemy.originX + enemyHorizontalOffset(enemy.kind, this.fleet, enemy.age);
        const baseX = enemy.kind === 'fighter' && this.fleet === 'fortress' ? clamp(x, 45, WIDTH - 45) : x;
        enemy.sprite.x = this.callbacks.moveEvasive(enemy, baseX, dt, x);
      }
      if (turret) this.updateTurret(enemy, dt, player);
      else if (enemy.baseLight.visible) {
        enemy.baseLight.position.copyFrom(enemy.sprite.position);
        enemy.baseLight.rotation = enemy.sprite.rotation;
        enemy.baseLight.alpha = 0.2 + 0.08 * (1 + Math.sin(elapsed * 0.12 + enemy.spawnId));
      }
      if (enemy.paint.visible) {
        enemy.paint.position.copyFrom(enemy.sprite.position);
        enemy.paint.rotation = enemy.sprite.rotation;
      }
      enemy.hitGlow.position.copyFrom(enemy.sprite.position);
      enemy.hitGlow.rotation = enemy.sprite.rotation;
      enemy.hitGlow.update(dt);
      enemy.cooldown -= dt;
      if (enemy.secondaryWeapon) enemy.secondaryCooldown -= dt;
      if (enemy.cooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80
        && (!isSpecialEnemyKind(enemy.kind) || specialEnemyCanFire(enemy.specialMotion, player.x, player.y))) {
        if (enemy.kind === 'bomber') this.callbacks.launchBomberBomb(enemy);
        else this.callbacks.fireWeapon(enemy, enemy.weapon);
        const cooldown = enemy.kind === 'bomber'
          ? CORE_CONFIG.bomber.cooldown : hostileWeaponFor(enemy.weapon).cooldown;
        enemy.cooldown = (boss ? Math.max(CORE_CONFIG.boss.minimumRageCooldown,
          cooldown - (1 - enemy.health / enemy.maxHealth) * CORE_CONFIG.boss.rageCooldownReduction)
          : cooldown) * enemy.cooldownMultiplier;
      }
      if (enemy.secondaryWeapon && enemy.secondaryCooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80) {
        this.callbacks.fireWeapon(enemy, enemy.secondaryWeapon);
        enemy.secondaryCooldown = hostileWeaponFor(enemy.secondaryWeapon).cooldown * enemy.cooldownMultiplier;
      }
      if (assault) {
        enemy.assaultCooldown -= dt;
        if (enemy.assaultCooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80) {
          this.callbacks.fireWeapon(enemy, 'bossAssault');
          enemy.assaultCooldown = hostileWeaponFor('bossAssault').cooldown * enemy.cooldownMultiplier;
        }
        if (bossCombatPhase(enemy.health, enemy.maxHealth) === 2) {
          enemy.spectrumCooldown -= dt;
          if (enemy.spectrumCooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80) {
            this.callbacks.launchSpectralWave(enemy);
            enemy.spectrumCooldown = SPECTRAL_COOLDOWN;
          }
        }
        const contact = circleContactFraction(previousPlayerX - oldX, previousPlayerY - oldY,
          player.x - enemy.sprite.x, player.y - enemy.sprite.y,
          enemy.radius + CORE_CONFIG.boss.contactRadiusPadding);
        if (contact > 0) {
          this.callbacks.damagePlayer(BOSS_CONTACT_DAMAGE_PER_SECOND * enemy.damageMultiplier
            * contact * dt / CORE_CONFIG.timing.framesPerSecond, true);
        }
        if (this.callbacks.shouldStop()) return;
      } else if (Math.hypot(enemy.sprite.x - player.x, enemy.sprite.y - player.y)
        < enemy.radius + CORE_CONFIG.player.collisionRadius) {
        this.callbacks.damagePlayer(Math.round(25 * enemy.damageMultiplier));
        if (this.callbacks.shouldStop()) return;
        if (!boss && !turret && enemy.kind !== 'hook') this.callbacks.removeEnemy(enemy, false);
      }
      if (isSpecialEnemyKind(enemy.kind) ? specialEnemyEscaped(enemy.specialMotion) : enemy.sprite.y > ENEMY_ESCAPE_Y) {
        this.callbacks.removeEnemy(enemy, false);
      }
    }
  }

  updateTurret(enemy: EnemyActor, dt: number, player: { x: number; y: number }): void {
    const target = Math.atan2(player.x - enemy.sprite.x, enemy.sprite.y - player.y);
    enemy.head.rotation = turnTowards(enemy.head.rotation, target, 0.04 * dt);
    enemy.head.position.copyFrom(enemy.sprite.position);
    enemy.headPaint.position.copyFrom(enemy.head.position);
    enemy.headPaint.rotation = enemy.head.rotation;
    enemy.headPaint.scale.copyFrom(enemy.head.scale);
    enemy.baseLight.position.copyFrom(enemy.head.position);
    enemy.baseLight.rotation = enemy.head.rotation;
    enemy.baseLight.scale.copyFrom(enemy.head.scale);
    enemy.shadow.position.set(enemy.sprite.x + 15, enemy.sprite.y + 18);
  }
}
