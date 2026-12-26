import type { HostileWeaponKind } from '@/types/weapon';
import type { DefenseState } from '@/types/game-state';

export type SpecialEnemyKind = 'raider' | 'backstabber' | 'hook';
export type EnemyKind = 'scout' | 'fighter' | 'heavy' | 'bomber' | SpecialEnemyKind | 'turret' | 'boss';
export function isSpecialEnemyKind(kind: EnemyKind): kind is SpecialEnemyKind {
  return kind === 'raider' || kind === 'backstabber' || kind === 'hook';
}
export const enemyFleetKinds = ['harbor', 'fortress', 'reactor', 'antarctic'] as const;
export type EnemyFleet = (typeof enemyFleetKinds)[number];
export const enemyVariantKinds = ['dart', 'winged', 'gunship'] as const;
export type EnemyVariant = (typeof enemyVariantKinds)[number];

export interface EnemyScaling {
  healthMultiplier: number;
  damageMultiplier: number;
  cooldownMultiplier: number;
}

export interface Enemy extends DefenseState {
  active: boolean;
  spawnId: number;
  previousX: number;
  previousY: number;
  kind: EnemyKind;
  weapon: HostileWeaponKind;
  secondaryWeapon: HostileWeaponKind | null;
  radius: number;
  age: number;
  originX: number;
  evadeCooldown: number;
  evadeRemaining: number;
  evadeDirection: number;
  cooldown: number;
  secondaryCooldown: number;
  assaultCooldown: number;
  spectrumCooldown: number;
  damageMultiplier: number;
  cooldownMultiplier: number;
}
