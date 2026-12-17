# UI and HUD redesign

[Magyar](./redesign-plan.hu.md) · [Documentation index](./README.en.md)

**Status:** implementation in progress, 2026-12-15. The images are visual
references, not screenshots of the current game. The goal is to preserve
existing behavior and modernize the interface, not to copy the images pixel
for pixel.

## References and principles

- Desktop: [new-design.jpg](../plan/new-design.jpg).
- Mobile: [new-design-mobile.jpg](../plan/new-design-mobile.jpg) and
  [new-design-mobile2.jpg](../plan/new-design-mobile2.jpg). The second
  design's menu structure is a good starting point; the final mobile
  behavior needs its own design.
- The ships, enemies, guns and terrain in the images are illustrations. The
  existing in-game art, levels and combat behavior do not need to match them.
- Follow the designs as closely as practical, especially the frames, panels
  and central console HUD. Readability and playability take priority over
  exact visual matching.
- Example values in the designs are not game data. Display only actual state
  and existing rules.

## Desktop layout

On wide screens, use a three-part composition similar to the reference:
information blocks on the left, the game console in the center, and a
tabbed hangar and settings area on the right. Follow the reference where
practical for panel shapes, angular frames, subtle glow and headings; the
**Player Status** box is a particular reference. At smaller widths, adapt
the panels instead of squeezing the game into an unreadable area.

### Left side

- **Player Status:** actual credits and XP, with unsaved run rewards shown
  separately. XP is not a spendable currency; the pictured “Aether” and rank
  are not new gameplay features.
- **Mission Selection:** levels from the campaign, difficulty, and existing
  reward and resistance information. Mark completed levels with a check and
  locked levels with a padlock. Indicators must reflect actual progress on
  the selected difficulty; locked levels cannot be started. Use the validated
  level list rather than hardcoding four entries. The start button defaults to
  the highest unlocked unfinished level for the selected difficulty, or the
  highest unlocked level if all are complete.
- **Quick Stats:** a block for real, currently available data and run
  history. History must remain height-limited, scrollable and paginated.
  Daily rewards, leaderboards and fabricated values must not appear as
  working features.

The image separates selecting a level from starting it. Do not silently
change the current direct-start behavior; if a two-step flow is needed,
agree on it before implementation.

### Right side

- **Hangar | Settings** tabs reorganize the existing functionality. Both
  equipment selection and upgrades belong in the Hangar; there is no separate
  Upgrades tab or mobile menu entry. Labels must be available in every
  supported language.
- **Interactive Ship:** a decorative, schematic ship; its shape does not
  have to match the actual player ship. Extraction from the image is
  acceptable if the quality is sufficient. The image is not a layered
  asset, so first check its resolution and whether the background and
  example labels can be removed. If extraction is unsuitable, agree on an
  alternative.
- Labels or markers by the illustration must show the actually equipped
  weapons and their upgrade tiers; the decorative image must not suggest it
  is an exact, changing ship model. Paint and loadout selection associated
  with the existing ship preview must remain usable.
- **Upgrades & Modules:** the reference's compact, icon-based, segmented
  rows are a good model. Show existing weapons, tiers, prices, unlocks and
  disabled states; pictured new modules are not automatically in scope.
- **Audio & Controls:** use the compact reference panel as a model. Existing
  volume, mute and control information, as well as rules and credits, must
  remain accessible.

## Central console and HUD

- The illuminated technical frame and upper and lower HUD are particularly
  important reference elements. The frame must not cover the playfield or
  touch controls.
- Keep the game at a 720×1280 virtual resolution with proportional scaling.
  The in-game HUD remains imperative HTML/SVG scaled with the canvas;
  per-frame state must not move into React state.
- Keep the score, level, weapon and firepower, boss countdown, defeat ratio,
  and relevant weapon and cooldown status visible.
- The player and boss each have separate segmented shield and armor bars.
  Player armor follows the paint color, boss armor is red and shields are
  cyan. Show the boss HUD only during the encounter, reflecting actual
  remaining defenses.
- Keep the pause/resume icon, bomb control, and energy-wave icon and direction
  arrows usable. Only one optional secondary weapon is equipped at a time:
  show the appropriate control and cooldown.
- HUD glow must not compromise the readability of projectiles, ships or
  labels, or alter movement or collision space.

## Mobile and accessibility

- Replace the three desktop columns with an adaptive mobile layout and
  accessible navigation similar to the second reference. Keep the playfield
  proportional, accounting for browser controls and device safe areas.
- On mobile, credits and XP are also visible in the hangar, and language
  selection is in Settings. The bottom navigation's fullscreen toggle
  requires browser support and reports unsupported or rejected requests.
  The 9:16 aspect ratio may leave unused space at the sides.
- Fix the existing reproduced mobile-start issue: after using the hangar
  start button, the running game must not be outside the visible viewport.
- Any bottom navigation must not cover the game or interfere with dragging
  to move and fire. Opening the menu pauses the run; after closing it, the
  player resumes explicitly. Purchasing and equipment changes remain
  unavailable during an active run.
- Controls must remain usable by keyboard and touch, with localized
  accessible names for icons. All three languages and longer labels must
  fit without clipping or covering important information.

## Implementation and verification

1. Establish the existing start, pause, abort, save and hangar behavior, and
   resolve the open interaction decisions above.
2. Implement desktop frames, blocks and tabs using existing data, followed
   by the responsive mobile layout and the mobile-start fix.
3. Then update the central console and HUD, investigate extracting the ship
   illustration and add markers tied to actual equipment.
4. Verify the hangar, level start, controls, pause and abort, victory/defeat
   saving, upgrades, history and language switching. Add focused regression
   tests for changed behavior.
5. Check desktop and mobile sizes, aspect ratios, touch, safe areas and HUD
   readability in a browser and, where possible, on a physical device.
   `pnpm verify` is the release-quality gate for the completed redesign.

The redesign itself does not require accounts, leaderboards or server-side
result storage. Their current status and future plans are documented in
[run results](./run-results-plan.en.md).

## TODO — implementation tracking

This list is the starting point for resuming work. Mark a task complete only
after its associated verification. Keep the
Hungarian and English checklist statuses synchronized; if work is
interrupted, briefly record what was completed, what remains and which checks
ran next to the relevant item.

- [x] Check the baseline code and campaign and the existing start, save,
  pause, abort and hangar flows.
  Baseline: `pnpm test` 136/136; start and abort also checked in a browser.
- [ ] Resolve any decisions needed if level-selection behavior changes.
  Direct level start is unchanged; two-step selection has not been decided.
  Opening the mobile menu pauses the run; closing it does not resume it.
- [x] Implement the three-part desktop layout and reference-inspired panel
  frames, especially the Player Status box.
  Panels have striped upper-right accents and angular marks on the other
  corners; during a run the luminous sides follow the canvas, without a
  separate frame around the viewport. Decorations do not intercept input.
- [x] Reorganize Player Status, Mission Selection and Quick Stats with real
  data, check/padlock indicators and scrollable run history.
  Statistics use available local history only, with warnings for missing
  older results and failed saves.
- [x] Implement Hangar / Settings tabs and the new layout for
  existing upgrade, audio, control and informational features.
  Equipment and icon-based segmented upgrade rows share
  the Hangar. Settings sliders show percentages, controls use separate
  rows and desktop tabs have angular markers; existing controls and
  collapsible panels remain. Keyboard volume
  adjustment and collapsing were checked in all three languages, and the
  mobile layout at 320×568 and 390×844 in a browser. Automated tests cover
  keyboard tab switching and information dialogs; physical-device checks are
  tracked under the mobile task.
- [ ] Implement the mobile layout and navigation; fix the reproduced
  start/scroll issue and check safe areas.
  Partially complete: the three menu entries have icons and labels, with
  buttons at least 44×44 pixels. Labels fit in all three languages at
  320×568 and 390×844 in a browser. At 320×568, all three menus pause an
  active run, leave it paused on close, return focus to the trigger and do
  not overlap the canvas. Physical-device and safe-area verification remain.
  On short windows wider than 700 pixels, the running canvas no longer has a
  480-pixel minimum height and starting a run scrolls to the top. The
  proportional canvas fits at 844×390 and 1024×600. In landscape the very
  narrow scaled HUD can still overlap or overflow; further landscape layout
  work is deferred for now.
- [ ] Update the central console and upper/lower HUD while preserving
  existing displays, colors, scaling and controls.
  Partially complete: technical panels, defense bars and control styling,
  larger labels at small scales; fixed bar sizing in playtest. Wave and bomb
  controls checked in a browser, boss bars with an isolated HUD state. The
  previous straight lower HUD was restored instead of the curved panel.
  Further visual and physical-device checks remain.
- [x] Check whether the decorative ship can be extracted; if suitable, tie
  its markers to actual equipment; otherwise agree on an alternative.
  The 205×154 illustration extracted from the reference is not the actual
  ship; primary and secondary weapon names and MK tiers reflect the current
  loadout. The labels connect to the illustration with callout lines. The
  secondary label and marker are hidden when the slot is empty. The
  existing Pixi ship preview remains unchanged. Checked all three languages,
  empty and equipped secondary slots, upgrading, run-time
  disabling, and 320×568 and 390×844 browser sizes; not on a physical device.
- [ ] Add focused regression tests for changed behavior and verify that
  gameplay, saving, upgrades and language switching are preserved.
  Focused server-rendered tests cover the hangar, settings, mobile navigation
  and ship illustration. `pnpm run test:ui` checks short-window starts,
  canvas scaling, mouse dragging, pause, touch navigation, focus, settings and
  isolated HUD states in all three languages in Chromium. An isolated save
  also exercises hangar purchases, independent weapon upgrades, persistence
  after reload, language switching and run-time equipment locking. It is part of
  `pnpm verify`; install the
  browser first with `pnpm exec playwright install --only-shell chromium`.
- [ ] Check desktop and mobile sizes, touch, keyboard, HUD and accessibility
  in a browser and, where possible, on a physical mobile device.
- [ ] Update related HU/EN documentation, run the `pnpm verify` gate and
  record checks not run and known limitations.
