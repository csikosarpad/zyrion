# Level editor — status and continuation plan

2026-12-08

[Magyar](./level-editor.hu.md)

## Current status

The first JSON level editor is available in development mode. It is not part
of the production player interface and does not change the game's startup or
save flow.

## Start and use

1. Start the development server: `pnpm dev`.
2. Open `http://127.0.0.1:5173/?editor=levels`.
3. Select a level and edit its fields, waves and gates.
4. Campaign validation updates after every change. Saving is disabled while
   the campaign is invalid.
5. **Import JSON** loads another campaign file that already passes validation.
6. **Save valid JSON** opens a file-save dialog when the browser supports the
   File System Access API; otherwise it downloads `levels.json`. For a download,
   replace the project's `public/levels.json` with that file.

The level ID is read-only. A new level is copied from the selection and appended
to the list; only the last level can be removed. Existing IDs are not renumbered.
The editor uses the same [validator](../src/game/levels.ts) as the game.

## Current features

- Edit localized level and biome names, duration, boss base armor, fleet, floor,
  decoration mode, and both colors.
- Select terrain props with checkboxes and the six structures with dropdowns.
- Edit wave time, count, role and variant, plus gate time, edges and mode.
- A schematic 720×1280 preview shows the relative time and playfield position of
  waves and gates. It is not yet a sprite-based gameplay preview.
- The editor UI can switch between Hungarian, English and German.

## Current limitations

- Only registered fleet, floor, prop and structure kinds can be selected. New
  graphics or kinds also need registration in the
  [SpriteAssets loader](../src/game/SpriteAssets.ts), types and atlases.
- Import accepts only syntactically valid JSON that also passes campaign
  validation.
- Validation uses the existing campaign rules. Errors identify the invalid
  level index, but do not always point to the exact field yet.
- No sprite replacement, atlas validation, automatic wave sorting or full game
  simulation preview is available yet.

## Continuation plan

1. **Detailed validation:** report field paths and repair suggestions; validate
   sprite and atlas registrations separately.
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

## Invariants

- `public/levels.json` remains the campaign source; the game fetches and
  validates it at startup.
- Never renumber existing level IDs. Append new levels using the next sequential
  ID.
- Wave and gate times are measured in seconds and must be in ascending order.
- Replace a campaign only after validating the entire list. During FTP deploys,
  preserve a server-edited campaign unless updating `levels.json` is explicitly
  intended.
