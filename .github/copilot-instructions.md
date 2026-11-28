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
- Support Hungarian and English throughout the UI, game HUD, and error messages. Persist the language choice and allow switching without restarting a run.
- Use compressed runtime audio assets while retaining the originals. Include creator/source credits from `plan/music_licenses.txt` in the in-game credits and production build.
- Define designed levels and enemy waves in JSON; Tiled can be used as an authoring tool.

## Level Progression
- The game consists of multiple levels. Each level ends with a boss that must be defeated to complete the level and unlock progression to the next.
- Completed levels can be replayed, but each replay requires fighting through the level and defeating its boss again.
- Retain ship upgrades across levels and replays so that earlier levels become easier as the ship improves.

## Ship and Economy
- Build the ship as a main `Container` with separate hull, engine flames, shield effect, and hardpoints for nose weapons, wing weapons, and sidekick modules.
- Support dynamic hull recoloring, for example with `tint` on a separate color-mask layer or a shader, and interchangeable skin textures.
- Destroyed enemies award credits or upgrade points. Players can spend them between levels in a React-based hangar/shop on weapons, armor, generators, and skins.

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
- Progress through distinct biomes and use transition elements such as walls, clouds, or energy shields to conceal seams between different base textures.
- Use a top-down view with a slight perspective that reveals the sides of buildings and rocks.
- Keep backgrounds darker, less saturated, and softer than ships and projectiles so enemies and bullets remain clearly visible.
- Render background neon elements on a separate light-mask layer using `blendMode = 'add'`.
- Animate subtle `alpha` pulses with delta time and offset phases for individual lights. Avoid rapid or intense flashing, and keep enemy projectiles more prominent than background lights.
