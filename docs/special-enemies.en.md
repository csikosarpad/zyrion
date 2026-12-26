# New attack ships

[Magyar](./special-enemies.hu.md) · [Documentation index](./README.en.md)

## Status

The three ship frames are prepared, but **the ships are not yet present in the
game, level editor, or campaign**. The sheet is not an animation: the drawings
beside the assembled ships show their separated components.

The agreed left-to-right mapping on the [source sheet](../plan/images/raider_backstabber_hook-inspector.jpg)
is raider, backstabber, and interceptor. The assembled ships were extracted into
a separate [`raider-special-fleet` atlas](../src/assets/sprites/raider-special-fleet.png)
and [PixiJS data](../src/assets/sprites/raider-special-fleet.json). The game
does not load this atlas yet. To regenerate it from the project root:

```powershell
python scripts\prepare_sprites.py raider-special-fleet
```

## Planned combat roles

- **Raider (`raider`):** enters horizontally from either side, follows the
  player's Y position, fires fast horizontal laser pulses, and exits.
- **Backstabber (`backstabber`):** a warning remains visible at a fixed point on
  the lower edge for 0.8 seconds before it enters from below, accelerates upward,
  and attacks with a short-range plasma spread.
- **Interceptor (`hook`):** enters quickly at the top edge, performs a sharp
  U-turn in the lower third, and fires at the player on its return.

Combat values may be provisional but have not yet been configured or balanced
through playtesting. The agreed campaign approach is to partially replace
existing waves on levels 2–4; affected waves and exact timings are not yet
selected. Previously used wave IDs must not be reused: new waves receive new
reward identities, while existing claims must be preserved.

## Remaining implementation and verification

- Give the new roles distinct types, profiles, pooled movement, weapons and
  visible warnings; align pause and outro lifecycle with existing enemies.
- Load the atlas only for levels that need it, and release owned frame views
  without destroying their shared source.
- Update the editor, TypeScript and PHP validation, combat budget and pool
  capacity calculations, and reward rules together. Continue accepting archived
  historical reward rules.
- Validate and deploy a changed campaign explicitly; normal frontend deployment
  preserves a campaign edited on the server.
- Add automated movement, warning, save and validation tests, then playtest
  readability and balance manually.
