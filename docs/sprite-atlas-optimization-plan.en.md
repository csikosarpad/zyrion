# Sprite atlas optimization plan

Hungarian version: [Sprite-atlasz optimalizálási terv](./sprite-atlas-optimization-plan.hu.md)

**Type:** implementation status, dated measurements and open proposals.
[Documentation index](./README.en.md)

## Goal

Reduce the runtime memory and download cost of PixiJS sprites while preserving:

- a minimal sprite set for the hangar,
- level-, fleet-, terrain-, and effect-specific gameplay loading,
- explicit errors for missing assets,
- the original artwork, pooling, and deterministic sprite generation workflow.

## Historical baseline — 2026-11-30

This is the pre-expansion snapshot, not the current state. Atlas and file counts,
plus compressed PNG/JSON sizes, were read from the sprite directory. RGBA8 values
are estimates calculated from image dimensions, not physical-device or GPU
profiler measurements.

- 21 PNG and 21 Spritesheet JSON files in `src/assets/sprites/`,
- 14.56 MiB of compressed PNG files,
- 59 KiB of JSON,
- approximately 78.1 MiB of RGBA8 texture memory when every source is uploaded,
- both the hangar and gameplay loaded the same complete catalog,
- `loadSpriteAssets()` loaded atlases sequentially.

Combining JSON files alone provides negligible savings. The relevant costs are the PNG bitmaps, their full-resolution GPU copies, and unnecessarily broad loading scopes.

## Implementation stages

### 1. Minimal hangar assets

The hangar loads only `player-core`, containing the player ship, its paint mask and the four nose cannons.

Acceptance criteria:

- no gameplay fleet, floor, cloud, gate, or explosion loading in the hangar,
- paint switching continues to use the existing mask,
- hangar disposal destroys owned frame views only,
- shared `Assets` cache sources remain intact.

### 2. Level- and fleet-specific gameplay loading

The gameplay loader selects assets from the validated `Level`:

- one floor atlas,
- the active fleet atlas,
- clouds only for `decorations: "clouds"`,
- prop atlases only when referenced by the level,
- shared combat assets for gates, turrets, wrecks, shields, and active explosions.

The future green-plasma explosion atlas remains available to the generator but is not part of runtime generation or loading.

Acceptance criteria:

- levels 1–4 load only their own floor and fleet,
- level 2 does not load props,
- every required frame failure is explicit,
- no silent procedural fallback or fallback to another atlas.

### 3. Atlas lifecycle

- Only successfully loaded `Spritesheet` objects are disposed.
- Failed initialization cannot return a partial asset set.
- Source textures remain in the shared `Assets` cache.
- Interrupted hangar loading and gameplay shutdown use the same ownership rules.

### 4. Targeted atlas consolidation

Safe consolidations are grouped by purpose:

| New atlas | Consolidated source atlases | Dimensions |
| --- | --- | --- |
| `player-core` | Tier 3 reference player (`plan/images/player-reference-tier3.png`), light mask + four `nose_*` barrels (`plan/images/nose_*.png`) | 1024×428 |
| `terrain-combat` | `terrain-features-sprites` + `terrain-features-sprites-02` | 1024×1237 |
| `terrain-props` | `tereptargyak_effektek` + `tereptargyak_sprite_01` | 1024×1463 |
| `fortress-fleet` | `ship_04` + `ship_05` | 1024×1120 |
| `reactor-fleet` | `ship_06` + `ship_07` + `ship_08` | 1024×1770 |
| `neon-forge-fleet` | scout + fighter + heavy + bomber + boss + turret head | 1024×736 |
| `neon-forge-fleet-light` | all six fleet light frames | 512×660 |
| `combat-weapon` | bomber bomb frame | 256×256 |

Atlas names and pixel dimensions above describe the 2026-11-30 sprite snapshot;
dimensions came from PNG IHDR and spritesheet metadata. These are file
properties, not device memory measurements.

### Biome atlases and level names

| Level | Level name | Biome | Runtime atlas |
| --- | --- | --- | --- |
| 1 | Neonkohó / Neon Forge / Neonwerk | Orbital Industrial Zone | `neon-forge-floor` |
| 2 | Kristályhasadék / Crystal Rift / Kristallkluft | Crystalline Mountain World | `crystal-rift-floor` |
| 3 | Magmamag / Magma Core / Magmakern | Volcanic Reactor Complex | `magma-core-floor` |
| 4 | Sarkvidéki Front / Polar Front / Polarfront | Antarctic Research Base | `antarctic-floor` |

The original `terrain-bg-05.jpg`, `terrain-bg-04.jpg`, and `terrain-bg-03.jpg` source images remain unchanged under `plan/images/`.

The 2026-11-30 consolidation kept level terrain and boss fleets in separate
atlases. The current four-level loading inventory is below. Running
`prepare_sprites.py` without arguments regenerates only runtime atlases;
original JPG sources remain under `plan/`.

## Historical development snapshot

Status recorded: **2026-11-30**

Base commit: `69a841cf5dfc63052eeac81932692a4d6a33396b`

The status includes changes currently present in the working tree and not yet committed.
This three-level measurement is a historical snapshot, not a complete asset or
visual verification of the current four-level campaign. A later file-size
inventory and RGBA8 estimate include the fourth level; its visual verification
and physical-device measurement remain outstanding.

The historical figures below count atlas files and compressed file sizes from
that snapshot; RGBA8 values are estimates from PNG dimensions. No physical-device
or PixiJS GPU profiling was performed.

| Metric | Baseline | Snapshot 2026-11-30 | Result |
| --- | ---: | ---: | --- |
| Atlas pairs | 21 | 14 | **−7 pairs** |
| Total PNG size | 14.56 MiB | 12.70 MiB | **−1.86 MiB (−12.8%)** |
| Total JSON size | 59.00 KiB | 47.05 KiB | **−11.95 KiB (−20.3%)** |
| Total RGBA8 atlas memory | 78.07 MiB | 62.74 MiB | **−15.33 MiB (−19.6%)** |
| Hangar load | 21 atlases / 78.07 MiB | 1 atlas / 1.22 MiB | **−76.85 MiB (−98.4%)** |
| Level 1 runtime RGBA8 | 78.07 MiB | 38.97 MiB | **−39.10 MiB (−50.1%)** |
| Level 2 runtime RGBA8 | 78.07 MiB | 37.74 MiB | **−40.33 MiB (−51.7%)** |
| Level 3 runtime RGBA8 | 78.07 MiB | 42.57 MiB | **−35.50 MiB (−45.5%)** |
| Runtime loader imports | 21 PNG + 21 JSON | 14 PNG + 14 JSON | **−33.3%** |

### Current atlas inventory — 2026-12-11

The campaign and atlas dependencies were derived from `public/levels.json` and
`src/game/assets/SpriteAssets.ts`. Per-level rows summarize atlases requested by the
loader. PNG and JSON sizes were measured from file byte counts. RGBA8 is an
estimate calculated as PNG IHDR width × height × 4, converted to MiB. This is
not a physical-device or GPU measurement, excludes PixiJS/browser overhead and
does not represent memory retained by shared `Assets` cache textures between
level transitions.

| Scope | PNG+JSON pairs | Compressed PNG | JSON | Estimated RGBA8 |
| --- | ---: | ---: | ---: | ---: |
| Current sprite catalog | 18 | 16.25 MiB | 70.78 KiB | 65.77 MiB |
| Hangar | 1 | 0.26 MiB | 4.47 KiB | 2.13 MiB |
| Level 1 — Neon Forge | 12 | 9.36 MiB | 44.53 KiB | 44.20 MiB |
| Level 2 — Crystal Rift | 12 | 9.75 MiB | 44.53 KiB | 44.20 MiB |
| Level 3 — Magma Core | 11 | 10.90 MiB | 52.47 KiB | 46.18 MiB |
| Level 4 — Polar Front | 12 | 9.92 MiB | 55.26 KiB | 43.32 MiB |

## Completed

- Minimal dedicated hangar atlas.
- Level-, fleet-, and biome-specific sprite loading.
- Targeted terrain, combat, and fleet atlas consolidation.
- Removal of unused legacy and future runtime atlases.
- Runtime generation list and atlas composition tests.
- Fixed the level 3 `ventRound` → `vent_round` frame-resolution regression.
- As of 2026-11-30, visually verified the hangar and three then-available
  level starts; the later Polar Front level was not included.
- Neon Forge now replaces the former `ship_03` harbor atlas on level 1.
- `neon-forge-floor` is a direct 720×1152 texture without the former 1024×1160 padding canvas.
- Unused `ship_03`, `fortress-fleet`, and `reactor-fleet` atlas pairs, the three floor light images, and Crystal Rift `_old` copies have been removed from the runtime sprite directory. The generator no longer produces these by default.
- The bomber bomb atlas loads only when the validated campaign contains a bomber wave.
- The neon light atlas retains all six fleet frames in a 512×660 compact layout and is skipped on devices reporting less than 4 GB of memory.
- Hit feedback uses a pooled additive copy of the hit ship's own texture rather than a separate full-circle texture.
- Player and boss defense state is shown only by segmented HUD bars.

## Validation

After each stage:

1. `pnpm verify`
2. Visually check the hangar and all four levels. The historical check covered
   only the three levels available on 2026-11-30.
3. Re-measure build output and estimated RGBA8 usage; physical-device
   measurement is a separate task.

## Recommended next steps

- Investigate measurement-based consolidation of the three active explosion atlases.
- Parallelize runtime loading if measurements show improved startup time.
- Verify real PixiJS GPU texture usage on representative target hardware.
