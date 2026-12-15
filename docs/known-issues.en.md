# Known issues

[Magyar](./known-issues.hu.md) · [Documentation index](./README.en.md)

Open confirmed bugs and separately identified issues needing verification.
Where possible, record symptoms, environment, reproduction and verification
status. This is not a comprehensive audit; planned features and accepted
limitations are not automatically bugs.

## Boss energy ring can appear distorted on mobile

- **Status:** open; cause and fix unknown. Reported 2026-12-15.
- **Environment:** Samsung Galaxy A54, Android 16; Chrome 159.0.8154 and Edge
  159.0.4402.56. Seen both in and outside fullscreen.
- **Reproduction:** during the first level's boss fight, below 30% armor,
  observe the energy ring's warning and blast. On the reported device, a
  distorted cone-like shape appears instead of the ring.
- **Expected:** an expanding energy ring with escape gaps appears correctly
  around its center.
- **Investigation:** the ring appeared normal in an isolated scene in local
  Chromium. Firefox on the phone has not yet been compared; a device- or
  browser-specific rendering cause is only a possibility. No damage-related
  discrepancy has been established.
- **Next step:** reproduce and verify on the affected device, preferably also
  in Firefox, then fix the cause and add a regression test.

## Campaign-dependent tests can fail after valid edits

- **Status:** open, documented reliability issue.
- **Reproduction:** after a valid edit to the editable campaign, some
  [rules tests](../src/game/rules.test.ts) still check specific wave and gate
  data, so `pnpm verify` can fail even when the campaign is valid.
- **Expected:** stable fixtures verify specific behavior, while the current
  campaign passes its general validation.
- **Details and acceptance criteria:** [quality roadmap](./senior-readiness-roadmap.hu.md) (HU).

## Needs verification: HUD in very short landscape viewports

- **Status:** possible display issue, not yet specifically confirmed.
- The [redesign plan](./redesign-plan.en.md) notes that the HUD may overlap or
  extend outside the screen when scaled very narrow in landscape. Canvas
  visibility was checked in short windows, but that alone does not establish
  correct positioning of every HUD element.
- **Next step:** record a reproducible viewport, language and affected elements,
  then fix and add a focused test if necessary.
