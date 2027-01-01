# Project Rules — Zyrion

[Magyar változat](./copilot-instructions.hu.md)

## Workflow & Context Discipline
- **Single Source of Truth:** Check `STATE.md` for current task context before starting work.
- **Role Separation:** Do NOT update `docs/*.md`, `README.md`, or `docs/senior-readiness-roadmap.hu.md` during normal coding sessions unless explicitly asked or running `/close`.
- **Ignore Noise:** Never search, read, or index `.venv/`, `node_modules/`, `dist/`, `docs/archive/`, or `plan/` (except `plan/images/gameplay_02.jpg` when referencing the boss HUD).
- **Minimal Output:** Write clean code without placeholder comments, conversational filler, or unsolicited new `.md` files.
- **Verification:** Run targeted tests (`npx tsc --noEmit` or relevant Vitest/Python tests) for changed files. Reserve full `pnpm verify` for `/close` or release checks.

## Tech Stack & Architecture
- **Stack:** Vite, React 19, TypeScript (strict + unused checks), PixiJS v8 (imperative API only, do NOT use `@pixi/react`), Zustand, Howler.js.
- **Separation:** Keep the game loop and PixiJS logic strictly inside `src/game/` using pure TypeScript classes. Never use React state for frame-by-frame updates.
- **Timing & Memory:** Use delta time (`ticker.deltaTime`) for all movement and cooldowns. Implement Object Pooling for projectiles, explosions, wrecks, and particles to avoid GC spikes.
- **Types:** Define strict TypeScript interfaces in `src/types/` for weapons, enemies, and game states.
- **Scene Layers:** Separate parallax background layers, ground objects, shadows, ships, projectiles, light masks (`blendMode = 'add'`), and UI into distinct PixiJS containers.
- **Collision:** Use simple circles or AABBs (consider a quadtree only if profiling proves need).
- **Viewport:** Fixed `720x1280` portrait virtual resolution, centered and aspect-ratio scaled with letterboxing.
- **HUD:** Render game HUD via imperative HTML/SVG in `src/game/GameHud.ts` + `src/game/hud.css`, scaled with the Pixi canvas.
- **Localization:** Support HU, EN, DE across UI, HUD, and errors via typed dictionaries (`src/locales/hu.ts`, `en.ts`, `de.ts`). Persist language choice and allow live switching without restarting a run.
- **Licenses:** Use compressed runtime audio while keeping originals in `plan/music/`. Bundle `src/assets/licenses.{hu,en,de}.txt` and show active language credits live.

## Campaign, Progression & Economy
- **Levels & Campaign:** Define levels/waves in JSON (`public/levels.json`), loaded and validated before importing the progress store. Never renumber existing level IDs; preserve server-edited campaigns on FTP deploy unless explicitly updating them.
- **IDs & Claims:** Persist unique wave and gate IDs per level/type; never reuse deleted IDs. Legacy campaigns require an explicit editor save before play. Keep TS and PHP validation aligned.
- **Progression:** Four validated levels with 60/90/120/150s boss approaches + boss fight + outro. Defeating the boss unlocks the next level. Replays require full level + boss completion. Ship upgrades persist across levels/replays.
- **Rewards:** Pre-first-victory: 100% CR once per scheduled enemy/gate, then 50% (rounded down) on subsequent attempts; 0 CR on completed-level replays. Destruction always awards XP equal to original CR value (unspendable). Save rewards on victory/defeat, discard on abort (with warning).
- **Hangar & Weapons:** Imperative Pixi ship preview in React hangar (update paint mask in place; dispose ticker with preview). Persist 1 primary + optional secondary slot, inventory, and independent `weaponTiers` (MK.1–MK.6; upgrades: 150/300/450/600/750 CR; selected slot only).
  - *Prices:* Plasma (free/initial), Kinetic (300 CR), Pulsed Laser (450 CR), Energy Wave (500 CR), Bomb (750 CR).
  - *Stats:* Primary base dmg `6/8/10 + 2/tier`, speeds `17/20/24 px/delta`. Secondary upgrades add `+25%` base dmg/tier (range/cooldown unchanged).
  - *Controls & Specials:* CTRL / pointer drag fires primary + energy wave (`320px` each side, `30` base dmg once/enemy, `3s` cooldown). SPACE / touch button triggers bomb once per press (`180px` ahead, scrolls with terrain, `0.6s` fuse, `80` base dmg, `220px` radius, `8s` cooldown).

## Combat & Enemy Rules
- **Scaling:** Snapshot loadout at run start. Enemy HP scales by `min(2.25, sqrt(relative_firepower))`; enemy damage scales by `min(1.5, sqrt(relative_hull_plus_shield))`. Airborne minor enemies (`scout`, `fighter`, `heavy`, `bomber`) also gain spawn-time stage growth up to `2.2x` HP, `1.4x` dmg, and `-20%` cooldowns toward the boss (no retroactive healing). Scout/fighter gain `+6` base armor and `+15%` base dmg per level above 1.
- **Airborne Profiles (Level 1 base, shared table, never hardcode in `Game.ts`):**
  - `scout`: 56×62px, 12 armor, 3.5px/delta, 10 CR
  - `fighter`: 72×78px, 24 armor, 2.5px/delta, 15 CR
  - `heavy`: 92×98px, 48 armor, 1.9px/delta, 25 CR
  - `bomber`: 96×78px, 36 armor, 1.8px/delta, 30 CR (drops pooled homing bomb: `0.8s` warning with 55px marker, `2.5–3s` cooldown, 54px pre-move trigger, `30` one-time dmg within `75px`, reuses terrain explosion atlas).
  - `variant` is legacy metadata only; never alter combat stats or expose in editor until art/runtime support exists.
- **Projectiles & Hit Feedback:** Bright core + synchronized pooled additive glow (no per-frame filter/graphics allocation). Ship-shaped additive hit glow using enemy's own texture (cyan = shield, warm yellow/orange-red = armor). Low-hull screen pulse below 30% (`0.35 Hz`) and 10% (`0.9 Hz`), max alpha `0.12`.
- **Ground Turrets:** Scroll at `1.3px/delta` (escaping does not block boss). Separate pooled platform, rotating head, shadow, light mask, hit halo; `37px` collision radius, `35 CR`. Fire `turretBolt` at `7.6px/delta` (white core + red shell + pooled red glow).
- **Energy Gates:** Scroll at `1.3px/delta`. Constant gates `<=60%` width; periodic gates full width (`3s` off, `1s` dim warning, `2s` active). Active beams deal `90 dmg/s` (shield first, ignores projectile i-frames) with shared Howler loop at 55% SFX volume. Only poles are destructible (`150` armor, loadout HP scaling only); destroying either disables beam/sound and awards `35 CR` once. Wrecks stay in ground layer (`destroyed_gate_01.jpg`, `destroyed_cannon_01.jpg`).
- **Bosses:** Armor from campaign JSON; shield = `ceil(25% of scaled armor)` (no regen). Segmented red health bar + cyan shield bar (`plan/images/gameplay_02.jpg`).
  - *Base Weapons:* Harbor (5-laser fan + 2 heavy plasma), Fortress (rotating 8-ray laser ring + 3 aimed heavy plasma), Reactor (3 aimed green lasers + 5-shot heavy plasma fan + hover).
  - *<=50% Armor:* Keeps base weapons + triple yellow flak (`3.8px/delta`) + pursues at `3px/delta` (swept contact `90 dmg/s`, shield first).
  - *<=30% Armor:* Pooled spoke energy blasts every `3s` after `0.8s` warning (`35` dmg/wave, shield first). Harbor: 6 fixed 20° gaps; Fortress: 6 20° gaps rotating at `30°/s`; Reactor: two blasts `0.6s` apart (4×30° gaps, then 8×15° gaps, no rotation).

## Sprite Assets & Environment
- **Memory & Atlases:** Load only active level's floor, fleet, decorations + shared combat assets. Max atlas dimension `2048px` (target `1024px` or `1536px`). `meta.scale = "1"`. Source boxes: bomber `216×176`, turret head `192×192`, boss `512×512`.
- **Script:** Regenerate sprites via `scripts/prepare_sprites.py` (`python -m pip install -r scripts/requirements.txt`). Keep originals in `plan/images/`, runtime PNGs + Pixi v8 JSONs in `src/assets/sprites/`.
- **Neon Forge Fleet:** `neon-forge-fleet` (`scout`, `fighter`, `heavy`, `bomber` [red], `neon_forge_boss` [symmetrical yellow-green neon, 2200 armor], `turret_head`) + `neon-forge-fleet-light` (512px wide, skip on `<4GB` RAM devices).
- **Explosions:** 16-frame atlases (`ship_explosion_sprite_01` ships, `terrain_explosion_sprite_01` turrets, `ship_explosion_sprite_02` gate poles, `ship_explosion_sprite_03` future green plasma). Advance every 4 delta units; first 4 frames bright, then quadratic alpha fade to 0.
- **Terrain & Chunks:** `TilingSprite` floor scrolls at `1.3px/delta` (`neon-forge-floor`, `crystal-rift-floor`, `magma-core-floor`). Pool screen-sized chunks; `props` mode alternates 6 random props (15/18px black shadow at alpha 0.5 + neon footprints) and 6 structured floor elements; `clouds` mode uses 5 low fog (`0.9px/delta`, alpha `0.10`) + 6 high clouds (`4.6px/delta`, alpha `0.18`).

## Engineering & Backend Communication
- **Refactoring:** Refactor incrementally behind behavior-preserving tests; avoid broad rewrites or silent fallbacks. Confirm unimplemented plans (heavy-battery slowdowns, chain-reaction generators, collidable buildings) before coding.
- **Backend/PHP/Deploy:** Explain backend, PHP, DB, and FTPS deployment concepts thoroughly without assuming backend expertise. Provide ordered steps, where each action happens, why it is needed, prerequisites, expected results, verification, and risks. Distinguish verified facts from assumptions.
