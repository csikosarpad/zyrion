# Project Rules

[Magyar változat](./copilot-instructions.hu.md)

- Tech stack: Vite, React, TypeScript, PixiJS v8 (imperative API, do NOT use @pixi/react).
- Keep game loop and PixiJS logic strictly inside `src/game/` using pure TypeScript classes. Never use React state for frame-by-frame updates.
- Use delta time (`ticker.deltaTime`) for all movement and cooldown calculations.
- Implement Object Pooling for projectiles and explosions to avoid garbage collection spikes.
- Use strict TypeScript interfaces defined in `src/types/` for all weapons, enemies, and game states.
- Design the game as a Tyrian-inspired, vertically scrolling shoot 'em up.
- Use PixiJS containers to separate parallax background layers, shadows, ships, projectiles, and UI.
- Use particle effects and PixiJS filters or shaders for visuals such as smoke, sparks, shields, and lasers.
- Implement collision detection with simple circles or axis-aligned bounding boxes; consider a quadtree if profiling shows it is needed.
- Handle audio separately from PixiJS, for example with Howler.js or @pixi/sound.
- Support Hungarian, English, and German throughout the UI, game HUD, and error messages. Keep dictionaries in separate `src/locales/hu.ts`, `en.ts`, and `de.ts` files with matching typed keys and placeholders. Persist the language choice and allow switching without restarting a run.
- Use compressed runtime audio assets while retaining the originals. Bundle `src/assets/licenses.hu.txt`, `src/assets/licenses.en.txt`, and `src/assets/licenses.de.txt` in the production build; display the active language's full creator/source credits and update them immediately on language changes.
- Define designed levels and enemy waves in JSON; Tiled can be used as an authoring tool.

## Level Progression
- The game consists of multiple levels. Each level ends with a boss that must be defeated to complete the level and unlock progression to the next.
- Completed levels can be replayed, but each replay requires fighting through the level and defeating its boss again.
- Retain ship upgrades across levels and replays so that earlier levels become easier as the ship improves.
- The current boss approach lasts 90/120/150 seconds in levels 1/2/3, with varied JSON waves throughout; boss combat and the destruction outro add to this time. Menu and save/progression limits use the shared validated level list, not a hardcoded count.

## Combat and Readability
- Use `plan/gameplay_02.jpg` as the reference for a narrow, segmented red boss health bar with a muted cyan technical frame and a percentage label. Clamp the display to actual remaining health and hide it outside the boss encounter.
- Give projectiles a bright core and a separate additive glow. Pool both sprites together, share generated textures, and keep glow synchronized through movement, collision, recycling, pause, and cleanup. Avoid allocating filters or graphics every frame.
- Small enemies have one fixed weapon type per instance, selected from the level's validated fleet. Harbor ships use aimed lasers/plasma; fortress adds zigzag plasma-spread fighters; reactor ships use fast green lasers. All ground turrets fire `turretBolt` at 7.6px/delta: a bright white core with a red shell and separate pooled additive red glow. Preserve their single/twin-parallel/triple-fan patterns, damage, cooldowns and sounds; keep boss assault flak yellow at 3.8px/delta. Distinguish projectiles by shape/color and speed/damage.
- Each boss has two base weapon types with independent delta-time cooldowns. Harbor uses 5 laser fan shots plus 2 heavy plasma shots; fortress uses a rotating 8-ray laser ring plus 3 aimed heavy plasma shots; reactor uses 3 aimed green lasers plus a wide 5-shot heavy plasma fan and subtle vertical hovering after entry. Bind audio to weapon configuration, not a player-selectable sound.
- At <=50% remaining armor, all bosses keep their base weapons, add independently timed triple flak and pursue at 4.5px/delta, slower than the player's 7px/delta keyboard and 8px/delta pointer movement. Swept circular contact deals scaled 90 damage/s, shield first, bypassing projectile invulnerability. Freeze on pause, clear on outro, and retain the HUD-safe movement bounds.
- At <=30% remaining armor, additionally emit pooled full energy rings without an escape gap every 3s after a 0.8s warning. Keep their launch center fixed. Start with a bright white core and cyan additive glow, gradually dispersing into pooled particles farther from the center; dispersion is visual only. Swept ring contact deals scaled 35 damage once per wave, shield first, independently of projectile invulnerability. Share one generated ring texture and the existing white particle texture; freeze on pause, clear on outro/abort, and dispose the run-owned texture.
- Include destructible anti-air batteries among the JSON waves. Simple turrets scroll with the terrain and may leave the screen alive; only destruction awards credits, and escaped turrets do not block boss progression.
- Ground turrets use pooled, separate platform, head, shadow, light mask, and hit halo sprites. Rotate only the centered head toward the player with delta time and fire along the barrels from fleet-specific muzzles; retain the 37px collision radius and 35 CR reward.
- Later, larger and tougher batteries may slow the stage to model combat-related deceleration. Simple batteries currently do not slow or stop scrolling or the stage timer; confirm the heavy-battery slowdown rules before implementing them.
- Scale from the run's snapshotted loadout without reducing saved upgrades or weapon stats: enemy health gets the square root of relative firepower, capped at 2.25x, and damage the square root of relative hull-plus-shield capacity, capped at 1.5x.
- Small enemies receive additional spawn-time stage growth toward the boss: up to 2.2x health, 1.4x damage, and 20% shorter cooldowns. Bosses get loadout scaling only. Preserve an advantage for upgrades and replays; do not retroactively heal active enemies.
- Small scout/fighter ships gain 6 base armor and 15 percentage points of base damage per level above level 1. Keep rewards unchanged; turrets and bosses do not receive this additional level damage multiplier.
- Ground decorations, turrets and energy gates scroll with the floor at the shared 1.3px/delta speed. Keep ground objects below a separate air layer for fog, clouds and airborne decorations; air parallax speeds remain independent.
- Render the game HUD through imperative HTML/SVG in `src/game/GameHud.ts`, styled by `src/game/hud.css`, scaled with the Pixi canvas. Do not use React state for its frame-by-frame ship tracking.
- Show separate shield and armor segmented bars in the bottom player HUD and the boss HUD. Around both ships, use inner armor and outer cyan shield arcs whose angular coverage and brightness follow remaining percentages; hide empty arcs. Player armor follows paint, boss armor is red. Keep the player's arcs above the reserved 90px bottom HUD.
- Sentinel armor is 2200/3600/5000 before loadout scaling; add 25% shield with the same scaling and no regeneration. Damage drains shield first, then armor.
- Energy gates are pooled, JSON-scheduled, non-destructible and terrain-scrolling. Constant gates span at most 60% of the playfield with a safe lateral route. Periodic gates may span the full width: 3s off, 1s dim warning, 2s active. Active beams deal 90 damage/s, shield first, ignoring projectile-hit invulnerability, without blocking movement. Use swept contact duration and delta time; freeze on pause and clear during outros.
- Both gate types use one shared Howler loop while at least one active beam is visible, at 55% of effects volume. Warning/off-screen/off gates are silent; pause on pause/mute/hidden tabs, stop on deactivation/outro/abort, and unload on disposal. Keep it separate from the six shot voices.
- Below 30% hull health, smoothly pulse a subtle red background overlay at 0.35 Hz; below 10%, use 0.9 Hz. Cap opacity at 0.12, keep it behind ships/projectiles/HUD, animate with delta time, freeze on pause, and hide during destruction outros.
- Show a brief, fading additive hit halo on accepted hits: selected paint for the player, warm orange for enemies. Share its texture, pool enemy halos with their owners, freeze them on pause, and reset them on reuse or destruction.

## Sprite Assets
- Keep original art in `plan/`; runtime sprites must come from transparent PNG atlases and PixiJS v8 `Spritesheet` JSON in `src/assets/sprites/`.
- Use `scripts/prepare_sprites.py` to regenerate selected frames from `ship_02.jpg`, `ship_03.jpg` through `ship_08.jpg`, `ships_sprite_01.jpg`, `tereptargyak_effektek.jpg`, both `terrain-features-sprites` JPGs, and `tereptargyak_sprite_01.jpg`. Preserve opaque highlights, remove the white matte and neighboring fragments, and define shield/ring holes explicitly. Clip heads separately, center pivots without cropping barrels, then normalize orientation; do not treat overlapping or mislabeled illustrations as animation frames.
- Reactor waves may select `dart` scouts or `winged`/`gunship` fighters through a validated optional `variant`. Variants change only pooled atlas art, not combat stats, sizes, movement or rewards.
- Prepare the three floor atlases from `terrain-bg-05.jpg` (industrial), `terrain-bg-04.jpg` (ice), and `terrain-bg-03.jpg` (lava) with the existing sprite script. Preserve aspect ratio and opaque terrain, soften/darken/desaturate it, and blend the vertical wrap to matching edge rows. Do not dematte these full-background frames.
- Prepare four label-free cloud frames from `terrain-clouds-sprites-01.jpg`; remove the white matte, explicitly open the wisp gaps and soften/desaturate the art. Level 2 uses `terrain.decorations: "clouds"` with empty prop/structure lists: five broad low fog sprites at 0.9px/delta and alpha 0.10 near the river, six higher clouds at 4.6px/delta and alpha 0.18. Recycle sprites, freeze both layers on pause and keep them below ships/projectiles. Preserve combat turrets/gates and other levels' decorations.
- Load PNGs through Vite URL imports and `Assets.load`, then parse the JSON with `Spritesheet.parse()` before creating game entities. Surface asset loading failures; do not silently substitute procedural graphics.
- Keep atlas sources in the shared Assets cache while destroying each run's owned frame views without destroying sources used by another run. Handle disposal during asynchronous loading.
- Reuse atlas frames in entity pools. Fit new art to existing virtual sizes, preserving defenses, rewards, scaling and collision radii; change movement/loadouts only for explicitly approved fleet profiles. Use matching color/light masks for ship paint and terrain neon.

## Ship and Economy
- Build the ship as a main `Container` with separate hull, engine flames, shield effect, and hardpoints for nose weapons, wing weapons, and sidekick modules.
- Render the actual shared Ship model in the hangar with an imperative Pixi preview. Update its paint mask in place on color changes rather than recreating the preview; React owns its lifecycle, not its rendering.
- Animate the hangar ship's engine and gentle vertical/lateral hovering with Pixi ticker delta time, keeping the ship and flames inside the preview and disposing the ticker with the preview.
- Support dynamic hull recoloring, for example with `tint` on a separate color-mask layer or a shader, and interchangeable skin textures.
- Destroyed enemies award credits or upgrade points. Players can spend them between levels in a React-based hangar/shop on weapons, armor, generators, and skins.
- Persist exactly one primary and an optional secondary slot plus purchased inventory; equip only owned weapons, swap freely only in the hangar, and snapshot the run. Plasma is initially owned; kinetic costs 300 CR, pulsed laser 450 CR, energy wave 500 CR, bomb 750 CR. Share the existing primary MK damage/cooldown/barrels; speeds are 17/20/24px per delta. Legacy saves receive plasma/no secondary without losing upgrades; reject malformed or partial new loadouts without overwriting their saves.
- Both CTRL keys and pointer dragging fire the primary and independently cooled energy wave. SPACE triggers a bomb once per distinct press, never on hold; provide a touch bomb button. Waves travel 320px each side, deal 30 damage once per spawned enemy, and recharge in 3s. Bombs drop 180px ahead, scroll with terrain, detonate after 0.6s for 80 damage in a 220px radius, and recharge in 8s. Both affect air/ground enemies and boss shields/armor, never the player. Pool visuals and per-spawn hit tracking, freeze on pause, clear on outro/abort, dispose owned textures, and localize the weapon/cooldown HUD in its separate CSS.

## Viewport and State
- Use a fixed portrait virtual resolution (e.g. `720x1280`). Center and scale it to fit the browser window without changing its aspect ratio, using letterboxing or side bars so the playable area and enemy movement space remain consistent.
- Use a React-PixiJS state bridge, such as a Zustand store, for persistent progress: credits, unlocked levels, purchased weapons, and the selected skin. Save this progress to `localStorage`.
- Keep frame-by-frame simulation in the TypeScript game classes, not React state or the persistent store; synchronize meaningful progress changes through the bridge.

## Endless Scrolling and Visual Design
- Endless scrolling describes the background, not an endless level run: each run has a boss encounter and a completion condition.
- Build an endless, vertically scrolling environment with modular chunks and biomes to provide variety and depth.
- Scroll independent parallax layers downward at different speeds: the ground, ocean, or space base is slowest; buildings, platforms, and rocks are faster; clouds, fog, debris, and light beams are fastest.
- Use semi-transparent high-layer elements (`alpha` 0.3-0.6) below or occasionally above the ship. Use dark, offset sprites for terrain shadows to create a 2.5D effect.
- Use vertically seamless textures with `TilingSprite` and scroll their `tilePosition.y` for repeating base layers. Add separate terrain props in random or predefined patterns to reduce repetition.
- Use screen-sized, designed or generated chunks. Pool and recycle chunks that leave the bottom of the screen above the top, updating their terrain props.
- Spread terrain props across the full playfield using randomized types, sizes, and bounded cell jitter rather than two edge columns. Reroll each recycled chunk without allocating new sprites, keeping matching light masks and offset shadows synchronized and subdued.
- Alternate six random props and six structured floor elements per chunk. Use subdued dock lanes, hazard stripes, pits/bridges, vents and guiding arrows; anchor props with 15/18px-offset black shadows at alpha 0.5 and faint neon footprints. Pool faster mist sprites at alpha 0.25 below ships.
- Define each level's hex renderer `backgroundColor`, validated `terrain.floor` and `terrain.decorations` mode in JSON. `props` requires a nonempty prop list and six-entry structure pattern; `clouds` requires both lists empty. Levels 1/2/3 use industrial/ice/lava floors; scroll at 1.3px/delta and wrap by frame height. Preserve separate parallax layers and treat painted terrain as non-interactive. Select only that level's terrain on placement/recycling; never fall back to the global prop set.
- Generators with chain reactions, radar effects, collidable buildings, and slowing fields remain plans only; confirm their gameplay rules before implementing them.
- Progress through distinct biomes and use transition elements such as walls, clouds, or energy shields to conceal seams between different base textures.
- Use a top-down view with a slight perspective that reveals the sides of buildings and rocks.
- Keep backgrounds darker, less saturated, and softer than ships and projectiles so enemies and bullets remain clearly visible.
- Render background neon elements on a separate light-mask layer using `blendMode = 'add'`.
- Animate subtle `alpha` pulses with delta time and offset phases for individual lights. Avoid rapid or intense flashing, and keep enemy projectiles more prominent than background lights.
