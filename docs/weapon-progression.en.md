# Weapon progression and campaign scaling

2026-12-11

[Magyar](./weapon-progression.hu.md)

**Type:** implemented behavior and design proposals awaiting approval.
[Documentation index](./README.en.md)

The original implemented values were checked on 2026-12-11 against
`src/game/config/config.ts` and `src/game/rules.ts`. Firepower, boss-time and
economy tables are theoretical calculations from source data, not playtests or
measurements on a physical device.

## New balance feedback — 2026-12-14

- The user tested Neon Forge on Normal with an MK.6 laser, MK.4 energy wave
  and maximum armor/generator upgrades, and found the loadout disproportionately
  strong against its enemies. This is one specific playtest, not approval of
  the other levels or difficulties.
- Frontline calibration is active in the isolated launcher. This laser deals
  25 damage per projectile with three barrels and a 7-delta cooldown: about
  643 theoretical damage/s. The energy wave deals 65.625 damage every three
  seconds; simply adding its average gives about 665 theoretical damage/s.
  The wave can hit multiple targets, but barrel hits are not guaranteed.
- At the time of the playtest, loadout-based enemy health reached its 2.25× cap; Normal added
  another 1.25×. At the first scout wave's scheduled time of one second,
  within-stage growth yields about 35 armor: two laser hits or one energy
  wave suffice. At the first fighter wave's scheduled time of 10 seconds,
  the result is 81 armor, or four laser hits. Exact spawn timing and hits may
  vary. Maximum test defenses with calibration are 264 armor and 192 shield.
- For comparison, the same launcher's calibrated MK.1 plasma without a
  secondary yields 75 theoretical damage/s and a 1.118× loadout health
  multiplier. The two loadouts differ in weapon and equipment, so this is not
  a controlled playtest. Roughly 8.9× firepower corresponds to only about
  2.0× loadout-based enemy health.
- **Agreed design direction:** the entire acquired loadout and every upgrade
  tier remain usable when starting a new difficulty cycle; balance the
  challenge on the enemy side. There is no restarted weapon profile or
  temporary weapon cap. Level transitions do not reset upgrades. Acquired
  upgrades must remain advantageous and earlier levels should still become
  easier to replay within the same difficulty.
- **Further verification:** record detailed Hard playtesting with different
  loadouts carried over from earlier difficulties and freely configured loadouts.
  If changes are needed, assess targeted
  enemy scaling separately for scout/fighter hit counts, heavy/bomber roles,
  turrets and gates, and boss armor, shield and actual encounter duration.
  Also measure survival and available credits, accounting for calibration and
  the wave's area effect. A global health-cap increase alone is not a solution.
- On 2026-12-14 the user tested and accepted the current Normal and Nightmare
  balance, then accepted Hard too. No separate Hard playtest details were
  reported. This preceded the MK.7–9 expansion, which was approved separately.
- After MK.7–9 were introduced, the user said the level is good for now. The
  level, loadout and test scope were not specified; this does not establish
  balance across every new tier.

## Status and objective

The MK.9 maximum, difficulty-based progressive unlocks and seven-delta
minimum base firing interval are implemented. Kinetic overdrive can reduce
that interval to six delta units. Weapon MK.10 remains unapproved.

The planned longer campaign, with increasingly difficult enemies, needs more
upgrade opportunities. Upgrades should provide a meaningful advantage and make
earlier levels easier to replay without making later boss fights too short.

## Current behavior

Before the first victory, each enemy or gate awards full credits and XP once,
then 35% of each on every subsequent attempt (rounded down), including claims exhausted
under the previous rule. This permits farming before victory. Completed-level replays
award neither credits nor XP. Score is unchanged; XP cannot be spent. Victory and defeat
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

- All five weapons store independent MK.1–MK.9 levels in `weaponTiers`.
  The cap is MK.6 on Easy; unlocking Normal, Hard and Nightmare raises it to
  MK.7, MK.8 and MK.9 respectively. Earned tiers remain usable on lower difficulties.
- Kinetic is owned initially; plasma is granted free on unlocking level 2
  and laser on unlocking level 3, including existing saves. Previous purchases
  are not refunded. Energy wave and bomb remain available from
  level 1 for their usual prices. Weapons already owned in older saves can
  still be equipped and upgraded; replaying earlier levels does not restrict
  the loadout. Locked weapons not already owned are hidden in the hangar.
- MK.5 → MK.6 costs 750 CR per weapon; MK.7–9 cost 900 / 1050 / 1200 CR
  respectively. Armor and generator stop at MK.10.
  Existing saved upgrades are preserved.
- Primary base damage: kinetic 6, plasma 8, laser 10; speeds are 20/16/26
  pixels per delta.
- Each tier adds 2 damage; MK.3 replaces two barrels with three.
- Firing interval: `max(7, 12 - tier)` delta units, where `tier = MK - 1`.
- Kinetic diverges from MK.3; sustained fire accelerates over 1.5 seconds to
  a six-delta interval and spreads wider. Plasma and laser fire straight.
  Plasma deals 50% splash damage within 50 pixels and 25% bonus shield damage.
  Laser pierces with remaining damage and gains 15% heat focus after five
  consecutive hits on the same target. The laser pulse visually widens by
  12% per tier; collision still uses its centerline.
- On level 2 kinetic deals 30% damage; from level 3 kinetic deals 15% and plasma
  20% to all enemies and gate poles. Laser and secondaries are unaffected. This
  encourages switching but does not prohibit winning with older weapons.
- Heavy and bomber base armor increases by 6 per level, like the existing scout
  and fighter progression; boss base stats remain unchanged.
- Secondary weapons gain another 25% of base damage per tier.
  Energy wave base damage is 30 with a 3-second cooldown; bomb values are 80 and 8 seconds.
  T selects sideways waves, V cycles four diagonal and two straight directions,
  and the on-screen button cycles all seven; HUD arrows show the selection.
  Straight modes launch one centered wave front with unchanged damage.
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
  The display and health scaling use the base firing interval and exclude
  overdrive, splash, shield bonus and heat focus.

Older saves without a loadout start with kinetic; existing plasma inventory,
selection, upgrades and credits are preserved, with starter kinetic and unlocked
campaign weapons added. Server accounts add missing weapons on read and persist
them on the next equipment change. The account backend is currently suitable
only for local testing, not production deployment. Normal FTP frontend deployment
does not update the account API or shared shop rules; `deploy:api:ftp` updates
only the level editor endpoint. See the [API guide](../api/SETUP.en.md).

Sources: [weapon and scaling rules](../src/game/rules.ts),
[levels](../public/levels.json), [progress type](../src/types/game-state.ts).

## Why raising the maximum alone is insufficient

The old formula without a floor would increase damage and firing frequency
simultaneously. Extending it unchanged would produce the following laser
progression; the MK.8 and MK.10 figures are not the current behavior:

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

These historical times assume continuous hits from every barrel, no secondary weapon,
the then-current 5000 base armor, 25% shield and 2.25× loadout scaling.
They exclude boss entry, evasive movement and the destruction outro.

MK.10 would deliver more than three times the current MK.6 firepower while
the loadout-based health multiplier has already reached its cap.

## Accepted and implemented direction

- MK.7–9 become purchasable as successive difficulties unlock. Each weapon
  keeps its own tier, including on earlier levels and lower difficulties.
- Primary fire remains at MK.6's seven-delta interval; each tier still adds
  two base damage. Secondaries continue to gain 25% of base damage per tier,
  without changing range or cooldown. Kinetic overdrive can accelerate below
  the base interval to six delta units.
- With the new difficulty combat multipliers supplied on 2026-12-15, the level 3
  boss, a calibrated laser without a secondary and with continuous hits from
  all barrels and the 2026-12-17 campaign's 4700 boss armor gives theoretical
  times of Easy/MK.6 20.6, Normal/MK.7 37.4, Hard/MK.8 54.8 and
  Nightmare/MK.9 69.6 seconds. These are not playtests.

## Enemies and economy

- Increase the base statistics designed for later levels rather than relying
  exclusively on scaling that follows the player's upgrades. Removing the
  current 2.25× cap is not part of this proposal.
- Balance new levels' base health, shields, damage and attack patterns together
  with the weapon tiers available in that campaign portion.
- With the current price formula, reaching MK.10 costs 6750 CR per weapon.
  Destroying every enemy and boss scheduled in the campaign and disabling each
  gate once yields a theoretical 1455 / 1925 / 2455 / 2675 CR on Easy across the
  four-level campaign as of 2026-12-13, or 8510 CR combined. This covers the
  current four levels, not a final campaign-wide maximum; the campaign can grow.
  The calculation sums wave counts from `public/levels.json` and rewards from
  `src/game/config/config.ts`; it assumes every reward-bearing target is
  destroyed. This is a theoretical data calculation, not a playtest. Each gate
  awards 35 CR once.
- Plan later-level rewards and upgrade prices together, including weapon
  purchases, armor and shield generators. Excessive repetition of the same
  early level should not become mandatory.

## Open decisions and verification

- The long-term MK.10 maximum still needs approval.
- A new bomb effect needs separate design; MK.7–9 use the existing damage formula.
- Playtest the seven-delta minimum, the economy of the new tiers and difficulty
  balance; the theoretical defeat times above are not a substitute for playtesting.
- Preserve saves and independent weapon tiers during implementation.
  Segments, buttons, purchase limits and validation must follow the shared
  weapon maximum, independently of armor/generator limits.
- Verify upgrade costs, firing intervals, damage/s values, save restoration
  and replaying earlier levels.
