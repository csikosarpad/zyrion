export type ShotSound = 'plasma' | 'triplePlasma' | 'enemyLaser' | 'bossCannon';

export interface Weapon {
  damage: number;
  cooldown: number;
  speed: number;
  barrels: number;
  sound: ShotSound;
}

export interface Projectile {
  active: boolean;
  hostile: boolean;
  damage: number;
  vx: number;
  vy: number;
  previousX: number;
  previousY: number;
}
