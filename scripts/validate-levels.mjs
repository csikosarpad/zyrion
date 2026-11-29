import { readFile } from 'node:fs/promises';
import { validateLevelCatalog } from '../src/game/levels.ts';

const paths = process.argv.slice(2);
if (paths.length > 1) {
  console.error('Usage: node --experimental-strip-types scripts\\validate-levels.mjs [levels.json]');
  process.exitCode = 1;
} else {
  const path = paths[0] ?? 'public/levels.json';
  try {
    const data = JSON.parse(await readFile(path, 'utf8'));
    const levels = validateLevelCatalog(data);
    console.log(`Valid campaign: ${levels.length} levels (${path}).`);
  } catch (error) {
    console.error(`Invalid campaign (${path}):`, error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
