import type { HostileWeaponKind } from './weapon';

export type EnemyKind = 'scout' | 'fighter' | 'turret' | 'boss';

export interface EnemyScaling {
  healthMultiplier: number;
  damageMultiplier: number;
  cooldownMultiplier: number;
}

export interface Enemy {
  active: boolean;
  kind: EnemyKind;
  weapon: HostileWeaponKind;
  secondaryWeapon: HostileWeaponKind | null;
  health: number;
  maxHealth: number;
  radius: number;
  age: number;
  originX: number;
  cooldown: number;
  secondaryCooldown: number;
  damageMultiplier: number;
  cooldownMultiplier: number;
}
