# Weapon progression and campaign scaling

2026-12-11

[Magyar](./weapon-progression.hu.md)

**Type:** implemented behavior and design proposals awaiting approval.
[Documentation index](./README.en.md)

Implemented values were checked on 2026-12-11 against
`src/game/config/config.ts` and `src/game/rules.ts`. Firepower, boss-time and
economy tables are theoretical calculations from source data, not playtests or
measurements on a physical device.

## Status and objective

The MK.6 maximum and level-based primary weapon purchase unlocks are implemented.
MK.10, progressive unlocking of higher MK tiers and the firing-interval floor
remain design proposals, not implementations.

The planned longer campaign, with increasingly difficult enemies, needs more
upgrade opportunities. Upgrades should provide a meaningful advantage and make
earlier levels easier to replay without making later boss fights too short.

## Current behavior

Before the first victory, each enemy or gate awards its full credit value once,
then 50% on every subsequent attempt (rounded down), including claims exhausted
under the previous rule. This permits credit farming before victory. Completed-level replays
award no credits. Score is unchanged; every destruction awards XP equal to the
original credit value, including replays. XP cannot be spent. Victory and defeat
save the run's credits and XP; aborting discards them. Older saves start at zero
XP and cannot recover earlier per-enemy claims; their last unlocked level is
treated as incomplete until its next win.
The hangar shows pending run rewards live alongside saved balances; on small
screens they also appear above the playfield.
The HUD and result screen also show the defeated share of all scheduled
enemies, the boss and gates; 100% does not currently grant a bonus.
Claims use persistent wave IDs plus member positions and gate IDs. Legacy
campaigns must be saved once in the editor before playing; automatic FTP
deployment preserves the server campaign and does not update the PHP API.
Local storage is not tamper-proof and cannot establish a trusted leaderboard.

- All five weapons store independent MK.1–MK.6 levels in `weaponTiers`.
- Plasma is owned initially; kinetic is granted free on unlocking level 2
  and laser on unlocking level 3, including existing saves. Previous purchases
  are not refunded. Energy wave and bomb remain available from
  level 1 for their usual prices. Weapons already owned in older saves can
  still be equipped and upgraded; replaying earlier levels does not restrict
  the loadout. Locked weapons not already owned are hidden in the hangar.
- MK.5 → MK.6 costs 750 CR per weapon; armor and generator still stop at MK.5.
  Existing saved upgrades are preserved.
- Primary base damage: plasma 6, kinetic 8, laser 10.
- Each tier adds 2 damage; MK.3 replaces two barrels with three.
- Firing interval: `12 - tier` delta units, where `tier = MK - 1`.
- Plasma wing shots diverge by 0.06 radians, while kinetic and laser fire straight.
  The laser pulse visually widens by 12% per tier; collision still uses its centerline.
- On level 2 plasma deals 30% damage; from level 3 plasma deals 15% and kinetic
  30% to all enemies and gate poles. Laser and secondaries are unaffected. This
  encourages switching but does not prohibit winning with older weapons.
- Heavy and bomber base armor increases by 6 per level, like the existing scout
  and fighter progression; boss base stats remain unchanged.
- Secondary weapons gain another 25% of base damage per tier.
  Energy wave base damage is 30 with a 3-second cooldown; bomb values are 80 and 8 seconds.
  Energy waves neutralize the bomber's homing bomb during its warning or flight
  when they hit the bomb itself, not its target marker.
- The loadout-based enemy health multiplier uses theoretical DPS from both
  equipped weapons and is capped at 2.25×. This limits the loadout adjustment,
  not the base health designed for later levels.
- Hangar and HUD values represent theoretical single-target damage per second.
  They combine all primary barrels with secondary damage divided by cooldown;
  the current reload state does not reduce the displayed rating. The hangar
  shows damage before resistance; the HUD applies the current level's resistance.
  Neither value guarantees that diverging shots actually hit the target.

Sources: [weapon and scaling rules](../src/game/rules.ts),
[levels](../public/levels.json), [progress type](../src/types/game-state.ts).

## Why raising the maximum alone is insufficient

The current formula increases damage and firing frequency simultaneously.
Keeping it unchanged would produce the following laser progression:

Calculation snapshot: **2026-12-11**. Damage/s uses damage × barrels × 60 Hz /
delta-time cooldown. Boss time assumes continuous hits, 5000 base armor, 25%
shield and 2.25× scaling. These are theoretical model results, not gameplay or
hardware measurements. Upgrade costs are summed from the `upgradePrice` formula
in `rules.ts` and the base price in `config.ts`.

| Maximum | Laser damage/s | Theoretical Magma Core boss defeat time | Upgrade cost per weapon |
|---|---:|---:|---:|
| MK.5 | 405 | 34.7 s | 1500 CR |
| MK.6 | 514.3 | 27.3 s | 2250 CR |
| MK.8 | 864 | 16.3 s | 4200 CR |
| MK.10 | 1680 | 8.4 s | 6750 CR |

These times assume continuous hits from every barrel, no secondary weapon,
the current 5000 base armor, 25% shield and 2.25× loadout scaling.
They exclude boss entry, evasive movement and the destruction outro.

MK.10 would deliver more than three times the current MK.6 firepower while
the loadout-based health multiplier has already reached its cap.

## Recommended direction

1. **MK.6 implemented:** a modest increase for the current four-level campaign.
2. **MK.10 for a longer campaign:** retain independent progression for every weapon.
3. **Limit firing acceleration:** for the later expansion, use a proposed minimum
   interval of 6 delta units, or 0.1 seconds in the game's 60 Hz delta-time units.
   The proposed formula is `max(6, 12 - tier)`; damage progression and barrel counts stay unchanged.
   This would give the MK.10 laser 840 damage/s instead of 1680, approximately
   twice the former MK.5 firepower, or approximately 1.6 times the current MK.6.
4. **Progressive unlocking:** MK.5–6 in the early campaign, MK.7–8 later,
   and MK.9–10 in the later campaign portion. Exact level boundaries remain undecided.
   Unlocked and purchased tiers remain available when replaying earlier levels.
5. **Secondary weapons:** retain the current +25% of base damage per tier.
   At MK.10, energy waves would deal 97.5 and bombs 260 damage per activation,
   with unchanged range and cooldown.

## Enemies and economy

- Increase the base statistics designed for later levels rather than relying
  exclusively on scaling that follows the player's upgrades. Removing the
  current 2.25× cap is not part of this proposal.
- Balance new levels' base health, shields, damage and attack patterns together
  with the weapon tiers available in that campaign portion.
- With the current price formula, reaching MK.10 costs 6750 CR per weapon.
  Destroying every enemy and boss scheduled in the campaign and disabling each
  gate once yields a theoretical 1455 / 1925 / 2555 / 2775 CR across the
  four-level campaign as of 2026-12-13, or 8710 CR combined. This covers the
  current four levels, not a final campaign-wide maximum; the campaign can grow.
  The calculation sums wave counts from `public/levels.json` and rewards from
  `src/game/config/config.ts`; it assumes every reward-bearing target is
  destroyed. This is a theoretical data calculation, not a playtest. Each gate
  awards 35 CR once.
- Plan later-level rewards and upgrade prices together, including weapon
  purchases, armor and shield generators. Excessive repetition of the same
  early level should not become mandatory.

## Open decisions and verification

- MK.6 is implemented; the long-term MK.10 maximum still needs approval.
- A stronger bomb and a new effect need separate design and approval; current
  damage and visuals remain unchanged.
- Decide the level boundaries and conditions for unlocking higher tiers.
- Playtest the 6-delta minimum and later enemy/reward values; the theoretical
  defeat times above are not a substitute for playtesting.
- Preserve saves and independent weapon tiers during implementation.
  Segments, buttons, purchase limits and validation must follow the shared
  weapon maximum, independently of armor/generator limits.
- Verify upgrade costs, firing intervals, damage/s values, save restoration
  and replaying earlier levels.
