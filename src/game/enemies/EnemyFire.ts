import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import type { HostileWeaponKind, ProjectileKind, ShotSound } from '@/types/weapon';
import { hostileShotAngle, hostileWeaponFor } from '@/game/rules';

interface EnemyFireCallbacks {
  projectile: (x: number, y: number, vx: number, vy: number, kind: ProjectileKind, damage: number) => void;
  shot: (sound: ShotSound) => void;
}

export class EnemyFire {
  constructor(private readonly callbacks: EnemyFireCallbacks) {}

  fire(enemy: EnemyActor, kind: HostileWeaponKind, player: { x: number; y: number }): void {
    const weapon = hostileWeaponFor(kind);
    const turret = enemy.kind === 'turret';
    const angle = turret ? Math.PI - enemy.head.rotation : Math.atan2(player.x - enemy.sprite.x, player.y - enemy.sprite.y);
    const muzzle = (enemy.head.texture.orig.height / 2 - (enemy.head.texture.trim?.y ?? 0))
      * enemy.head.scale.y;
    const x = enemy.sprite.x + (turret ? Math.sin(enemy.head.rotation) * muzzle : 0);
    const y = enemy.sprite.y + (turret ? -Math.cos(enemy.head.rotation) * muzzle : weapon.pattern === 'radial' ? 0 : 35);
    for (let i = 0; i < weapon.shots; i++) {
      const a = hostileShotAngle(weapon, angle, enemy.age, i);
      const barrel = kind === 'doubleFlak' ? (i - 0.5) * 18 : 0;
      this.callbacks.projectile(x + Math.cos(angle) * barrel, y - Math.sin(angle) * barrel,
        Math.sin(a) * weapon.speed, Math.cos(a) * weapon.speed, weapon.projectile,
        Math.round(weapon.damage * enemy.damageMultiplier));
    }
    this.callbacks.shot(weapon.sound);
  }
}
