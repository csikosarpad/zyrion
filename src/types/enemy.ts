export interface Enemy {
  active: boolean;
  kind: 'scout' | 'fighter' | 'boss';
  health: number;
  maxHealth: number;
  radius: number;
  age: number;
  originX: number;
  cooldown: number;
}
