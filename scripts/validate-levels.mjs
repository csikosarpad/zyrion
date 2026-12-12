import { readFile } from 'node:fs/promises';
import { campaignNeedsEventIds, getLevelCatalogIssues } from '../src/game/levels.ts';

const paths = process.argv.slice(2);
if (paths.length > 1) {
  console.error('Usage: node --experimental-strip-types scripts\\validate-levels.mjs [levels.json]');
  process.exitCode = 1;
} else {
  const path = paths[0] ?? 'public/levels.json';
  try {
    const data = JSON.parse(await readFile(path, 'utf8'));
    const issues = getLevelCatalogIssues(data);
    if (issues.length > 0) {
      console.error(`Invalid campaign (${path}):`);
      for (const issue of issues) console.error(`  ${issue.path}: ${issue.code}`);
      process.exitCode = 1;
    } else if (campaignNeedsEventIds(data)) {
      console.error(`Invalid campaign (${path}): event IDs must be migrated and saved in the level editor.`);
      process.exitCode = 1;
    } else {
      console.log(`Valid campaign: ${data.length} levels (${path}).`);
    }
  } catch (error) {
    console.error(`Invalid campaign (${path}):`, error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
