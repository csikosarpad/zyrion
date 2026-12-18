# Live rewards, enemy defenses and scalable campaign replay

[Magyar](./scalable-replay-plan.hu.md) · [Documentation index](./README.en.md)

**Status:** live rewards, defeated percentage and the reward rule, the difficulty save model and the foundations for
per-difficulty rewards/unlocks, the hangar selector and the approved initial
enemy blocking/evasion are implemented. The user accepted the balance of all
four difficulties before the MK.7–9 expansion, then supplied new combat
multipliers on 2026-12-15. The new values still need playtesting.
Requested rules and proposed technical details are distinguished below; current
rules remain active until changed.

## Current behavior

- [RunRewards](../src/game/progression/RunRewards.ts) accumulates run credits, XP and
  claims. [App](../src/App.tsx) passes them to the
  [store](../src/store.ts) only at the end. Victory and defeat save rewards;
  abort discards them.
- The hangar wall displays persisted credits and XP separately from pending run
  rewards. Gameplay HUD is imperative HTML; per-frame simulation is not React state.
- Before the first victory, a target's first claim gives full credits and XP,
  later claims give 35% of each rounded down. Completed-level replays give
  neither. The save model and rewards separate difficulty ledgers, and completing
  the campaign unlocks the next difficulty. All four difficulties can be
  started once unlocked.
- Enemy claims use wave ID and member position; gates use gate ID. The first
  destroyed gate pole disables and rewards the gate once. Escaped enemies are
  not destroyed.
- Loadout, level-number and within-stage enemy scaling, plus level-based
  primary-weapon resistance, already exist. The new defenses are separate and
  their combined effects need measurement.

## Requested rules

1. Show earned credits and XP immediately on the hangar wall during a run.
2. `turret` and `bomber` occasionally block an incoming shot **on impact**, with
   a visible cue and low initial effectiveness that rises by level. This is not
   interception by a separate anti-air projectile.
3. `scout` and `fighter` can physically evade shots, improving by level.
4. The order is **Easy → Normal → Hard → Nightmare**. Winning the complete
   campaign unlocks the next difficulty.
5. After the first victory for a given level and difficulty, replays of that
   pair give neither credits nor XP. A higher difficulty can reward it again.
6. Before that victory, a retry after defeat gives **35%** credits and **35%**
   XP for previously defeated targets, with both multipliers configurable.
7. Show the defeated percentage for all scheduled enemies, the boss and
   gates. **Implemented** and saved in local history. A future 100% bonus is
   possible, but neither its value nor its rules are decided.
8. Local records use the first winning run as the official
   result per level and difficulty; a later replay, even at 100%, must
   not replace it. Run history and account-based saving have a
   [separate plan](./run-results-plan.en.md).

## Implementation order

### 0. Confirm rules and establish a baseline

- Previously claimed targets give 35% of each reward rounded down; new targets
  give full rewards. Legacy progress will be mapped to Easy, and unlocked
  difficulties will remain unlocked when the campaign expands. Initial defense
  values and difficulty multipliers are approved. Do not invent gameplay values.
- Capture existing economy and combat regressions without incidentally
  changing boss, weapon, gate or enemy values.

### 1. Live hangar wall — implemented

- Keep `RunRewards` authoritative for the current run. Publish current run
  totals on reward events, not every frame. Stable callbacks must not recreate
  the running `Game`.
- Show persisted balances separately from pending run `+CR` / `+XP`;
  an additional combined total is optional. Do not present pending amounts as
  already spendable or persisted.
- Victory/defeat commits exactly once; abort, initialization failure and demo
  add no persistent reward. Clear pending display without double-counting
  during result transitions. Paused gameplay earns nothing and labels update
  immediately when switching language.
- Test first/repeated awards, victory/defeat/abort, duplicate events, demo,
  language change and successive runs. Persisted state must not change during
  the run; preserve purchase restrictions.

### 2. Defeated percentage — implemented, independent of reward eligibility

- Snapshot the denominator from the full level plan: all wave members
  (`sum(wave.count)`), the boss, and each scheduled gate **once**. It remains
  fixed during the run, including before later waves and on defeat.
- Increment for actual destruction of each scheduled wave member and boss,
  and once when a gate is disabled by destroying its first pole. The second
  pole, bomber bombs, projectiles and decorations are not separate targets.
  Escapes and non-kill removals do not count. Keep target identity independent
  of pooled object reuse.
- Counting must not depend on credited rewards: completed-level replays and
  demos can still be measured. Display it on the HUD and result screen, with
  mobile readability, accessible labels and language switching. Keep it
  separate from score.
- Proposed display: `defeated / total` and an integer percentage rounded down,
  so displayed 100% means every target. Boss outro must not erase prior escapes.
- Test unspawned/escaped targets, both gate poles, boss, defeat, unrewarded
  replay, demo, identities and pool reuse, 99%/100% boundary and fixed
  denominator. No bonus or persistent 100% bonus ledger is implemented yet.

### 3. Difficulty model and save migration — foundation implemented

- Versioned `campaignProgress` stores unlocked difficulties and separate level
  progress and claims for all four. Old saves are mapped to Easy in memory
  on load and written in the new format on the next successful save. Invalid
  or partial new data blocks writing. Runs snapshot their difficulty and level
  IDs; a complete campaign unlocks the next difficulty. Previously completed
  campaigns also unlock it in memory on load, persisted on the next successful
  save. The hangar selector permits unlocked and approved difficulties;
  reloading the page defaults to Easy.

- Add typed, stable difficulty IDs and level–difficulty completion, unlock
  and necessary claim records. Snapshot difficulty, campaign and loadout at
  run start. Never use translated display text as a save key.
- Preserve existing credits, XP, loadout, upgrades, unlocks and event IDs.
  Migrate `completedLevels` and `rewardClaims` only under an approved mapping.
  Invalid or partial new-format data must not overwrite the original save.
  The last unlocked legacy level is not currently automatically completed.
- Design the difficulty schema together with the
  [results and accounts plan](./run-results-plan.en.md); unknown historical
  scores and percentages cannot be reconstructed from old saves.
- Unlock the next difficulty only after every level in the validated campaign
  is completed at the current difficulty; do not hardcode the level count.
  Already unlocked difficulties remain unlocked when campaign levels are added.
- Release steps 3–4 together for players, or keep difficulty selection disabled
  until both are ready; do not expose partial migration with the old rewards.
- Test old and malformed saves, each unlock boundary, out-of-order completion,
  final boss, completed-level replay, campaign expansion and reload.

### 4. Per-difficulty rewards — foundation implemented

- Key eligibility by `(difficulty, level)` while preserving wave-member and
  gate IDs. After the first victory of a pair, both credits **and XP** are
  zero on that pair's replays; another unlocked difficulty has its own ledger.
- Before the first victory, a retry after defeat applies independently
  configurable 35% credit and XP rates, rounded down, to previously claimed
  targets. New targets still give full rewards. The 35% retry can still yield further rewards before victory; this
  is distinct from the completed-level anti-farming rule.
- Commit victory/defeat and discard abort atomically for the run; keep score
  separate. Difficulty changes and live display must not retroactively alter
  banked balances. Local saves are not cheat-proof.
- Test first attempt, repeated defeats, first victory, replay at the same and
  higher difficulty, abort, legacy claims, boss/gate, differing configured
  multipliers and rounding boundaries.

### 5. Blocking and evasion — initial values implemented

- Turrets and bombers block primary shots with a blue flash. Their chances are
  3% and 2% at level 1, plus 2 percentage points per level, capped at 15% and
  12% respectively. A blocked projectile disappears without damage or reward.
  With the user's approval, level-one turret base armor increased from 90 to
  180 on every difficulty; the additional 30 per level, existing loadout and
  difficulty scaling, and 35 CR base reward are unchanged. Turrets have no
  separate shield. The changed Easy balance needs a new playtest.
  Other hits do not overwrite the blue cue during its short lifetime while the enemy survives.
  Two short blue side markers also remain for 0.6 seconds even after the enemy
  is destroyed, drifting at approximately the turret or bomber's speed. They
  freeze on pause and clear during the outro.
  Bombs, energy waves and gates are unaffected.
- Scouts and fighters may attempt evasion when a primary is predicted to hit
  within 0.5 seconds: 10% at level 1, plus 5 percentage points per level, capped
  at 30%. Attempts, including failures, have a 3-second cooldown; successful
  maneuvers last up to 0.35 seconds at 5 px/delta. Prediction assumes a straight
  projectile path and downward enemy movement; evasion is not guaranteed.
- The user accepted the current state after playing through the levels;
  representative device performance measurement is still needed.
- `scout`/`fighter` evade nearby player projectiles predicted to hit, with
  limited speed and duration. Movement uses delta time and preserves existing
  bounds, collisions, pause and pool reset. Skill rises by level but must not
  become continuous guaranteed avoidance. Inject randomness for deterministic
  tests.
- Pool new effects or reuse existing resources. Keep projectile core/glow
  synchronized and preserve swept collision, target ordering and existing
  weapon behavior unless explicitly changed.
- Check primaries separately and cover bombs, energy waves and gates only
  under approved rules. Measure many-projectile/many-enemy scenarios and avoid
  unnecessary per-frame allocations.
- Test zero and approved maximum chance, block success/failure, varying delta,
  evasion bounds, pause, pool reuse, collision order, specials and prior
  accounting regressions.

#### Evaluation sample — 2026-12-13

- Automated demo, 45 wall-clock seconds each, MK.6 plasma and energy wave,
  with unmodified random decisions. On level 1, 4 of 42 evasion attempts
  started and 2 of 52 bomber/turret impacts were blocked. In a separately
  launched demo of validated level 4, 8 of 31 attempts started and 15 of 277
  impacts were blocked. Counters did not change during two paused seconds.
  These are event counts, not shots actually avoided or statistical balance
  evidence; this automated sample did not test full levels or player experience.
- The first experimental level 4 instance, launched alongside the hangar,
  produced a Pixi rendering error. A separate rerun without another active
  instance had no page exception during 45 seconds; the first attempt does
  not establish a defect in the normal gameplay lifecycle.
- Synthetic browser microbenchmark: Windows, Ryzen 5 5600, VS Code Electron
  43.8.13 / Chromium 150, `performance.now()`, 150 warmup frames followed by
  9 batches of 150 frames. Each frame 40 stationary scouts/fighters scanned
  320 active primary shots that miss; every enemy was ready to scan every
  frame. Median `move` time was 0.134 ms/frame, with batch results spanning
  0.078–0.136 ms/frame. Rendering, projectile movement and collision handling
  were excluded. This is a synthetic measurement on one desktop, not an FPS
  or mobile measurement.
- On 2026-12-13 the user reported playing through the levels and accepting the
  current state. The device and detailed scope of the playtest are unknown.

### 6. Difficulty balance and release

Implemented, accepted multipliers:

| Difficulty | Enemy armor and boss shield | Enemy damage | CR/XP |
|---|---:|---:|---:|
| Easy | 1.00× | 1.00× | 1.00× |
| Normal | 2.00× | 1.85× | 1.15× |
| Hard | 3.20× | 3.00× | 1.30× |
| Nightmare | 4.40× | 4.10× | 1.50× |

- These multiply existing loadout, level-number and stage scaling for enemies,
  turrets and bosses. Boss shield is 25% of armor after armor is rounded up,
  rounded up again. Nightmare and the 2.25× loadout health cap combine to
  9.90×; airborne stage growth applies on top.
- Gate pole health, beam damage, and blocking/evasion chances are unchanged;
  gate rewards receive the CR/XP multiplier. Round the scaled target reward
  down first, then round the 35% repeat claim down separately. Score is unchanged.
- For the earlier four-level campaign with hash starting `e0ef19c7`, the
  theoretical sum of all first-claim rewards is 8510 / 9619 / 10933 /
  12635 CR and the same XP respectively. This includes bosses and gates and
  assumes every target is destroyed; it is not an estimate of a typical run.
- The combat multipliers raised a second time on 2026-12-15 still need playtesting;
  Easy gameplay and reward multipliers remain unchanged.
- Armor and shield generators now upgrade independently from MK.1 to MK.10,
  without difficulty unlocks. Each upgrade costs 150 CR times its target
  zero-based tier, up to 1350 CR for MK.10. Per-tier capacity gains remain
  +30 armor and +25 shield; existing saves retain their upgrades.
- Against the fixed MK.5 calibrated defense of 456 combined armor and shield,
  Nightmare boss contact deals a theoretical 553.5 damage per second,
  exhausting defense in about 0.82 seconds of continuous contact. This is
  calculated, not playtested, and excludes shield regeneration.
- Localize settings, state, errors and HUD in HU/EN/DE with live language
  switching. Show chosen difficulty and reward eligibility in the hangar.
- Use approved values for balance trials and theoretical economy totals; those
  do not replace playtesting. Finish with `pnpm verify`, targeted regressions
  and manual desktop/mobile checks.

#### Isolated manual playtest

- Run `pnpm playtest` locally to start the development server and open
  `playtest.html`. With an existing `pnpm dev` server, open the page at the
  address printed by Vite (for example `http://127.0.0.1:5173/playtest.html`).
  If the browser does not open, append `playtest.html` to the printed address. Choose a level,
  difficulty and test loadout. Controls, HUD and audio use
  the game engine.
- The launcher is available only through the development server and is not
  included in the production build. The normal hangar still enforces the
  unlock order. The test neither reads nor writes player saves: each run has
  fresh reward claims, and neither its result nor rewards are persisted.
- All three primaries and the optional energy wave or bomb are selectable.
  The basic profile has MK.1 weapons and no defense upgrades; the advanced
  profile retains an MK.6 primary, MK.4 secondary and MK.5 armor/generator
  upgrades. Armor and generator can be selected up to MK.10.
  All four upgrade tiers can also be chosen independently; the
  launcher does not check affordability or availability. Frontline calibration
  is active for every test. The
  player's saved loadout, hangar purchases and repeated claims cannot be tested
  in this isolated mode.
- For a Normal/1 comparison, start with **MK.3 laser, MK.2 wave, MK.3 armor
  and generator**, versus the already tested **MK.6 laser, MK.4 wave, MK.5
  armor and generator**. Their minimum costs from the initial loadout are
  2000 and 6650 CR respectively; the laser unlocks free during the Easy
  campaign. This does not establish a player's actual earnings: 8510 CR is
  the theoretical sum of the first claim for every Easy target; retries after
  defeat can award more before victory. The test does not simulate purchases
  or previously spent credits.
- Record defeated share, remaining armor/shield, run rewards and elapsed time
  from boss arrival to victory separately. Record runs that end in defeat or
  never reach the boss too; repeat trials and do not treat theoretical values
  as playtesting.

#### Isolated engine sample — 2026-12-13

- One 32-second demo per difficulty ran on level 4 of the validated campaign
  with hash starting `e0ef19c7`, each on a freshly reloaded browser page,
  without modifying saves or the hangar lock. All used the expert demo pilot
  and demo MK.6 plasma / MK.4 energy wave loadout; gameplay randomness was
  not fixed.
- At 32 seconds, Easy had defeated 5/133 targets with approximately 220/156
  armor/shield remaining; Normal 1/133, 220/114; Hard 0/133, 207/0; Nightmare
  0/133, 220/134. The pilot survived each sample, but none reached the boss.
  One short sample does not establish a difficulty ranking or a balance
  defect and is not a human playtest.
- Windows, Ryzen 5 5600, Radeon RX 5700 XT, VS Code Electron 43.8.13 /
  Chromium 150, DPR 1; the game host was 425×756 CSS pixels. Actual game
  simulation and Pixi rendering ran, but without audio or the hangar. After
  three seconds of warmup, each sample had 2175 ticker frames: median
  frame interval 13.3 ms, 95th percentile 13.4 ms, and no intervals above
  33.33 ms. These are intervals, not isolated CPU/GPU costs; an approximately
  75 Hz sample alone does not establish performance headroom or FPS on
  other devices.
- An initial experiment was discarded because the measurement code used to
  select the pilot inadvertently affected defense randomness as well. In the
  repeat above, only the pilot selection was fixed; the gameplay random-number
  generator was not modified.
- No `window` error events occurred in these samples. Their short duration,
  randomness, single desktop device and lack of audio leave full manual
  playtesting and representative device measurements outstanding.
- On 2026-12-13 the user reported manually testing Easy on a desktop and
  finding combat and reward balance acceptable.
- In a 2026-12-14 Normal/Neon Forge playtest the user found an MK.6 laser and
  MK.4 wave loadout disproportionately strong. Formula analysis and
  the agreed direction of retaining the full loadout in new difficulty cycles
  are in the
  [weapon progression plan](./weapon-progression.en.md).
- On 2026-12-14 the user reported testing Normal and Nightmare and accepted
  their current balance. The device and detailed test scope are unknown;
  this does not cover Hard.
- On 2026-12-14 the user also accepted the current Hard balance; no separate
  Hard playtest or its details were reported.

## Established rules and open decisions

1. Aborted runs continue to discard rewards and claims.
2. Old completions and partial claims are mapped to Easy.
3. Measure performance of the accepted defense/evasion values on representative
   devices and revise balance if needed.
4. The unlock order for added campaign levels and whether another cycle is
   needed after Nightmare.
5. The value and eligibility rules for a 100% bonus remain undecided. Save
   mode, run history, accounts and offline conflicts are covered in the
   [separate plan](./run-results-plan.en.md).

## Development checklist and status

### Completed

- [x] Live run credits and XP, displayed separately from saved balances.
- [x] Defeated share of the full level plan on the HUD and result screen;
  100% has no bonus yet; the result is saved in local history.
- [x] Previously claimed targets award 35%
  credits and XP rounded down before the first victory; new targets award full
  rewards. Completed-level replays award neither credits nor XP.
- [x] Approved direction: map old completions and claims to Easy; keep already
  unlocked difficulties unlocked when the campaign expands.
- [x] Versioned difficulty save model, Easy migration, invalid-save write
  protection and migration/reload regression tests.
- [x] Run-start difficulty and level-list snapshot, per-difficulty rewards and
  campaign-completion unlocks, with regression tests.
- [x] HU/EN/DE hangar difficulty selector and full/partial/no-reward indicators.
- [x] Level-scaled turret/bomber blocking and scout/fighter evasion with the
  approved initial values and regression tests.
- [x] The user played through the levels and accepted the current state.
- [x] Manual Easy playtest on desktop; the user found combat and reward
  balance acceptable.
- [x] Development-only manual test launcher, isolated from saves, for all
  four difficulties.
- [x] Approved initial difficulty combat/reward multipliers, two-stage reward
  rounding, regression tests and theoretical economy totals.
- [x] User acceptance of the balance of all four difficulties before the
  MK.7–9 expansion; each can be started when unlocked in the save.
- [x] Progressive MK.7–9 purchase unlocks by difficulty, with save and combat
  regressions; the new balance still needs separate playtesting.
- On 2026-12-14 the user said the level is good for now; the level, loadout
  and scope were not specified, so this is not a full balance or release test.

### Remaining steps, in implementation order

- [ ] Complete representative device performance measurements for the new
  defenses; rebalance if necessary. Automated demo
  samples and a synthetic microbenchmark are recorded above.
- [ ] Record detailed manual Hard playtesting and the device used; if changes
  are needed, retain the acquired loadout and tune the enemy side.
- [ ] Playtest the new MK.7–9 weapon tiers and their economy according to the
  [weapon progression plan](./weapon-progression.en.md).
- [ ] Run results and accounts: resolve remaining synchronization decisions
  under the approved save and offline principles, then implement first-victory
  records, PHP/MySQL and client display according to the
  [separate plan](./run-results-plan.en.md).
- [ ] Define and separately implement the 100% bonus and eligibility rules;
  there is no bonus until then.
- [ ] Before release, run regression tests, `pnpm verify`, and full manual
  desktop and mobile playtests. The selector and reward indicators were checked
  in desktop/mobile browser views in all three languages.
