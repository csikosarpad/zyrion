const enemyPoints = {
  scout: 1,
  fighter: 2,
  heavy: 4,
  bomber: 3,
  raider: 2,
  backstabber: 2,
  hook: 2,
  turret: 8,
} as const;

const gatePoints = { constant: 4, periodic: 3 } as const;
const referenceBudgets = [169, 233, 307, 367] as const;
const budgetTolerance = 0.15;
const laterLevelGrowth = 1.16;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export interface CombatBudgetRange {
  minimum: number;
  maximum: number;
}

export function calculateLevelCombatPoints(value: unknown): number | null {
  if (!isRecord(value) || typeof value.bossHealth !== 'number' || !Number.isFinite(value.bossHealth)
    || value.bossHealth <= 0 || !Array.isArray(value.waves) || !Array.isArray(value.gates)) return null;

  let points = Math.ceil(value.bossHealth / 100);
  for (const wave of value.waves) {
    if (!isRecord(wave) || typeof wave.count !== 'number' || !Number.isInteger(wave.count)
      || wave.count < 1) return null;
    switch (wave.kind) {
      case 'scout': points += enemyPoints.scout * wave.count; break;
      case 'fighter': points += enemyPoints.fighter * wave.count; break;
      case 'heavy': points += enemyPoints.heavy * wave.count; break;
      case 'bomber': points += enemyPoints.bomber * wave.count; break;
      case 'raider': points += enemyPoints.raider * wave.count; break;
      case 'backstabber': points += enemyPoints.backstabber * wave.count; break;
      case 'hook': points += enemyPoints.hook * wave.count; break;
      case 'turret': points += enemyPoints.turret * wave.count; break;
      default: return null;
    }
  }
  for (const gate of value.gates) {
    if (!isRecord(gate)) return null;
    if (gate.mode === 'constant') points += gatePoints.constant;
    else if (gate.mode === 'periodic') points += gatePoints.periodic;
    else return null;
  }
  return Number.isFinite(points) ? points : null;
}

export function combatBudgetRange(levelId: number): CombatBudgetRange {
  if (!Number.isInteger(levelId) || levelId < 1) {
    throw new RangeError('Level ID must be a positive integer.');
  }
  const referenceIndex = levelId - 1;
  const baseline = referenceIndex < referenceBudgets.length
    ? referenceBudgets[referenceIndex]!
    : Math.ceil(referenceBudgets[referenceBudgets.length - 1]!
      * laterLevelGrowth ** (referenceIndex - referenceBudgets.length + 1));
  return {
    minimum: Math.ceil(baseline * (1 - budgetTolerance)),
    maximum: Math.floor(baseline * (1 + budgetTolerance)),
  };
}
