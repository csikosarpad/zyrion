import { z } from 'zod';
import { isCampaignProgress } from '@/game/progression/CampaignProgress';
import { parseRunHistory } from '@/game/progression/RunHistory';
import { difficultyIds, type Progress } from '@/types/game-state';
import { playerWeaponKinds } from '@/types/weapon';
import shopRules from '@/shared/shopRules.json';

export class AccountRequestError extends Error {
  constructor(readonly code: string) { super(code); }
}

export function csrfCookie(): string | null {
  const entry = document.cookie.split('; ').find(part => part.startsWith('zyrion_local_csrf='));
  return entry ? entry.slice('zyrion_local_csrf='.length) : null;
}

export async function accountRequest(action: string, values: Record<string, unknown> = {}): Promise<unknown> {
  const csrf = csrfCookie();
  let response: Response;
  try {
    response = await fetch('/api/local-account.php', {
      method: 'POST', credentials: 'same-origin', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
      body: JSON.stringify({ action, ...values }),
    });
  } catch (error) {
    console.error('Account connection failed', error);
    throw new AccountRequestError('unavailable');
  }
  const result: unknown = await response.json();
  if (!response.ok) {
    const code = typeof result === 'object' && result !== null && 'error' in result ? result.error : null;
    throw new AccountRequestError(typeof code === 'string' ? code : 'unavailable');
  }
  return result;
}

const integer = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const weaponTier = integer.max(Math.max(...Object.values(shopRules.upgrades.weaponLimitByDifficulty)));
const skin = z.enum(['cyan', 'violet', 'gold']);
export const progressSchema: z.ZodType<Progress> = z.strictObject({
  credits: integer, xp: integer, campaignProgress: z.custom<Progress['campaignProgress']>(isCampaignProgress),
  armor: integer.max(shopRules.upgrades.defenseLimit), generator: integer.max(shopRules.upgrades.defenseLimit),
  skins: z.array(skin).min(1), skin,
  primaryWeapon: z.enum(['plasma', 'kinetic', 'laser']), secondaryWeapon: z.enum(['energyWave', 'bomb']).nullable(),
  ownedWeapons: z.array(z.enum(playerWeaponKinds)),
  weaponTiers: z.strictObject({ plasma: weaponTier, kinetic: weaponTier, laser: weaponTier, energyWave: weaponTier, bomb: weaponTier }),
}).refine(value => value.skins.includes(value.skin) && new Set(value.skins).size === value.skins.length
  && (value.ownedWeapons.includes('kinetic') || value.ownedWeapons.includes('plasma'))
  && value.ownedWeapons.includes(value.primaryWeapon)
  && (value.secondaryWeapon === null || value.ownedWeapons.includes(value.secondaryWeapon))
  && new Set(value.ownedWeapons).size === value.ownedWeapons.length
  && playerWeaponKinds.every(kind => value.ownedWeapons.includes(kind) || value.weaponTiers[kind] === 0));

export const accountSnapshotSchema = z.strictObject({
  status: z.literal('ok'), revision: z.string().regex(/^[0-9a-f]{32}$/), progress: progressSchema,
  history: z.unknown().transform(value => parseRunHistory({ version: 1, entries: value })),
});

export const pendingRunSchema = z.strictObject({
  id: z.uuidv4(), campaignHash: z.string().regex(/^sha256:[0-9a-f]{64}$/),
  rulesHash: z.string().regex(/^sha256:[0-9a-f]{64}$/).nullable(),
  rulesJson: z.string().min(1), difficulty: z.enum(difficultyIds), level: integer.min(1),
  score: integer, won: z.boolean(), defeatedTargets: z.array(z.string().max(64)),
  estimatedCredits: integer, estimatedXp: integer,
});
export type PendingAccountRun = z.infer<typeof pendingRunSchema>;
export type AccountSnapshot = z.infer<typeof accountSnapshotSchema>;
export const accountCacheSchema = z.strictObject({
  version: z.literal(1), snapshot: accountSnapshotSchema, pending: z.array(pendingRunSchema),
  adjustment: z.object({ estimatedCredits: integer, estimatedXp: integer, credits: integer, xp: integer }).nullable(),
}).refine(value => new Set(value.pending.map(run => run.id)).size === value.pending.length
  && value.pending.every(run => value.snapshot.history.some(record => record.id === run.id
    && record.level === run.level && record.difficulty === run.difficulty && record.contentHash === run.campaignHash)));
export type AccountAdjustment = z.infer<typeof accountCacheSchema>['adjustment'];

export async function runPayload(pending: PendingAccountRun) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pending.rulesJson));
  const rulesHash = `sha256:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')}`;
  if (pending.rulesHash !== null && pending.rulesHash !== rulesHash) throw new Error('Pending run hash mismatch.');
  return {
    id: pending.id, campaignHash: pending.campaignHash, rulesHash, difficulty: pending.difficulty,
    level: pending.level, score: pending.score, won: pending.won, defeatedTargets: pending.defeatedTargets,
  };
}
