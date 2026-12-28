export type ShotSound = 'plasma' | 'triplePlasma' | 'enemyLaser' | 'enemyPlasma' | 'bossLaser' | 'bossCannon' | 'turretCannon' | 'sentinelWave';
export const primaryWeaponKinds = ['kinetic', 'plasma', 'laser'] as const;
export const secondaryWeaponKinds = ['energyWave', 'bomb'] as const;
export const playerWeaponKinds = [...primaryWeaponKinds, ...secondaryWeaponKinds] as const;
export type PrimaryWeaponKind = (typeof primaryWeaponKinds)[number];
export type SecondaryWeaponKind = (typeof secondaryWeaponKinds)[number];
export type PlayerWeaponKind = PrimaryWeaponKind | SecondaryWeaponKind;
export type WeaponTiers = Record<PlayerWeaponKind, number>;
export interface LoadoutDps {
  primary: number;
  secondary: number;
  total: number;
}
export function isPrimaryWeapon(value: unknown): value is PrimaryWeaponKind {
  return primaryWeaponKinds.some(kind => kind === value);
}
export function isSecondaryWeapon(value: unknown): value is SecondaryWeaponKind {
  return secondaryWeaponKinds.some(kind => kind === value);
}
export function isPlayerWeapon(value: unknown): value is PlayerWeaponKind {
  return isPrimaryWeapon(value) || isSecondaryWeapon(value);
}
export type ProjectileKind = 'playerPlasma' | 'playerKinetic' | 'playerLaser' | 'laser' | 'greenLaser' | 'plasma' | 'heavyPlasma' | 'flak' | 'turretBolt';
export type WaveOrientation = 'side' | 'forward' | 'straightForward' | 'backward' | 'straightBackward' | 'leftForward' | 'rightForward';
export type HostileWeaponKind = 'laser' | 'plasma' | 'bossFan' | 'bossCannon' | 'flak'
  | 'plasmaSpread' | 'doubleFlak' | 'laserRing' | 'tripleCannon' | 'greenLaser' | 'reactorFan' | 'wideCannon' | 'reactorPlasma' | 'bossAssault'
  | 'raiderLaser' | 'ambushPlasma';

export interface HostileWeapon {
  pattern: 'aimed' | 'radial';
  projectile: ProjectileKind;
  damage: number;
  cooldown: number;
  speed: number;
  shots: number;
  spread: number;
  sound: ShotSound;
  range?: number;
}

export interface EnemyLoadout {
  primary: HostileWeaponKind;
  secondary: HostileWeaponKind | null;
}

export interface Weapon {
  projectile: ProjectileKind;
  damage: number;
  cooldown: number;
  speed: number;
  barrels: number;
  sound: ShotSound;
  collisionRadius?: number;
  splashRadius?: number;
  splashDamageMultiplier?: number;
  shieldMultiplier?: number;
  piercing?: boolean;
  heatFocus?: boolean;
}

export interface SecondaryWeapon {
  damage: number;
  cooldown: number;
  range: number;
  delay: number;
  sound: ShotSound;
}

export interface PlayerSpecial {
  active: boolean;
  kind: SecondaryWeaponKind;
  orientation: WaveOrientation;
  age: number;
  x: number;
  y: number;
  previousDistance: number;
  distance: number;
  hits: number[];
}

export interface Projectile {
  active: boolean;
  kind: ProjectileKind;
  hostile: boolean;
  damage: number;
  vx: number;
  vy: number;
  previousX: number;
  previousY: number;
}
