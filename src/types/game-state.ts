export type RunPhase = 'waves' | 'boss' | 'outro' | 'won' | 'lost';
export type DemoSkill = 'beginner' | 'advanced' | 'expert';
export type PickupKind = 'energy' | 'shield';
export type Skin = 'cyan' | 'violet' | 'gold';
export type Upgrade = 'weapon' | 'secondaryWeapon' | 'armor' | 'generator';
export const terrainFloorKinds = ['industrial', 'crystalline', 'volcanic', 'antarctic'] as const;
export type TerrainFloorKind = (typeof terrainFloorKinds)[number];

export const terrainPropKinds = [
  'crate_small', 'crate_medium', 'crate_stack', 'crate_large', 'generator', 'radar_left',
  'bunker', 'platform', 'cargo_crate', 'cooling_tower', 'tank_cluster', 'solar_array', 'pipe_platform',
  'ice_rock', 'ice_cluster', 'ice_spire', 'snow_bank', 'ice_arch', 'research_station',
  'camp_tent', 'communications', 'solar_station', 'cargo_containers', 'ice_barrier',
] as const;
export type TerrainPropKind = (typeof terrainPropKinds)[number];
export const terrainStructureKinds = ['platform', 'ventRound', 'ventSquare', 'panel', 'arrows'] as const;
export type TerrainStructureKind = (typeof terrainStructureKinds)[number];

export type RewardClaimSet = Partial<Record<string, 1 | 2>>;

export const difficultyIds = ['easy', 'normal', 'hard', 'nightmare'] as const;
export type Difficulty = (typeof difficultyIds)[number];

export interface DifficultyMultipliers {
  healthPercent: number;
  damagePercent: number;
  rewardPercent: number;
}

export interface RewardRulesSnapshot {
  version: 1;
  algorithm: 'scaled-floor-then-repeat-floor';
  completedRewards: 'none';
  baseRewards: Record<'scout' | 'fighter' | 'heavy' | 'bomber' | 'turret' | 'boss' | 'gate', number>;
  difficultyPercent: Record<Difficulty, number>;
  repeatCreditPercent: number;
  repeatXpPercent: number;
}

export interface RunRewardEvidence {
  rules: RewardRulesSnapshot;
  defeatedTargets: string[];
}

export interface DifficultyProgress {
  rewardClaims: Partial<Record<string, RewardClaimSet>>;
  unlockedLevel: number;
  completedLevels: number[];
}

export interface CampaignProgress {
  version: 1;
  unlockedDifficulties: Difficulty[];
  difficulties: Record<Difficulty, DifficultyProgress>;
}

export interface RunCampaign {
  difficulty: Difficulty;
  levelIds: readonly number[];
  contentHash: string;
}

export interface Progress {
  credits: number;
  xp: number;
  campaignProgress: CampaignProgress;
  weaponTiers: WeaponTiers;
  armor: number;
  generator: number;
  skins: Skin[];
  skin: Skin;
  primaryWeapon: PrimaryWeaponKind;
  secondaryWeapon: SecondaryWeaponKind | null;
  ownedWeapons: PlayerWeaponKind[];
}

export interface RunEarnings {
  credits: number;
  xp: number;
  claims: RewardClaimSet;
}

export interface RunDefeatStats {
  defeated: number;
  total: number;
}

export interface RunResult {
  won: boolean;
  level: number;
  score: number;
  defeats: RunDefeatStats;
}

export interface LocalRunRecord extends RunResult {
  id: string;
  difficulty: Difficulty;
  contentHash: string;
  credits: number;
  xp: number;
  official: boolean;
}

export const spawnZones = ['left', 'center', 'right', 'full'] as const;
export type SpawnZone = (typeof spawnZones)[number];

export interface Wave {
  id?: string;
  at: number;
  count: number;
  kind: 'scout' | 'fighter' | 'heavy' | 'bomber' | 'turret';
  variant?: EnemyVariant;
  zone?: SpawnZone;
}

export interface EnergyGateWave {
  id?: string;
  at: number;
  left: number;
  right: number;
  mode: 'constant' | 'periodic';
}

export type GateSide = 'left' | 'right';
export interface EnergyGateDefense {
  leftHealth: number;
  rightHealth: number;
  disabled: boolean;
}

export type ExplosionKind = 'ship' | 'electric' | 'plasma' | 'terrain';
export interface ExplosionState {
  active: boolean;
  age: number;
  size: number;
  kind: ExplosionKind;
  ground: boolean;
}

export interface DefenseState {
  health: number;
  maxHealth: number;
  shield: number;
  maxShield: number;
}

export interface SpectralPattern {
  gapCount: 4 | 6 | 8;
  gapWidth: number;
  rotationSpeed: number;
  delay: number;
}

export interface GameHudState {
  score: number;
  defeats: RunDefeatStats;
  levelName: LocalizedText;
  weaponTier: number;
  weaponPower: number;
  primaryWeapon: PrimaryWeaponKind;
  secondaryWeapon: SecondaryWeaponKind | null;
  secondaryCooldown: number;
  waveOrientation: WaveOrientation;
  paused: boolean;
  countdown: number;
  phase: RunPhase;
  won: boolean;
  player: DefenseState;
  boss: DefenseState | null;
}

export interface LocalizedText {
  hu: string;
  en: string;
  de: string;
}

export interface Level {
  id: number;
  name: LocalizedText;
  biome: LocalizedText;
  accent: number;
  backgroundColor: string;
  fleet: EnemyFleet;
  terrain: {
    floor: TerrainFloorKind;
    decorations: 'props' | 'clouds';
    props: TerrainPropKind[];
    structures: TerrainStructureKind[];
  };
  duration: number;
  bossHealth: number;
  waves: Wave[];
  gates: EnergyGateWave[];
}
import type { EnemyFleet, EnemyVariant } from '@/types/enemy';
import type { PlayerWeaponKind, PrimaryWeaponKind, SecondaryWeaponKind, WaveOrientation, WeaponTiers } from '@/types/weapon';

