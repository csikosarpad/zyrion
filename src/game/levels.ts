import { spawnZones, terrainFloorKinds, terrainPropKinds, terrainStructureKinds, type Level, type Wave } from '@/types/game-state';
import { ENEMY_ESCAPE_Y, enemyProfileFor, enemySpawnY, MAX_ENEMY_POOL_SIZE, WIDTH } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';
import { calculateLevelCombatPoints, combatBudgetRange } from '@/game/level-budget';
import { enemyFleetKinds, enemyVariantKinds } from '@/types/enemy';
import { zonedWaveBounds } from '@/game/WaveSpawns';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export type LevelValidationIssueCode =
  | 'catalog-array' | 'catalog-empty' | 'object-required' | 'id-positive' | 'id-sequence'
  | 'localized-object' | 'text-required' | 'fleet-invalid' | 'accent-range' | 'color-format'
  | 'positive-number' | 'floor-invalid' | 'decoration-invalid' | 'array-required'
  | 'terrain-kind-invalid' | 'clouds-empty' | 'props-required' | 'structure-count'
  | 'event-object' | 'event-time-number' | 'event-time-negative' | 'event-time-range' | 'event-order'
  | 'event-id' | 'event-id-duplicate'
  | 'wave-count' | 'wave-kind' | 'wave-variant' | 'wave-capacity' | 'wave-zone' | 'wave-zone-capacity' | 'gate-mode' | 'gate-left'
  | 'gate-right' | 'constant-gate-width' | 'combat-budget-low' | 'combat-budget-high';

export interface LevelValidationIssue {
  path: string;
  code: LevelValidationIssueCode;
  params?: Record<string, number>;
}

function collectLocalizedTextIssues(
  value: unknown,
  path: string,
  issues: LevelValidationIssue[],
): void {
  if (!isRecord(value)) {
    issues.push({ path, code: 'localized-object' });
    return;
  }
  for (const language of ['hu', 'en', 'de'] as const) {
    const text = value[language];
    if (typeof text !== 'string' || text.trim().length === 0) {
      issues.push({ path: `${path}.${language}`, code: 'text-required' });
    }
  }
}

function collectLevelIssues(value: unknown, path: string, expectedId?: number): LevelValidationIssue[] {
  const issues: LevelValidationIssue[] = [];
  if (!isRecord(value)) return [{ path, code: 'object-required' }];

  if (!isFiniteNumber(value.id) || !Number.isInteger(value.id) || value.id < 1) {
    issues.push({ path: `${path}.id`, code: 'id-positive' });
  } else if (expectedId !== undefined && value.id !== expectedId) {
    issues.push({ path: `${path}.id`, code: 'id-sequence', params: { expected: expectedId } });
  }

  collectLocalizedTextIssues(value.name, `${path}.name`, issues);
  collectLocalizedTextIssues(value.biome, `${path}.biome`, issues);

  const fleet = enemyFleetKinds.find(kind => kind === value.fleet);
  if (!fleet) issues.push({ path: `${path}.fleet`, code: 'fleet-invalid' });
  if (!isFiniteNumber(value.accent) || !Number.isInteger(value.accent)
    || value.accent < 0 || value.accent > 0xffffff) {
    issues.push({ path: `${path}.accent`, code: 'accent-range' });
  }
  if (typeof value.backgroundColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(value.backgroundColor)) {
    issues.push({ path: `${path}.backgroundColor`, code: 'color-format' });
  }

  const duration = value.duration;
  const durationValid = isFiniteNumber(duration) && duration > 0;
  if (!durationValid) issues.push({ path: `${path}.duration`, code: 'positive-number' });
  if (!isFiniteNumber(value.bossHealth) || value.bossHealth <= 0) {
    issues.push({ path: `${path}.bossHealth`, code: 'positive-number' });
  }

  if (!isRecord(value.terrain)) {
    issues.push({ path: `${path}.terrain`, code: 'object-required' });
  } else {
    const terrain = value.terrain;
    if (!terrainFloorKinds.some(floor => floor === terrain.floor)) {
      issues.push({ path: `${path}.terrain.floor`, code: 'floor-invalid' });
    }

    if (terrain.decorations !== 'clouds' && terrain.decorations !== 'props') {
      issues.push({ path: `${path}.terrain.decorations`, code: 'decoration-invalid' });
    }

    const props = terrain.props;
    if (!Array.isArray(props)) {
      issues.push({ path: `${path}.terrain.props`, code: 'array-required' });
    } else {
      props.forEach((prop, index) => {
        if (!terrainPropKinds.some(kind => kind === prop)) {
          issues.push({ path: `${path}.terrain.props[${index}]`, code: 'terrain-kind-invalid' });
        }
      });
      if (terrain.decorations === 'clouds' && props.length > 0) {
        issues.push({ path: `${path}.terrain.props`, code: 'clouds-empty' });
      }
      if (terrain.decorations === 'props' && props.length === 0) {
        issues.push({ path: `${path}.terrain.props`, code: 'props-required' });
      }
    }

    const structures = terrain.structures;
    if (!Array.isArray(structures)) {
      issues.push({ path: `${path}.terrain.structures`, code: 'array-required' });
    } else {
      structures.forEach((structure, index) => {
        if (!terrainStructureKinds.some(kind => kind === structure)) {
          issues.push({ path: `${path}.terrain.structures[${index}]`, code: 'terrain-kind-invalid' });
        }
      });
      if (terrain.decorations === 'clouds' && structures.length > 0) {
        issues.push({ path: `${path}.terrain.structures`, code: 'clouds-empty' });
      } else if (terrain.decorations === 'props' && structures.length !== 6) {
        issues.push({
          path: `${path}.terrain.structures`,
          code: 'structure-count',
          params: { count: 6 },
        });
      }
    }
  }

  if (!Array.isArray(value.waves)) {
    issues.push({ path: `${path}.waves`, code: 'array-required' });
  } else {
    let previousWaveAt = -Infinity;
    const waveIssuesStart = issues.length;
    const validWaves: Wave[] = [];
    const waveIds = new Set<string>();
    value.waves.forEach((wave, index) => {
      const wavePath = `${path}.waves[${index}]`;
      if (!isRecord(wave)) {
        issues.push({ path: wavePath, code: 'event-object' });
        return;
      }
      const id = wave.id === undefined ? `legacy-wave-${index}` : wave.id;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,48}$/.test(id)) {
        issues.push({ path: `${wavePath}.id`, code: 'event-id' });
      } else if (waveIds.has(id)) {
        issues.push({ path: `${wavePath}.id`, code: 'event-id-duplicate' });
      } else waveIds.add(id);

      if (!isFiniteNumber(wave.at)) {
        issues.push({ path: `${wavePath}.at`, code: 'event-time-number' });
      } else if (wave.at < 0) {
        issues.push({ path: `${wavePath}.at`, code: 'event-time-negative' });
      } else if (durationValid && wave.at >= duration) {
        issues.push({
          path: `${wavePath}.at`,
          code: 'event-time-range',
          ...(durationValid ? { params: { duration } } : {}),
        });
      }
      if (isFiniteNumber(wave.at) && wave.at >= 0) {
        if (wave.at < previousWaveAt) {
          issues.push({ path: `${wavePath}.at`, code: 'event-order' });
        } else {
          previousWaveAt = wave.at;
        }
      }

      if (!isFiniteNumber(wave.count) || !Number.isInteger(wave.count)
        || wave.count < 1 || wave.count > MAX_ENEMY_POOL_SIZE) {
        issues.push({
          path: `${wavePath}.count`,
          code: 'wave-count',
          params: { min: 1, max: MAX_ENEMY_POOL_SIZE },
        });
      }
      if (wave.kind !== 'scout' && wave.kind !== 'fighter' && wave.kind !== 'heavy'
        && wave.kind !== 'bomber' && wave.kind !== 'turret') {
        issues.push({ path: `${wavePath}.kind`, code: 'wave-kind' });
      }

      if (wave.variant !== undefined) {
        const validVariant = fleet === 'reactor'
          && enemyVariantKinds.some(kind => kind === wave.variant)
          && wave.kind === (wave.variant === 'dart' ? 'scout' : 'fighter');
        if (!validVariant) issues.push({ path: `${wavePath}.variant`, code: 'wave-variant' });
      }

      if (wave.zone !== undefined) {
        const zone = spawnZones.find(item => item === wave.zone);
        if (!zone) {
          issues.push({ path: `${wavePath}.zone`, code: 'wave-zone' });
        } else if (isFiniteNumber(wave.count) && Number.isInteger(wave.count)
          && wave.count >= 1 && wave.count <= MAX_ENEMY_POOL_SIZE
          && (wave.kind === 'scout' || wave.kind === 'fighter' || wave.kind === 'heavy'
            || wave.kind === 'bomber' || wave.kind === 'turret')) {
          const bounds = zonedWaveBounds(wave.kind, wave.count, zone);
          if (bounds.max <= bounds.min) {
            issues.push({ path: `${wavePath}.zone`, code: 'wave-zone-capacity' });
          }
        }
      }

      if (isFiniteNumber(wave.at) && isFiniteNumber(wave.count)
        && (wave.kind === 'scout' || wave.kind === 'fighter' || wave.kind === 'heavy'
          || wave.kind === 'bomber' || wave.kind === 'turret')) {
        validWaves.push({ at: wave.at, count: wave.count, kind: wave.kind });
      }
    });
    if (issues.length === waveIssuesStart) {
      let activeUntil: number[] = [];
      const timing = CORE_CONFIG.timing;
      // Allow one capped frame for spawn scheduling and one for escape processing.
      const margin = 2 * timing.maximumDeltaTime / timing.framesPerSecond;
      for (let index = 0; index < validWaves.length; index++) {
        const wave = validWaves[index]!;
        activeUntil = activeUntil.filter(until => until >= wave.at);
        if (activeUntil.length + wave.count > MAX_ENEMY_POOL_SIZE) {
          issues.push({
            path: `${path}.waves[${index}]`, code: 'wave-capacity',
            params: { max: MAX_ENEMY_POOL_SIZE },
          });
          break;
        }
        for (let i = 0; i < wave.count; i++) {
          const travelTime = (ENEMY_ESCAPE_Y - enemySpawnY(i))
            / enemyProfileFor(wave.kind).speed / timing.framesPerSecond;
          activeUntil.push(wave.at + travelTime + margin);
        }
      }
    }
  }

  if (!Array.isArray(value.gates)) {
    issues.push({ path: `${path}.gates`, code: 'array-required' });
  } else {
    let previousGateAt = -Infinity;
    const gateIds = new Set<string>();
    value.gates.forEach((gate, index) => {
      const gatePath = `${path}.gates[${index}]`;
      if (!isRecord(gate)) {
        issues.push({ path: gatePath, code: 'event-object' });
        return;
      }
      const id = gate.id === undefined ? `legacy-gate-${index}` : gate.id;
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,48}$/.test(id)) {
        issues.push({ path: `${gatePath}.id`, code: 'event-id' });
      } else if (gateIds.has(id)) {
        issues.push({ path: `${gatePath}.id`, code: 'event-id-duplicate' });
      } else gateIds.add(id);

      if (gate.mode !== 'constant' && gate.mode !== 'periodic') {
        issues.push({ path: `${gatePath}.mode`, code: 'gate-mode' });
      }
      if (!isFiniteNumber(gate.at)) {
        issues.push({ path: `${gatePath}.at`, code: 'event-time-number' });
      } else if (gate.at < 0) {
        issues.push({ path: `${gatePath}.at`, code: 'event-time-negative' });
      } else if (durationValid && gate.at >= duration) {
        issues.push({
          path: `${gatePath}.at`,
          code: 'event-time-range',
          ...(durationValid ? { params: { duration } } : {}),
        });
      }
      if (isFiniteNumber(gate.at) && gate.at >= 0) {
        if (gate.at < previousGateAt) {
          issues.push({ path: `${gatePath}.at`, code: 'event-order' });
        } else {
          previousGateAt = gate.at;
        }
      }

      if (!isFiniteNumber(gate.left) || gate.left < 32) {
        issues.push({ path: `${gatePath}.left`, code: 'gate-left', params: { min: 32 } });
      }
      if (!isFiniteNumber(gate.right) || gate.right > WIDTH - 32
        || (isFiniteNumber(gate.left) && gate.right <= gate.left)) {
        issues.push({
          path: `${gatePath}.right`,
          code: 'gate-right',
          params: { max: WIDTH - 32 },
        });
      }
      if (gate.mode === 'constant' && isFiniteNumber(gate.left) && isFiniteNumber(gate.right)
        && gate.left < gate.right
        && gate.right - gate.left + 68 > WIDTH * 0.6) {
        issues.push({
          path: `${gatePath}.right`,
          code: 'constant-gate-width',
          params: { max: WIDTH * 0.6 - 68 },
        });
      }
    });
  }

  if (isFiniteNumber(value.id) && Number.isInteger(value.id) && value.id > 0) {
    const combatPoints = calculateLevelCombatPoints(value);
    if (combatPoints !== null) {
      const { minimum, maximum } = combatBudgetRange(value.id);
      if (combatPoints < minimum) {
        issues.push({
          path: `${path}.combatBudget`,
          code: 'combat-budget-low',
          params: { actual: combatPoints, minimum },
        });
      } else if (combatPoints > maximum) {
        issues.push({
          path: `${path}.combatBudget`,
          code: 'combat-budget-high',
          params: { actual: combatPoints, maximum },
        });
      }
    }
  }

  return issues;
}

export function getLevelCatalogIssues(data: unknown): LevelValidationIssue[] {
  if (!Array.isArray(data)) return [{ path: 'levels', code: 'catalog-array' }];
  if (data.length === 0) return [{ path: 'levels', code: 'catalog-empty' }];
  return data.flatMap((level, index) => collectLevelIssues(level, `levels[${index}]`, index + 1));
}

export function isValidLevel(value: unknown): value is Level {
  return collectLevelIssues(value, 'level').length === 0;
}

export function campaignNeedsEventIds(data: unknown): boolean {
  if (!Array.isArray(data)) return true;
  return data.some(level => !isRecord(level) || !Array.isArray(level.waves) || !Array.isArray(level.gates)
    || level.waves.some(wave => !isRecord(wave) || wave.id === undefined)
    || level.gates.some(gate => !isRecord(gate) || gate.id === undefined));
}

export class LegacyCampaignError extends Error {}

export function validateLevelCatalog(data: unknown): Level[] {
  const issues = getLevelCatalogIssues(data);
  if (issues.length > 0) {
    const issue = issues[0]!;
    if (issue.code === 'catalog-array') throw new Error('Level catalog must be an array.');
    if (issue.code === 'catalog-empty') throw new Error('Level catalog must be a non-empty array.');
    if (issue.code === 'id-sequence') {
      const index = Number(issue.path.match(/^levels\[(\d+)\]/)?.[1]);
      throw new Error(`Level at index ${index} must have id ${issue.params?.expected}.`);
    }
    const index = issue.path.match(/^levels\[(\d+)\]/)?.[1];
    if (index !== undefined) {
      throw new Error(`Invalid level at index ${index}: ${issue.path} (${issue.code}).`);
    }
    throw new Error(`${issue.path}: ${issue.code}.`);
  }

  const result: Level[] = [];
  if (Array.isArray(data)) {
    for (const value of data) {
      if (!isValidLevel(value)) throw new Error('Campaign validation unexpectedly failed.');
      result.push({
        ...value,
        waves: value.waves.map((wave, index) => ({ ...wave, id: wave.id ?? `legacy-wave-${index}` })),
        gates: value.gates.map((gate, index) => ({ ...gate, id: gate.id ?? `legacy-gate-${index}` })),
      });
    }
  }
  return result;
}

export const levels: Level[] = [];

export async function loadLevelCatalog(url: string): Promise<void> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Level catalog request failed: HTTP ${response.status}.`);
  const parsed: unknown = await response.json();
  const validated = validateLevelCatalog(parsed);
  if (campaignNeedsEventIds(parsed)) {
    throw new LegacyCampaignError('Campaign event identities must be saved in the level editor before playing.');
  }
  levels.length = 0;
  for (const level of validated) levels.push(level);
}
