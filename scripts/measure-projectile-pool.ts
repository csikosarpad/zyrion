import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Container, Texture } from 'pixi.js';
import { CORE_CONFIG } from '@/game/config/config';
import { newCampaignProgress } from '@/game/progression/CampaignProgress';
import { EnemyFire } from '@/game/enemies/EnemyFire';
import { EnemySpawner } from '@/game/enemies/EnemySpawner';
import { validateCampaign } from '@/shared/campaignValidation';
import { ProjectileSystem } from '@/game/combat/ProjectileSystem';
import { PlayerSimulation } from '@/game/PlayerSimulation';
import { defaultWeapons, enemyLoadoutFor, hostileWeaponFor, kineticOverdriveCooldown, primaryShotAngle, primaryWeaponForProgress, WIDTH, HEIGHT } from '@/game/rules';
import type { Level, Progress } from '@/types/game-state';
import type { HostileWeaponKind, PrimaryWeaponKind, ProjectileKind } from '@/types/weapon';
import type { ProjectileVisual } from '@/game/visuals';

const campaign = (await validateCampaign(JSON.parse(readFileSync('public/levels.json', 'utf8')))).levels;
const fleet = {
  scout: Texture.WHITE, fighter: Texture.WHITE, heavy: Texture.WHITE, bomber: Texture.WHITE,
  boss: Texture.WHITE, turret: Texture.WHITE, turretHead: Texture.WHITE, turretHeadMask: Texture.WHITE,
  masks: { scout: Texture.WHITE, fighter: Texture.WHITE, heavy: Texture.WHITE, bomber: Texture.WHITE, turret: Texture.WHITE },
  bossLight: Texture.WHITE,
};
const visual: ProjectileVisual = { core: Texture.WHITE, glow: Texture.WHITE, color: 0xffffff };
const visuals: Record<ProjectileKind, ProjectileVisual> = {
  playerPlasma: visual, playerKinetic: visual, playerLaser: visual, laser: visual, greenLaser: visual,
  plasma: visual, heavyPlasma: visual, flak: visual, turretBolt: visual,
};
const noCollisionPlayer = { x: -10000, y: -10000 };
const durationFrames = 60 * CORE_CONFIG.timing.framesPerSecond;

function measure(level: Level, weapon: PrimaryWeaponKind, x: number, healthRatio: number) {
  const progress: Progress = {
    credits: 0, xp: 0, campaignProgress: newCampaignProgress({
      unlockedLevel: campaign.length, completedLevels: [], rewardClaims: {},
    }), armor: 4, generator: 4,
    skins: ['cyan'], skin: 'cyan', ...defaultWeapons, primaryWeapon: weapon,
    ownedWeapons: ['plasma', 'kinetic', 'laser'],
    weaponTiers: { ...defaultWeapons.weaponTiers, [weapon]: CORE_CONFIG.upgrades.weaponLimitByDifficulty.nightmare },
  };
  const player = { x, y: HEIGHT - 170 };
  const ground = new Container();
  const ships = new Container();
  const shipLights = new Container();
  const effects = new Container();
  const bullets = new Container();
  const bulletLights = new Container();
  const spawner = new EnemySpawner({
    level, progress, difficulty: 'easy', sprites: { fleet }, groundLayer: ground, shipsLayer: ships,
    shipLightLayer: shipLights, effectLayer: effects, getPlayer: () => player, orientTurret: () => {},
  });
  const turrets = Array.from({ length: CORE_CONFIG.pools.enemies }, (_, index) =>
    spawner.spawn('turret', 150 + index * (WIDTH - 300) / (CORE_CONFIG.pools.enemies - 1), 400, 0));
  assert.ok(turrets.every(turret => turret !== undefined));
  const boss = spawner.spawn('boss', WIDTH / 2, 200, 0);
  assert.ok(boss);
  const projectiles = new ProjectileSystem(visuals, bullets, bulletLights, {
    damagePlayer: () => assert.fail('collision-free scenario'),
    hitEnemy: () => assert.fail('collision-free scenario'),
    killEnemy: () => assert.fail('collision-free scenario'),
    hitGate: () => false,
    shouldStop: () => false,
  });
  let peak = 0;
  let peakFrame = 0;
  let frame = 0;
  let droppedPlayer = 0;
  let droppedHostile = 0;
  const fire = (x: number, y: number, vx: number, vy: number, kind: ProjectileKind, damage: number): void => {
    const previous = projectiles.pool.exhausted;
    projectiles.fire(x, y, vx, vy, kind, damage);
    if (projectiles.pool.exhausted !== previous) {
      if (kind.startsWith('player')) droppedPlayer++;
      else droppedHostile++;
    }
    const active = projectiles.pool.items.reduce((count, item) => count + Number(item.active), 0);
    if (active > peak) { peak = active; peakFrame = frame; }
  };
  const enemyFire = new EnemyFire({ projectile: fire, shot: () => {} });
  const playerWeapon = primaryWeaponForProgress(progress);
  const playerSimulation = new PlayerSimulation(progress);
  const turretWeapon = enemyLoadoutFor('turret', level.fleet).primary;
  const bossWeapons = enemyLoadoutFor('boss', level.fleet);
  assert.ok(bossWeapons.secondary);
  const patterns: HostileWeaponKind[] = [bossWeapons.primary, bossWeapons.secondary];
  if (healthRatio <= 0.5) patterns.push('bossAssault');
  const nextBossShots = patterns.map(() => 0);
  const warning = console.warn;
  console.warn = (...args: unknown[]) => {
    if (args[0] !== 'Zyrion entity pool exhausted') warning(...args);
  };
  try {
    for (frame = 0; frame < durationFrames; frame++) {
      playerSimulation.advanceWeaponCooldowns(1);
      if (playerSimulation.primaryReady) {
        const elapsed = Math.min(frame + 1, CORE_CONFIG.weapons.primary.kineticOverdriveDuration);
        const overdrive = weapon === 'kinetic' ? elapsed / CORE_CONFIG.weapons.primary.kineticOverdriveDuration : 0;
        for (const side of [-1, 1] as const) {
          const angle = primaryShotAngle(weapon, side, progress.weaponTiers[weapon], overdrive);
          fire(player.x + side * 22, player.y - 10, Math.sin(angle) * playerWeapon.speed,
            -Math.cos(angle) * playerWeapon.speed, playerWeapon.projectile, playerWeapon.damage);
        }
        if (playerWeapon.barrels === 3) {
          fire(player.x, player.y - 45, 0, -playerWeapon.speed, playerWeapon.projectile, playerWeapon.damage);
        }
        playerSimulation.startPrimaryCooldown(weapon === 'kinetic'
          ? kineticOverdriveCooldown(playerWeapon.cooldown, elapsed) : playerWeapon.cooldown);
      }
      if (frame % hostileWeaponFor(turretWeapon).cooldown === 0) {
        for (const turret of turrets) {
          assert.ok(turret);
          turret.age = frame;
          enemyFire.fire(turret, turretWeapon, player);
        }
      }
      boss.age = frame;
      patterns.forEach((kind, index) => {
        if (frame < nextBossShots[index]!) return;
        enemyFire.fire(boss, kind, player);
        const cooldown = hostileWeaponFor(kind).cooldown;
        nextBossShots[index] = frame + Math.ceil(index === 0
          ? Math.max(CORE_CONFIG.boss.minimumRageCooldown, cooldown - (1 - healthRatio) * CORE_CONFIG.boss.rageCooldownReduction)
          : cooldown);
      });
      projectiles.update(1, [], noCollisionPlayer);
    }
    assert.equal(projectiles.pool.exhausted, droppedPlayer + droppedHostile);
    return { level: level.id, fleet: level.fleet, weapon, playerX: x, healthRatio, peak, peakFrame, capacity: projectiles.pool.items.length,
      droppedPlayer, droppedHostile };
  } finally {
    console.warn = warning;
    for (const layer of [ground, ships, shipLights, effects, bullets, bulletLights]) layer.destroy({ children: true });
  }
}

const weapons: PrimaryWeaponKind[] = ['plasma', 'kinetic', 'laser'];
const positions = [120, WIDTH / 2, WIDTH - 120];
const healthRatios = [1, 0.3];
const results = campaign.flatMap(level => healthRatios.flatMap(healthRatio =>
  weapons.flatMap(weapon => positions.map(x => measure(level, weapon, x, healthRatio)))));
console.log(JSON.stringify({ scenario: 'static stress, 60 FPS simulation, no collisions', durationFrames,
  scenarios: results.length, results }, null, 2));
