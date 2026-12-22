import type { PlayerSpecial, SecondaryWeapon, ShotSound } from '@/types/weapon';
import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import type { EnemyDamageTarget } from '@/game/enemies/EnemyCombat';
import { playerSpecialHits } from '@/game/rules';

export interface SpecialHitCallbacks {
  hitEnemy: (enemy: EnemyDamageTarget, damage: number) => boolean;
  killEnemy: (enemy: EnemyActor) => void;
  hitGate: (effect: PlayerSpecial, damage: number) => void;
  clearHostileProjectiles: (effect: PlayerSpecial) => void;
  shot: (sound: ShotSound) => void;
  shouldStop: () => boolean;
}

export class SpecialHitSystem {
  constructor(
    private readonly weapon: SecondaryWeapon | null,
    private readonly callbacks: SpecialHitCallbacks,
  ) {}

  resolve(effect: PlayerSpecial, enemies: readonly (EnemyDamageTarget | undefined)[] | null): void {
    if (!enemies || !this.weapon || this.callbacks.shouldStop()) return;
    if (effect.kind === 'bomb') this.callbacks.shot(this.weapon.sound);
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy || !enemy.active || effect.hits[i] === enemy.spawnId) continue;
      if (!playerSpecialHits(effect, enemy.previousX, enemy.previousY,
        enemy.sprite.x, enemy.sprite.y, enemy.radius)) continue;
      effect.hits[i] = enemy.spawnId;
      if (this.callbacks.hitEnemy(enemy, this.weapon.damage)) this.callbacks.killEnemy(enemy);
      if (this.callbacks.shouldStop()) return;
    }
    this.callbacks.hitGate(effect, this.weapon.damage);
    if (effect.kind === 'energyWave') this.callbacks.clearHostileProjectiles(effect);
  }
}
