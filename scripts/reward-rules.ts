import { readFileSync, writeFileSync } from 'node:fs';
import { rewardRulesSnapshot, serializeRewardRules } from '../src/game/progression/RewardRules';

const file = new URL('../public/reward-rules.json', import.meta.url);
const expected = serializeRewardRules(rewardRulesSnapshot());
if (process.argv[2] === '--write') {
  writeFileSync(file, expected, 'utf8');
  console.log('Reward rules snapshot updated.');
} else if (process.argv.length !== 2) {
  throw new Error('Use --write to regenerate the reward rules snapshot.');
} else if (readFileSync(file, 'utf8') !== expected) {
  throw new Error('Reward rules snapshot is outdated; run pnpm run generate:reward-rules.');
} else {
  console.log('Reward rules snapshot matches the current game configuration.');
}
