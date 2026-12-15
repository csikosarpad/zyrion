import type { Level } from '@/types/game-state';
import { validateCampaign } from '@/shared/campaignValidation';

export {
  campaignNeedsEventIds, getLevelCatalogIssues, isValidLevel, validateLevelCatalog,
} from '@/shared/campaignRules';
export type { LevelValidationIssue, LevelValidationIssueCode } from '@/shared/campaignRules';

export class LegacyCampaignError extends Error {}
export const levels: Level[] = [];
let contentHash: string | null = null;

export function getCampaignContentHash(): string {
  if (contentHash === null) throw new Error('Campaign catalog has not been loaded.');
  return contentHash;
}

export async function loadLevelCatalog(url: string): Promise<void> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Level catalog request failed: HTTP ${response.status}.`);
  const parsed: unknown = await response.json();
  if (Array.isArray(parsed)) {
    throw new LegacyCampaignError('Legacy campaign must be migrated and saved in the level editor before playing.');
  }
  const campaign = await validateCampaign(parsed);
  levels.splice(0, levels.length, ...campaign.levels);
  contentHash = campaign.meta.contentHash;
}
