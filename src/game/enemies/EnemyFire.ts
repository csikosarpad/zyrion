import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import type { HostileWeaponKind, ProjectileKind, ShotSound } from '@/types/weapon';
import { hostileShotAngle, hostileWeaponFor } from '@/game/rules';

interface EnemyFireCallbacks {
  projectile: (x: number, y: number, vx: number, vy: number, kind: ProjectileKind, damage: number, range?: number) => void;
  shot: (sound: ShotSound) => void;
}

export class EnemyFire {
  constructor(private readonly callbacks: EnemyFireCallbacks) {}

  fire(enemy: EnemyActor, kind: HostileWeaponKind, player: { x: number; y: number }): void {
    const weapon = hostileWeaponFor(kind);
    const turret = enemy.kind === 'turret';
    const angle = turret ? Math.PI - enemy.head.rotation : enemy.kind === 'raider'
      ? (player.x < enemy.sprite.x ? -Math.PI / 2 : Math.PI / 2)
      : Math.atan2(player.x - enemy.sprite.x, player.y - enemy.sprite.y);
    const muzzle = (enemy.head.texture.orig.height / 2 - (enemy.head.texture.trim?.y ?? 0))
      * enemy.head.scale.y;
    const x = enemy.sprite.x + (turret ? Math.sin(enemy.head.rotation) * muzzle
      : enemy.kind === 'hook' ? -Math.sin(enemy.sprite.rotation) * 35 : 0);
    const y = enemy.sprite.y + (turret ? -Math.cos(enemy.head.rotation) * muzzle
      : weapon.pattern === 'radial' || enemy.kind === 'raider' || enemy.kind === 'backstabber' ? 0
        : enemy.kind === 'hook' ? Math.cos(enemy.sprite.rotation) * 35 : 35);
    for (let i = 0; i < weapon.shots; i++) {
      const a = hostileShotAngle(weapon, angle, enemy.age, i);
      const barrel = kind === 'doubleFlak' ? (i - 0.5) * 18 : 0;
      this.callbacks.projectile(x + Math.cos(angle) * barrel, y - Math.sin(angle) * barrel,
        Math.sin(a) * weapon.speed, Math.cos(a) * weapon.speed, weapon.projectile,
        Math.round(weapon.damage * enemy.damageMultiplier), weapon.range);
    }
    this.callbacks.shot(weapon.sound);
  }
}
