# Level editor — status and continuation plan

2026-12-11

[Magyar](./level-editor.hu.md)

**Type:** current usage guide and open continuation plan.
[Documentation index](./README.en.md)

## Current status

The editor is available in development and production builds at
`?editor=levels`. It does not change the player interface or its save flow.
The three-column layout separates terrain settings, a floor-backed level map
and wave/gate editing. Select an event on the map to edit it on the right;
event selectors also provide access to overlapping markers. On narrow screens
the panels stack. The map is schematic and does not simulate movement,
formations or gameplay.

## Versioned campaign

The `levels.json` root is `{ "meta": { ... }, "levels": [...] }`. Schema
version 1 metadata contains `schemaVersion`, `editorVersion`, `generatedBy`
(`Zyrion Level Editor`), `validatedAt` (UTC ISO 8601), and `contentHash`
(`sha256:` followed by 64 lowercase hexadecimal digits). SHA-256 covers only
the UTF-8 RFC 8785 canonical JSON of `levels`, not the metadata.

The [shared TypeScript validator](../src/shared/campaignValidation.ts) combines
Zod, the [business rules](../src/shared/campaignRules.ts), and hash validation.
The game, editor save and `npm run validate-levels` use the same validator;
build and tests also run the command. Browser SHA-256 requires a secure context
(HTTPS or localhost). Edit and save campaigns in the editor: manually changing
data invalidates the hash. The editor does not automatically repair a
versioned file with an invalid hash.
On save, the editor also sends the hash of the exact file bytes it loaded. If
another editor has saved meanwhile, the server reports a conflict rather than
overwriting it. Reloading discards unsaved changes. FTP does not participate in
this locking protocol.

The production host supports PHP only, so the endpoint uses a separate PHP
validator and hash check, not Zod. Run `pnpm run test:php` to check parity and
update both implementations together. The hash is not authentication; the
editor token is still required.
PHP canonicalizes `levels` using RFC 8785 before checking its hash. Formatting
does not change the content identity; duplicate object keys are rejected.
The conflict hash still covers the exact original file bytes.

For an older array-format campaign, first back up the actual server file.
Deploy the new PHP endpoint and frontend, then save the migration in the
editor. Existing IDs are preserved and missing event IDs are added. Until it is
saved, gameplay and further editing are blocked. The old frontend and new API
are incompatible during the transition. Normal FTP deploy preserves the
server's campaign.

## Start and use

1. For local editing, start `pnpm dev` and open
   `http://127.0.0.1:5173/?editor=levels`.
2. Online, open `https://delawer.hu/zyrion/?editor=levels`.
3. Select a level and edit its fields, waves and gates.
4. Campaign validation updates after every change. Saving is disabled while
   the campaign is invalid.
5. **Import JSON** loads another campaign file that already passes validation.
6. **Save campaign** writes the complete valid campaign
   - locally to the project's `public/levels.json`, first copying the previous
     file to the repository root as `levels.json.bak`; or
   - online through the PHP API to the server's `levels.json`, first backing
     up the previous file as `levels.json.bak`.
7. To update only the server campaign using the deploy tool, run
   `pnpm run deploy:ftp:levels`.
   It validates the local campaign and saves through the editor's HTTPS endpoint;
   the server creates `levels.json.bak`. Set `DEPLOY_PUBLIC_URL` and
   `DEPLOY_EDITOR_TOKEN` in `.env.deploy.local`, using the editor token.
   The command requires an enabled, accessible campaign archive; for now
   configure it only in a separate test environment using the
   [API guide](../api/SETUP.en.md).
   To deploy the whole game
   and update its campaign, run `pnpm run deploy:ftp -- --update-levels`.
   The live game reads `https://delawer.hu/zyrion/levels.json`.

### Online PHP API setup

1. For the one-time setup, upload `api/save-levels.php` and `api/.htaccess` to
   the website's `api/` directory. The regular FTP deploy deliberately
   preserves that directory, so upload these files separately and intentionally.
2. Locally copy `api/config.example.php` to `api/config.php`, replace `token`
   with a random secret of at least 32 characters (for example one generated
   on the server with `php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"`),
   then upload `config.php` to the server's `api/` directory. It is ignored by
   version control and direct HTTP requests to it are denied.
3. First install Composer dependencies outside the web root and set
   `ZYRION_COMPOSER_AUTOLOAD` for the web PHP process. PHP 8.2+ and `mbstring`
   are required; see the [API guide](../api/SETUP.en.md). Ensure PHP is enabled
   and the API is served over HTTPS. The API must be
   able to write the root `levels.json` and create `levels.json.bak` beside it.
   It only writes that fixed file, authenticates requests and checks the
   campaign and hash in PHP. If the schema or allowed types change, update the
   PHP validator and test parity as well.
4. Deploy the new frontend build. Enter the configured token in the online
   editor before saving. It stays only in page memory, is cleared on reload,
   and is never included in the frontend build, URL or browser storage.

The online save button is enabled only for a valid campaign and a non-empty
token; the server checks the token when saving. File permissions do not affect
the button. For the actual save, the PHP process needs write access to both
`levels.json` and its containing directory: the backup and temporary files are
created there and renamed. Avoid granting everyone write access (`666` or
`766`); use the appropriate owner and least-privilege permissions for your
host. The PHP file normally needs read access for the web server/PHP, not write
or execute permission.

To restore locally, copy the root `levels.json.bak` over `public/levels.json`.
On the server, download `levels.json.bak`, place it at local `public/levels.json`
and run `pnpm run deploy:ftp:levels`; do not overwrite it directly over FTP.
The regular FTP deploy preserves `api/`. To update an existing PHP endpoint,
run `pnpm run deploy:api:ftp`; preview with `pnpm run deploy:api:ftp --dry-run`.
Only the existing `api/save-levels.php` is overwritten; `config.php`, `.htaccess`
and the campaign remain untouched. Composer dependencies are neither uploaded
nor checked: install them first or saves return 503. No backup is created: first download the
remote PHP file to a secure location. The command stops if the endpoint is
missing; initial setup still requires the manual steps above.

The level ID is read-only. A new level is copied from the selection and appended
to the list; only the last level can be removed. Existing IDs are not renumbered.
The editor uses the same [validator](../src/shared/campaignValidation.ts) as the game.

## Current features

- Basics, terrain, waves, gates and level-map panels can be independently
  expanded or collapsed using their headings, including with the keyboard.
  All panels start expanded; collapsing them does not change edited data.
- A combat-budget bar above the preview shows spent and remaining points;
  campaigns outside the allowed range cannot be saved.
- Edit localized level and biome names, duration, boss base armor, fleet, floor,
  decoration mode, and both colors.
- Select terrain props with checkboxes and the six structures with dropdowns.
- Edit wave time, count, role and optional spawn zone, plus gate time, edges
  and mode.
- **Original** preserves the previous placement. Left, center, right and full
  zones place the whole wave at a seeded random position per run. Sprites start
  with at least 12 px of horizontal separation and retain their staggered
  spawn rows. Validation requires room for the formation and random movement;
  reduce the count or choose another zone when it does not fit. The zone only
  applies at spawn; subsequent movement can carry ships outside it. The seed
  cannot be set in the UI.
- A schematic 720×1280 preview shows the relative time and playfield position of
  waves and gates, but not randomized spawn positions. It is not yet a
  sprite-based gameplay preview.
- The editor UI can switch between Hungarian, English and German.

### Combat budget calculation

Checked on **2026-12-12**. Reference values are design constants in
[`level-budget.ts`](../src/game/level-budget.ts), not results measured in
playtests; campaign values are calculated from `public/levels.json` using the
same file's weighted formula.

These weighted points are an editor metric, not a gameplay simulation: scout 1,
fighter 2, heavy 4, bomber 3, turret 8; one point per 100 boss health; constant
gates 4 and periodic gates 3. The current campaign's first four levels provide
reference budgets of 169, 233, 307 and 367 points. The permitted range is
reference +/-15%; from level five onward the reference grows by 16% per level.
These are initial balancing values to refine through playtesting. Keep the
frontend and `api/save-levels.php` validator values in sync.
As of 2026-12-17, the calculated campaign values are 193 / 266 / 353 / 409
points. The first remains within its reference range; the second and fourth
are within their respective allowed ranges, and the third is at the upper limit
of its 260–353-point range. These values apply the
[editor's weighted formula](../src/game/level-budget.ts) to the waves, boss
health and gates in `public/levels.json`. They are data-derived editor metrics,
not playtest or device measurements.

### Future campaign-change analysis — assessment

**Status:** proposal, not implemented. The validated, editor-saved
`public/levels.json` is authoritative; analysis must not overwrite
intentional campaign edits. Thresholds for “significant” changes and possible
corrections have not been approved.

The current combat score does not measure, for example, wave timing density or
actual combat difficulty. In the 2026-12-17 edit, level 3 boss armor fell from
5000 to 4700 (−6%), while the score rose from 351 to 353 due to wave changes.
A single total therefore cannot describe every balancing impact.

**Suggested first step:** before saving, the editor compares the loaded
campaign with the proposed one by level, wave and gate ID. The report shows
added, removed and changed events, boss armor, level duration, wave composition
and timing, gates and combat score, plus estimated boss-fight time and
available rewards for stated loadouts and difficulties. Clearly report absolute
and percentage changes, new or missing baselines and calculation assumptions.
Theoretical estimates are not playtests.

Keep analysis separate from the existing save-blocking validation: initially it
only informs and may suggest changes, without automatically correcting gameplay
or overwriting approved values. If another editor saves meanwhile, retain the
existing revision-conflict handling and recompute the comparison against the
new base. Account for local and online saves and for analyzing a campaign
downloaded from the server later; the PHP host cannot be assumed to run CI or
development tools.

**Storage options:**

- **No separate storage:** recalculate the report from the two campaigns. If a
  trustworthy previous version is unavailable, report that rather than
  assuming no change.
- **Versioned configuration file:** later store approved thresholds or balance
  parameters. Server-editable settings need separate validation, authorization
  and loading; some current combat configuration is compiled into the build.
  If both game and PHP consume it, matching rules and parity tests are needed.
- **Database:** useful for version history, approvals, multiple editors or
  future account reconciliation. The existing optional campaign archive can
  provide a foundation, but complete account saving is not implemented.

If configuration later affects gameplay, publish and snapshot matching
campaign and configuration versions consistently at run start. Interrupted
saves, conflicts or invalid loads must not silently produce a mixed version.
Preserve campaign and rule versions needed for earlier runs; do not
automatically alter saved progress or rewards. See the
[run results and accounts plan](./run-results-plan.en.md).

Future implementation should test formulas with stable fixtures and validate
the current campaign against general rules. Documentation summaries may be
generated from data, but regression expectations must not be automatically
accepted; retain historical measurements with their dates. Thresholds,
calculation scenarios, report presentation and storage, and which corrections
could eventually be approved remain open decisions.

## Current limitations

- Only registered fleet, floor, prop and structure kinds can be selected. New
  graphics or kinds also need registration in the
  [SpriteAssets loader](../src/game/assets/SpriteAssets.ts), types and atlases.
- Import accepts only syntactically valid JSON that also passes campaign
  validation.
- Overlapping waves must fit the normal enemy pool. Returning interceptors
  reserve their slots until the run ends, including against all later waves.
  Validation conservatively
  assumes enemies are never destroyed, using role speeds, staggered spawn rows
  and a timing margin. This can reject otherwise playable levels that rely on
  quick kills; previously accepted custom campaigns must be revalidated. The
  boss has a reserved slot. Keep the frontend and PHP save API rules in sync.
  Run the PHP–TypeScript parity test with `pnpm run test:php` separately with PHP CLI on `PATH`; it is not part of
  `pnpm verify`.
- The editor does not offer the `variant` field. Its type and validation remain
  for compatibility, but gameplay does not use it to select artwork; variant
  art and runtime support may be added later.
- Validation reports all campaign issues with exact JSON paths and localized
  explanations. Automatic repair suggestions are not available yet.
- No sprite replacement, atlas validation, automatic wave sorting or full game
  simulation preview is available yet.

## Continuation plan

1. **Extend validation:** add repair suggestions and validate sprite/atlas
   registrations separately.
2. **Gameplay-like preview:** display the selected fleet, terrain and gates
   using their actual sprites; allow selecting events from the timeline.
3. **Asset templates:** add a level JSON template and a `level_00X` sprite-folder
   template. Keep shared art under `core` / `shared` and level-specific art
   under `levels/level_00X`.
4. **Asset manifest:** replace the hand-maintained per-level branches in
   `SpriteAssets.ts` with a shared validated registry. Test Vite URL imports and
   asset loading as part of this migration.
5. **Playtest and deployment:** add a test-run button for the selected campaign;
   run `pnpm validate:levels`, `pnpm test` and `pnpm build` before publishing.
6. **Important – editable campaign and CI:** current tests also depend on
   specific campaign scores and other level data, so valid edits made locally or
   downloaded after an online save can fail CI. Test behavior using stable
   fixtures and validate the current campaign against general rules while
   continuing to reject invalid data. The [quality roadmap](./senior-readiness-roadmap.hu.md)
   records the task and acceptance criteria.

## Invariants

- `public/levels.json` remains the campaign source; the game fetches and
  validates it at startup.
- Never renumber existing level IDs. Append new levels using the next sequential
  ID.
- Wave and gate times are measured in seconds and must be in ascending order.
- Replace a campaign only after validating the entire list. During FTP deploys,
  preserve a server-edited campaign unless updating `levels.json` is explicitly
  intended. The `--update-levels` option uses the editor's HTTPS endpoint;
  the server creates the `.bak` copy.
