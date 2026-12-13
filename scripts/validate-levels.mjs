import { readFile } from 'node:fs/promises';
import { validateCampaign } from '../src/shared/campaignValidation.ts';

const paths = process.argv.slice(2);
if (paths.length > 1) {
  console.error('Usage: pnpm run validate-levels [levels.json]');
  process.exitCode = 1;
} else {
  const path = paths[0] ?? 'public/levels.json';
  try {
    const data = JSON.parse(await readFile(path, 'utf8'));
    const campaign = await validateCampaign(data);
    console.log(`Valid campaign: ${campaign.levels.length} levels (${path}).`);
  } catch (error) {
    console.error(`Invalid campaign (${path}):`, error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
