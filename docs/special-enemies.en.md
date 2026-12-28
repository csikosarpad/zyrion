# New attack ships

[Magyar](./special-enemies.hu.md) · [Documentation index](./README.en.md)

## Status

The three ships are in the game, level editor and campaign waves on levels 2–4.
Their values are provisional and have not yet been balanced through manual
playtesting. The sheet is not an animation: the drawings beside the assembled
ships show their separated components.

The agreed left-to-right mapping on the [source sheet](../plan/images/raider_backstabber_hook-inspector.jpg)
is raider, backstabber, and interceptor. The assembled ships were extracted into
a separate [`raider-special-fleet` atlas](../src/assets/sprites/raider-special-fleet.png)
and [PixiJS data](../src/assets/sprites/raider-special-fleet.json). The atlas
loads only on levels that use it. To regenerate it from the project root:

```powershell
python scripts\prepare_sprites.py raider-special-fleet
```

## Combat roles

- **Raider (`raider`):** enters horizontally from either side at 4 px/delta,
  follows the player's Y position at up to 2 px/delta, fires horizontal lasers
  at 7 px/delta, and exits.
- **Backstabber (`backstabber`):** a warning remains visible at a fixed point on
  the lower edge for 0.8 seconds before it enters from below, accelerates upward,
  and fires a three-shot plasma spread within 250 px. The projectiles also
  expire after travelling 250 px.
- **Interceptor (`hook`):** enters quickly at the top edge, performs a sharp
  U-turn in the lower third, and fires at the player while returning. It turns
  again above the screen and repeats, including during the boss fight, until
  destroyed or the run ends. Contact damages the player without removing it.
  It travels at 9 px/delta and has a 60% chance to dodge predicted primary
  shots at 9 px/delta for up to 12 delta, with 120 delta between attempts.

The raider and backstabber have 24 base armor; the interceptor has 48. Each
awards 15 base CR, subject to normal level, loadout and difficulty scaling.
The raider deals 12 base damage with a 45-delta
cooldown; the backstabber deals 12 per projectile with a 100-delta cooldown;
the interceptor uses the existing laser.

The new ships appear progressively in several separate waves: each raider or
interceptor wave has two ships, while each backstabber wave has three. The
backstabber groups receive randomly placed, spaced starting positions across
the full playfield.

- Level 2: raiders at 24, 51 and 71 seconds.
- Level 3: raiders at 21 and 64, backstabbers at 46, 78 and 94 seconds.
- Level 4: raiders at 34 and 107, backstabbers at 70 and 124, interceptors at
  55, 112 and 132 seconds.

The additional waves replace existing fighters, keeping combat points unchanged.
Original wave IDs remain, but reduced counts may change their formations.
Existing claims for removed last members remain in the save; the new ships
have separate claims and can award rewards on an unfinished level.

## Server reward preparation

The PHP validator accepts version 2 reward rules containing the three new kinds,
while continuing to accept archived version 1 rules. When a campaign references
a kind missing from the selected rules, the server rejects the incompatible
pair instead of calculating with a missing value. The client now generates
version 2 rules from the new values. The new PHP code and reward rules must be
deployed and archived separately before use; they have not been deployed.

## Remaining implementation and verification

- Validate and deploy a changed campaign explicitly; normal frontend deployment
  preserves a campaign edited on the server.
- Automated tests and browser startup do not replace manual playtesting for
  warning readability, attacks and balance. Database integration also remains
  to be verified separately.
