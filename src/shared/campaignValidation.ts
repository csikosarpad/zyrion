import canonicalize from 'canonicalize';
import { z } from 'zod';
import { enemyFleetKinds, enemyVariantKinds } from '@/types/enemy';
import { spawnZones, terrainFloorKinds, terrainPropKinds, terrainStructureKinds, type Level } from '@/types/game-state';
import { campaignNeedsEventIds, getLevelCatalogIssues } from '@/shared/campaignRules';

export const CAMPAIGN_SCHEMA_VERSION = 1;
export const CAMPAIGN_GENERATOR = 'Zyrion Level Editor';

const nonemptyText = z.string().refine(value => value.trim().length > 0, 'Non-empty text is required.');
const localizedText = z.looseObject({ hu: nonemptyText, en: nonemptyText, de: nonemptyText });
const eventId = z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/);
const waveSchema = z.looseObject({
  id: eventId,
  at: z.number().finite().nonnegative(),
  count: z.number().int().min(1).max(40),
  kind: z.enum(['scout', 'fighter', 'heavy', 'bomber', 'turret', 'raider', 'backstabber', 'hook']),
  variant: z.enum(enemyVariantKinds).optional(),
  zone: z.enum(spawnZones).optional(),
});
const gateSchema = z.looseObject({
  id: eventId,
  at: z.number().finite().nonnegative(),
  left: z.number().finite(),
  right: z.number().finite(),
  mode: z.enum(['constant', 'periodic']),
});
const levelSchema = z.looseObject({
  id: z.number().int().positive(),
  name: localizedText,
  biome: localizedText,
  accent: z.number().int().min(0).max(0xffffff),
  backgroundColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  fleet: z.enum(enemyFleetKinds),
  terrain: z.looseObject({
    floor: z.enum(terrainFloorKinds),
    decorations: z.enum(['props', 'clouds']),
    props: z.array(z.enum(terrainPropKinds)),
    structures: z.array(z.enum(terrainStructureKinds)),
  }),
  duration: z.number().finite().positive(),
  bossHealth: z.number().finite().positive(),
  waves: z.array(waveSchema),
  gates: z.array(gateSchema),
});

export const campaignDataSchema = z.array(levelSchema).min(1);
export const campaignSchema = z.strictObject({
  meta: z.strictObject({
    schemaVersion: z.number().int().positive(),
    editorVersion: nonemptyText,
    generatedBy: z.literal(CAMPAIGN_GENERATOR),
    validatedAt: z.iso.datetime().refine(value => !value.startsWith('0000-'), 'Year must be at least 1.'),
    contentHash: z.string().regex(/^sha256:[0-9a-f]{64}$/),
  }),
  levels: campaignDataSchema,
});
export type Campaign = z.infer<typeof campaignSchema>;
export type CampaignMeta = Campaign['meta'];

export class CampaignValidationError extends Error {
  constructor(readonly details: string[]) {
    super(details.join('\n'));
    this.name = 'CampaignValidationError';
  }
}

function formatPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((result, part) => typeof part === 'number'
    ? `${result}[${part}]` : `${result}${result ? '.' : ''}${String(part)}`, '');
}

function parseData(input: unknown): Level[] {
  const parsed = campaignDataSchema.safeParse(input);
  if (!parsed.success) {
    throw new CampaignValidationError(parsed.error.issues.map(issue =>
      `${formatPath(['levels', ...issue.path])}: ${issue.message}`));
  }
  const issues = getLevelCatalogIssues(input);
  if (issues.length) {
    throw new CampaignValidationError(issues.map(issue =>
      `${issue.path}: ${issue.code}${issue.params ? ` ${JSON.stringify(issue.params)}` : ''}`));
  }
  return parsed.data;
}

export function canonicalCampaignData(levels: unknown): string {
  const checkUnicode = (value: unknown, path: string): void => {
    if (typeof value === 'string') {
      if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value)) {
        throw new CampaignValidationError([`${path}: invalid Unicode surrogate.`]);
      }
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => checkUnicode(item, `${path}[${index}]`));
    } else if (typeof value === 'object' && value !== null) {
      for (const [key, item] of Object.entries(value)) {
        checkUnicode(key, `${path} key`);
        checkUnicode(item, `${path}.${key}`);
      }
    }
  };
  checkUnicode(levels, 'levels');
  const canonical = canonicalize(levels);
  if (canonical === undefined) throw new CampaignValidationError(['levels: cannot canonicalize campaign data.']);
  return canonical;
}

export async function sha256Bytes(bytes: BufferSource): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('SHA-256 requires Web Crypto in a secure context.');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return `sha256:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

export async function campaignContentHash(levels: unknown): Promise<string> {
  return sha256Bytes(new TextEncoder().encode(canonicalCampaignData(levels)));
}

export async function validateCampaign(input: unknown): Promise<Campaign> {
  const parsed = campaignSchema.safeParse(input);
  if (!parsed.success) {
    throw new CampaignValidationError(parsed.error.issues.map(issue =>
      `${formatPath(issue.path) || 'campaign'}: ${issue.message}`));
  }
  const campaign = parsed.data;
  if (campaign.meta.schemaVersion !== CAMPAIGN_SCHEMA_VERSION) {
    throw new CampaignValidationError([`meta.schemaVersion: unsupported version ${campaign.meta.schemaVersion}.`]);
  }
  parseData(campaign.levels);
  const expected = await campaignContentHash(campaign.levels);
  if (campaign.meta.contentHash !== expected) {
    throw new CampaignValidationError([`meta.contentHash: mismatch; calculated ${expected}.`]);
  }
  return campaign;
}

export async function createCampaign(input: unknown, editorVersion: string): Promise<Campaign> {
  const levels = parseData(input);
  if (campaignNeedsEventIds(levels)) throw new CampaignValidationError(['levels: event IDs are required.']);
  const campaign: Campaign = {
    meta: {
      schemaVersion: CAMPAIGN_SCHEMA_VERSION,
      editorVersion,
      generatedBy: CAMPAIGN_GENERATOR,
      validatedAt: new Date().toISOString(),
      contentHash: await campaignContentHash(levels),
    },
    levels: campaignDataSchema.parse(levels),
  };
  return validateCampaign(campaign);
}

export function serializeCampaign(campaign: Campaign): string {
  return `{"meta":${JSON.stringify(campaign.meta)},"levels":${canonicalCampaignData(campaign.levels)}}\n`;
}
