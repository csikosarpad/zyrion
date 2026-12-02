import { terrainFloorKinds, terrainPropKinds, terrainStructureKinds, type Level } from '../types/game-state.ts';
import { MAX_ENEMY_POOL_SIZE, WIDTH } from './rules.ts';
import { enemyFleetKinds, enemyVariantKinds, type EnemyFleet } from '../types/enemy.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function isWave(value: unknown, fleet: EnemyFleet, duration: number): value is Level['waves'][number] {
  if (!isRecord(value) || !isFiniteNumber(value.at) || value.at < 0 || value.at >= duration
    || !isFiniteNumber(value.count) || !Number.isInteger(value.count)
    || value.count < 1 || value.count > MAX_ENEMY_POOL_SIZE
    || (value.kind !== 'scout' && value.kind !== 'fighter' && value.kind !== 'heavy'
      && value.kind !== 'bomber' && value.kind !== 'turret')) return false;

  const variant = value.variant;
  return variant === undefined || (fleet === 'reactor'
    && enemyVariantKinds.some(kind => kind === variant)
    && value.kind === (variant === 'dart' ? 'scout' : 'fighter'));
}

function isLocalizedText(value: unknown): value is Level['name'] {
  return isRecord(value)
    && ['hu', 'en', 'de'].every(language =>
      typeof value[language] === 'string' && value[language].trim().length > 0);
}

function isGate(value: unknown, duration: number): value is Level['gates'][number] {
  if (!isRecord(value) || (value.mode !== 'constant' && value.mode !== 'periodic')
    || !isFiniteNumber(value.at) || value.at < 0 || value.at >= duration
    || !isFiniteNumber(value.left) || !isFiniteNumber(value.right)
    || value.left < 32 || value.right > WIDTH - 32 || value.left >= value.right) return false;

  return value.mode !== 'constant' || value.right - value.left + 68 <= WIDTH * 0.6;
}

export function isValidLevel(value: unknown): value is Level {
  if (!isRecord(value) || !isRecord(value.terrain)) return false;
  const terrain = value.terrain;
  const fleet = enemyFleetKinds.find(kind => kind === value.fleet);
  const duration = value.duration;

  if (!fleet || !isFiniteNumber(value.id) || !Number.isInteger(value.id) || value.id < 1
    || !isLocalizedText(value.name) || !isLocalizedText(value.biome)
    || !isFiniteNumber(value.accent) || !Number.isInteger(value.accent) || value.accent < 0 || value.accent > 0xffffff
    || typeof value.backgroundColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.backgroundColor)
    || !isFiniteNumber(duration) || duration <= 0
    || !isFiniteNumber(value.bossHealth) || value.bossHealth <= 0
    || !Array.isArray(terrain.props) || !Array.isArray(terrain.structures)
    || !Array.isArray(value.waves) || !Array.isArray(value.gates)
    || !terrainFloorKinds.some(floor => floor === terrain.floor)
    || !terrain.props.every(name => terrainPropKinds.some(kind => kind === name))
    || !terrain.structures.every(name => terrainStructureKinds.some(kind => kind === name))) return false;

  if (terrain.decorations === 'clouds') {
    if (terrain.props.length !== 0 || terrain.structures.length !== 0) return false;
  } else if (terrain.decorations !== 'props' || terrain.props.length === 0 || terrain.structures.length !== 6) {
    return false;
  }

  let previousWaveAt = -Infinity;
  for (const wave of value.waves) {
    if (!isWave(wave, fleet, duration) || wave.at < previousWaveAt) return false;
    previousWaveAt = wave.at;
  }

  let previousGateAt = -Infinity;
  for (const gate of value.gates) {
    if (!isGate(gate, duration) || gate.at < previousGateAt) return false;
    previousGateAt = gate.at;
  }
  return true;
}

export function validateLevelCatalog(data: unknown): Level[] {
  if (!Array.isArray(data) || data.length === 0) throw new Error('Level catalog must be a non-empty array.');
  const result: Level[] = [];
  for (const [index, value] of data.entries()) {
    if (!isValidLevel(value)) throw new Error(`Invalid level at index ${index} (expected id ${index + 1}).`);
    if (value.id !== index + 1) throw new Error(`Level at index ${index} must have id ${index + 1}.`);
    result.push(value);
  }
  return result;
}

export const levels: Level[] = [];

export async function loadLevelCatalog(url: string): Promise<void> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Level catalog request failed: HTTP ${response.status}.`);
  const parsed: unknown = await response.json();
  const validated = validateLevelCatalog(parsed);
  levels.length = 0;
  for (const level of validated) levels.push(level);
}
