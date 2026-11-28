export type ShotSound = 'plasma' | 'triplePlasma' | 'enemyLaser' | 'enemyPlasma' | 'bossLaser' | 'bossCannon' | 'turretCannon';
export type ProjectileKind = 'playerPlasma' | 'laser' | 'plasma' | 'heavyPlasma' | 'flak';
export type HostileWeaponKind = 'laser' | 'plasma' | 'bossFan' | 'bossCannon' | 'flak';

export interface HostileWeapon {
  projectile: ProjectileKind;
  damage: number;
  cooldown: number;
  speed: number;
  shots: number;
  spread: number;
  sound: ShotSound;
}

export interface EnemyLoadout {
  primary: HostileWeaponKind;
  secondary: HostileWeaponKind | null;
}

export interface Weapon {
  damage: number;
  cooldown: number;
  speed: number;
  barrels: number;
  sound: ShotSound;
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
