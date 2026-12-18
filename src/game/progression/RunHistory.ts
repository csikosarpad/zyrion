import { z } from 'zod';
import { difficultyIds, type LocalRunRecord, type RunCampaign, type RunEarnings, type RunResult } from '@/types/game-state';

const nonnegativeInteger = z.number().int().nonnegative();
const recordSchema = z.strictObject({
  id: z.uuid(),
  difficulty: z.enum(difficultyIds),
  contentHash: z.string().regex(/^sha256:[0-9a-f]{64}$/),
  won: z.boolean(),
  level: z.number().int().positive(),
  score: nonnegativeInteger,
  defeats: z.strictObject({ defeated: nonnegativeInteger, total: z.number().int().positive() }),
  credits: nonnegativeInteger,
  xp: nonnegativeInteger,
  official: z.boolean(),
}).refine(record => record.defeats.defeated <= record.defeats.total && (!record.official || record.won));

const historySchema = z.strictObject({
  version: z.literal(1),
  entries: z.array(recordSchema),
}).refine(history => {
  const ids = new Set<string>();
  const official = new Set<string>();
  for (const record of history.entries) {
    if (ids.has(record.id)) return false;
    ids.add(record.id);
    if (record.official) {
      const key = `${record.difficulty}:${record.level}`;
      if (official.has(key)) return false;
      official.add(key);
    }
  }
  return true;
});

export function parseRunHistory(value: unknown): LocalRunRecord[] {
  return historySchema.parse(value).entries;
}

export function summarizeRunHistory(history: readonly LocalRunRecord[]): { runs: number; victories: number } {
  return { runs: history.length, victories: history.filter(record => record.won).length };
}

export function createRunRecord(result: RunResult, earnings: RunEarnings, run: RunCampaign, completed: boolean): LocalRunRecord {
  return recordSchema.parse({
    ...result,
    defeats: { ...result.defeats },
    id: crypto.randomUUID(),
    difficulty: run.difficulty,
    contentHash: run.contentHash,
    credits: earnings.credits,
    xp: earnings.xp,
    official: result.won && !completed,
  });
}
