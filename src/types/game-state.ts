export type RunPhase = 'waves' | 'boss' | 'outro' | 'won' | 'lost';
export type Skin = 'cyan' | 'violet' | 'gold';
export type Upgrade = 'weapon' | 'armor' | 'generator';

export interface Progress {
  credits: number;
  unlockedLevel: number;
  weapon: number;
  armor: number;
  generator: number;
  skins: Skin[];
  skin: Skin;
}

export interface RunResult {
  won: boolean;
  level: number;
  score: number;
}

export interface Wave {
  at: number;
  count: number;
  kind: 'scout' | 'fighter' | 'turret';
}

export interface Level {
  id: number;
  name: string;
  biome: string;
  accent: number;
  duration: number;
  bossHealth: number;
  waves: Wave[];
}
