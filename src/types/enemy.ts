import type { HostileWeaponKind } from './weapon';
import type { DefenseState } from './game-state';

export type EnemyKind = 'scout' | 'fighter' | 'turret' | 'boss';
export const enemyFleetKinds = ['harbor', 'fortress', 'reactor'] as const;
export type EnemyFleet = (typeof enemyFleetKinds)[number];

export interface EnemyScaling {
  healthMultiplier: number;
  damageMultiplier: number;
  cooldownMultiplier: number;
}

export interface Enemy extends DefenseState {
  active: boolean;
  kind: EnemyKind;
  weapon: HostileWeaponKind;
  secondaryWeapon: HostileWeaponKind | null;
  radius: number;
  age: number;
  originX: number;
  cooldown: number;
  secondaryCooldown: number;
  damageMultiplier: number;
  cooldownMultiplier: number;
}
