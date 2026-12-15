import { existsSync, readFileSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { archiveRewardRules } from './reward-rules-archive.mjs';

const root = new URL('../', import.meta.url);
const envFile = fileURLToPath(new URL('.env.deploy.local', root));
if (existsSync(envFile)) loadEnvFile(envFile);

async function main() {
  if (process.argv.length !== 2) throw new Error('Ez a parancs nem fogad kapcsolókat.');
  const rules = readFileSync(new URL('public/reward-rules.json', root));
  const hash = await archiveRewardRules(process.env.DEPLOY_PUBLIC_URL, process.env.DEPLOY_EDITOR_TOKEN, rules);
  console.log(`Jutalomszabályok archiválva: ${hash}`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
