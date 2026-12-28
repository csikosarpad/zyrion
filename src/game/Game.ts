import { Application, Container, Graphics, type Ticker } from 'pixi.js';
import type { DefenseState, Difficulty, Level, PickupKind, Progress, RunPhase, RunResult, Wave } from '@/types/game-state';
import type { HostileWeaponKind, PlayerSpecial, SecondaryWeapon, ShotSound, WaveOrientation, Weapon } from '@/types/weapon';
import { Background } from '@/game/world/Background';
import { Input } from '@/game/Input';
import { HitGlow, Ship, projectileTextures, skinColors } from '@/game/visuals';
import { EnergyGates } from '@/game/world/EnergyGates';
import { SpectralWaves } from '@/game/combat/SpectralWaves';
import { PlayerSpecials } from '@/game/combat/PlayerSpecials';
import { GameHud } from '@/game/GameHud';
import { PickupSystem } from '@/game/PickupSystem';
import { WaveScheduler } from '@/game/world/WaveScheduler';
import { WaveSpawns } from '@/game/world/WaveSpawns';
import { EnemySimulation, type EnemyActor } from '@/game/enemies/EnemySimulation';
import { EnemyDefense } from '@/game/enemies/EnemyDefense';
import { EnemySpawner, type EnemyInstance } from '@/game/enemies/EnemySpawner';
import { EnemyCombat } from '@/game/enemies/EnemyCombat';
import { EnemyFire } from '@/game/enemies/EnemyFire';
import { AmbushWarnings } from '@/game/enemies/AmbushWarnings';
import { ProjectileSystem } from '@/game/combat/ProjectileSystem';
import { RunLifecycle } from '@/game/RunLifecycle';
import { PlayerSimulation } from '@/game/PlayerSimulation';
import { HostileBombSystem } from '@/game/combat/HostileBombSystem';
import { SpecialHitSystem } from '@/game/combat/SpecialHitSystem';
import { OutroPresentation } from '@/game/OutroPresentation';
import { ExplosionSystem } from '@/game/ExplosionSystem';
import { BlockEffects } from '@/game/BlockEffects';
import { WreckSystem } from '@/game/WreckSystem';
import { loadSpriteAssets, type SpriteAssets } from '@/game/assets/SpriteAssets';
import { retainAssetsUnlessDisposed } from '@/game/assets/AssetLifecycle';
import { ENEMY_TARGET_CAPACITY, enemyProfileFor, enemySpawnY, GATE_REWARD, kineticOverdriveCooldown, loadoutDps, loadoutHealthMultiplier, primaryDamageMultiplier, primaryShotAngle, primaryShotWidth, primaryWeaponForProgress, secondaryWeaponForProgress, HEIGHT, WIDTH } from '@/game/rules';
import { text, type Language } from '@/i18n';
import { CORE_CONFIG } from '@/game/config/config';
import { gateRewardId, waveRewardId } from '@/game/progression/RunRewards';
import { RunDefeats } from '@/game/progression/RunDefeats';
import { chooseDemoSkill, DemoPilot, type DemoWorld } from '@/game/DemoPilot';
import { nextWaveOrientation } from '@/game/waveDirections';

type Foe = EnemyInstance;
interface GameCallbacks {
  reward: (credits: number, id: string) => void;
  finish: (result: RunResult) => void;
  phase?: (phase: RunPhase) => void;
  pause?: (paused: boolean) => void;
  shot?: (sound: ShotSound) => void;
  gate?: (active: boolean) => void;
}

export class Game {
  private app = new Application();
  private host: HTMLElement;
  private level: Level;
  private readonly difficulty: Difficulty;
  private progress: Progress;
  private callbacks: GameCallbacks;
  private language: Language;
  private demo: boolean;
  private readonly demoPilot: DemoPilot | null;
  private demoWorld: DemoWorld | null = null;
  private demoNoticeTimer = 0;
  private initialized = false;
  private disposed = false;
  private input: Input | null = null;
  private background: Background | null = null;
  private gates: EnergyGates | null = null;
  private spectralWaves: SpectralWaves | null = null;
  private playerSpecials: PlayerSpecials | null = null;
  private ship: Ship | null = null;
  private playerHitGlow: HitGlow | null = null;
  private projectileSystem: ProjectileSystem | null = null;
  private enemySpawner: EnemySpawner | null = null;
  private ambushWarnings: AmbushWarnings | null = null;
  private get enemies(): readonly Foe[] | null { return this.enemySpawner?.items ?? null; }
  private explosions: ExplosionSystem | null = null;
  private blockEffects: BlockEffects | null = null;
  private wrecks: WreckSystem | null = null;
  private pickups: PickupSystem | null = null;
  private enemyCombat: EnemyCombat;
  private readonly enemyDefense: EnemyDefense;
  private enemyFire: EnemyFire;
  private enemySimulation: EnemySimulation;
  private specialHitSystem: SpecialHitSystem;
  private playerSimulation: PlayerSimulation;
  private hostileBombs: HostileBombSystem | null = null;
  private wreckLayer = new Container();
  private sprites: SpriteAssets | null = null;
  private world = new Container();
  private shipsLayer = new Container();
  private shipLightLayer = new Container();
  private groundLayer = new Container();
  private bulletLayer = new Container();
  private projectileLightLayer = new Container();
  private effectLayer = new Container();
  private danger = new Graphics().rect(0, 0, WIDTH, HEIGHT).fill(0xb51f32);
  private dangerPhase = 0;
  private spectralShake = 0;
  private hud: GameHud | null = null;
  private outroPresentation: OutroPresentation | null = null;
  private readonly lifecycle = new RunLifecycle();
  private get phase(): RunPhase { return this.lifecycle.phase; }
  private get elapsed(): number { return this.lifecycle.elapsed; }
  private get paused(): boolean { return this.lifecycle.paused; }
  private get outroElapsed(): number { return this.lifecycle.outroElapsed; }
  private get outroWon(): boolean { return this.lifecycle.outroWon; }
  private get defense(): DefenseState { return this.playerSimulation.defense; }
  private get secondaryCooldown(): number { return this.playerSimulation.secondaryCooldown; }
  private readonly waveScheduler = new WaveScheduler();
  private readonly waveSpawns = new WaveSpawns();
  private readonly rewardIds = new Map<EnemyActor, string>();
  private readonly defeats: RunDefeats;
  private readonly spawnScheduledWave = (wave: Wave): void => {
    this.waveSpawns.forEach(wave, (x, i) => {
      const id = waveRewardId(wave, i);
      if (wave.kind === 'backstabber') {
        if (!this.ambushWarnings) throw new Error('Ambush warnings are not initialized.');
        this.ambushWarnings.schedule(x, id);
      } else this.spawn(wave.kind, x, enemySpawnY(i), id);
    });
  };
  private readonly spawnAmbush = (x: number, id: string): void => this.spawn('backstabber', x, HEIGHT + 70, id);
  private pickupNotice: PickupKind | null = null;
  private pickupNoticeTimer = 0;
  private waveOrientation: WaveOrientation = 'side';
  private score = 0;
  private weapon: Weapon;
  private kineticOverdrive = 0;
  private readonly primaryDamage: number;
  private readonly primaryWidth: number;
  private secondary: SecondaryWeapon | null;
  private weaponPower: number;
  private hudCooldown = 0;
  private resizeObserver: ResizeObserver | null = null;
  private abort = new AbortController();

  constructor(host: HTMLElement, level: Level, progress: Progress, difficulty: Difficulty, callbacks: GameCallbacks, language: Language = 'hu-HU', demo = false) {
    this.host = host;
    this.level = level;
    this.difficulty = difficulty;
    this.defeats = new RunDefeats(level);
    this.progress = { ...progress, weaponTiers: { ...progress.weaponTiers } };
    this.callbacks = callbacks;
    this.language = language;
    this.demo = demo;
    this.demoPilot = demo ? new DemoPilot(chooseDemoSkill()) : null;
    this.demoNoticeTimer = demo ? 3 * CORE_CONFIG.timing.framesPerSecond : 0;
    if (demo) this.waveOrientation = 'forward';
    this.playerSimulation = new PlayerSimulation(progress);
    this.weapon = primaryWeaponForProgress(progress);
    this.primaryDamage = this.weapon.damage * primaryDamageMultiplier(progress.primaryWeapon, level.id);
    this.primaryWidth = primaryShotWidth(progress.primaryWeapon, progress.weaponTiers[progress.primaryWeapon]);
    this.secondary = secondaryWeaponForProgress(progress);
    const power = loadoutDps(this.progress);
    this.weaponPower = power.primary * primaryDamageMultiplier(progress.primaryWeapon, level.id) + power.secondary;
    this.enemyFire = new EnemyFire({
      projectile: (x, y, vx, vy, kind, damage, range) => this.projectileSystem?.fire(x, y, vx, vy, kind, damage, 1, null, range),
      shot: sound => this.callbacks.shot?.(sound),
    });
    this.enemyCombat = new EnemyCombat({
      turretDestroyed: enemy => {
        if (this.sprites) {
          this.wrecks?.spawn(enemy.sprite.x, enemy.sprite.y, this.sprites.wrecks.cannon, 76, 85, enemy.head.rotation);
        }
      },
      explode: enemy => this.explosions?.spawn(enemy.sprite.x, enemy.sprite.y, 1,
        enemy.kind === 'turret' ? 'terrain' : 'ship', enemy.kind === 'turret'),
      reward: (credits, enemy) => {
        const id = this.rewardIds.get(enemy);
        if (id === undefined) throw new Error('Missing enemy reward identity');
        this.awardCredits(credits, id);
      },
      bossDestroyed: enemy => this.beginOutro(enemy.sprite.x, enemy.sprite.y, true),
    });
    this.enemyDefense = new EnemyDefense(level.id, Math.random, enemy => {
      if (!this.blockEffects) throw new Error('Block effects are not initialized.');
      this.blockEffects.spawn(enemy.sprite.x, enemy.sprite.y, enemyProfileFor(enemy.kind).speed);
    });
    this.enemySimulation = new EnemySimulation(level.fleet, {
      moveEvasive: (enemy, x, dt, rawX) => {
        if (!this.projectileSystem) throw new Error('Projectile system is not initialized.');
        return this.enemyDefense.move(enemy, x, dt, this.projectileSystem.pool.items, rawX);
      },
      fireWeapon: (enemy, weapon) => this.fireEnemyWeapon(enemy, weapon),
      launchBomberBomb: enemy => this.hostileBombs?.launch(
        enemy.sprite.x, enemy.sprite.y, enemy.damageMultiplier, this.ship),
      launchSpectralWave: enemy => this.spectralWaves?.launch(
        enemy.sprite.x, enemy.sprite.y, enemy.damageMultiplier, enemy),
      damagePlayer: (damage, continuous) => this.damagePlayer(damage, continuous),
      removeEnemy: (enemy, killed) => this.removeEnemy(enemy, killed),
      shouldStop: () => this.isOutro() || this.isEnded(),
    });
    this.specialHitSystem = new SpecialHitSystem(this.secondary, {
      hitEnemy: (enemy, damage) => this.enemyCombat.hit(enemy, damage),
      killEnemy: enemy => this.removeEnemy(enemy, true),
      hitGate: (effect, damage) => this.gates?.hitSpecial(effect, damage),
      clearHostileProjectiles: effect => {
        this.projectileSystem?.sweepHostileProjectiles(effect);
        this.hostileBombs?.sweepEnergyWave(effect);
      },
      shot: sound => this.callbacks.shot?.(sound),
      shouldStop: () => this.isEnded() || this.isOutro(),
    });
  }

  async init(): Promise<void> {
    await this.app.init({
      width: WIDTH, height: HEIGHT, background: this.level.backgroundColor,
      antialias: true, resolution: Math.min(window.devicePixelRatio, 2), autoDensity: true,
    });
    this.initialized = true;
    if (this.disposed) { this.app.destroy(true, { children: true }); return; }
    const sprites = await retainAssetsUnlessDisposed(loadSpriteAssets(this.level), () => this.disposed);
    if (!sprites) return;
    this.sprites = sprites;
    this.host.appendChild(this.app.canvas);
    this.app.canvas.tabIndex = 0;
    if (!this.demo) this.app.canvas.focus({ preventScroll: true });
    this.app.canvas.setAttribute('aria-label', text(this.language, 'canvasLabel'));
    this.input = new Input(this.app.canvas, !this.demo);
    this.background = new Background(this.app.renderer, this.level, sprites);
    this.background.ground.addChild(this.groundLayer);
    this.groundLayer.addChild(this.wreckLayer);
    const wreckCapacity = this.level.gates.length * 2
      + this.level.waves.reduce((total, wave) => total + (wave.kind === 'turret' ? wave.count : 0), 0);
    this.wrecks = new WreckSystem(wreckCapacity, sprites.wrecks.cannon, this.level.accent, this.wreckLayer);
    this.gates = new EnergyGates(sprites, this.level.gates, loadoutHealthMultiplier(this.progress), this.level.accent, (x, y, disabled, side, index) => {
      this.wrecks?.spawn(x, y, side === 'left' ? sprites.wrecks.gateLeft : sprites.wrecks.gateRight, 64, 105);
      this.explosions?.spawn(x, y, 1, 'electric', true);
      if (disabled) {
        const id = gateRewardId(this.level.gates[index]);
        this.recordDefeat(id);
        this.awardCredits(GATE_REWARD, id);
      }
    }, this.callbacks.gate);
    this.spectralWaves = new SpectralWaves(this.app.renderer, this.level.fleet, this.level.accent, first => {
      this.spectralShake = 12;
      if (first) this.callbacks.shot?.('sentinelWave');
    });
    this.playerSpecials = new PlayerSpecials(this.app.renderer,
      ENEMY_TARGET_CAPACITY + this.level.gates.length * 2, this.progress.weaponTiers.energyWave);
    this.hud = new GameHud(this.host, skinColors[this.progress.skin], {
      bomb: () => {
        if (this.input) this.input.bombPressed = true;
        this.app.canvas.focus({ preventScroll: true });
      },
      pause: () => {
        if (this.input) this.input.pausePressed = true;
        this.app.canvas.focus({ preventScroll: true });
      },
      waveDirection: () => {
        this.waveOrientation = nextWaveOrientation(this.waveOrientation, true);
        this.updateHud();
        this.app.canvas.focus({ preventScroll: true });
      },
    });
    this.projectileSystem = new ProjectileSystem(projectileTextures(this.app.renderer),
      this.bulletLayer, this.projectileLightLayer, {
        damagePlayer: damage => this.damagePlayer(damage),
        hitEnemy: (enemy, damage, shieldMultiplier = 1) =>
          this.enemyDefense.block(enemy) ? false : this.enemyCombat.hit(enemy, damage, shieldMultiplier),
        projectileHit: (enemy, damage, shieldMultiplier) => this.enemyDefense.block(enemy)
          ? { destroyed: false, remainingDamage: 0, applied: false }
          : this.enemyCombat.hitProjectile(enemy, damage, shieldMultiplier),
        killEnemy: enemy => this.removeEnemy(enemy, true),
        hitGate: (x1, y1, x2, y2, damage, maximumTime, minimumTime, impact) =>
          this.gates?.hitProjectile(x1, y1, x2, y2, damage, maximumTime, minimumTime, impact) ?? false,
        shouldStop: () => this.isEnded() || this.isOutro(),
      });
    const playerWing = sprites.wingCannons[this.progress.primaryWeapon];
    this.ship = new Ship(
      sprites.player, sprites.paint, playerWing.left, playerWing.right,
      sprites.noseCannons[this.progress.primaryWeapon], this.progress.skin,
      this.progress.primaryWeapon, this.progress.weaponTiers[this.progress.primaryWeapon],
    );
    this.ship.noseCannon.visible = this.weapon.barrels === 3;
    this.ship.position.set(WIDTH / 2, HEIGHT - 170);
    this.shipsLayer.addChild(this.ship);
    this.playerHitGlow = new HitGlow(sprites.player, skinColors[this.progress.skin]);
    this.playerHitGlow.width = 88;
    this.playerHitGlow.height = 88;
    this.effectLayer.addChild(this.playerHitGlow);
    if (sprites.bomberBomb) {
      this.hostileBombs = new HostileBombSystem(sprites.bomberBomb, {
        damagePlayer: damage => this.damagePlayer(damage),
        explode: (x, y) => this.explosions?.spawn(x, y, 0.65, 'terrain', true),
        shot: () => this.callbacks.shot?.('bossCannon'),
        shouldStop: () => this.isEnded() || this.isOutro(),
      });
      this.effectLayer.addChild(this.hostileBombs);
    }
    const pickupSystem = new PickupSystem(this.level.id, sprites.pickups, {
      collected: kind => {
        this.hudCooldown = 0;
        this.pickupNotice = kind;
        this.pickupNoticeTimer = CORE_CONFIG.pickups.noticeDuration;
        this.hud?.showPickupNotice(kind, this.language);
        this.updateHud();
      },
    });
    this.pickups = pickupSystem;
    this.enemySpawner = new EnemySpawner({
      level: this.level,
      progress: this.progress,
      difficulty: this.difficulty,
      sprites,
      groundLayer: this.groundLayer,
      shipsLayer: this.shipsLayer,
      shipLightLayer: this.shipLightLayer,
      effectLayer: this.effectLayer,
      getPlayer: () => this.ship,
      orientTurret: (enemy, dt, player) => this.enemySimulation.updateTurret(enemy, dt, player),
    });
    if (this.level.waves.some(wave => wave.kind === 'backstabber')) {
      this.ambushWarnings = new AmbushWarnings();
      this.effectLayer.addChild(this.ambushWarnings);
    }
    this.explosions = new ExplosionSystem(sprites.explosions, this.effectLayer);
    this.danger.alpha = 0;
    this.danger.visible = false;
    this.world.addChild(this.background, this.danger, this.gates, this.shipsLayer, this.shipLightLayer, pickupSystem,
      this.spectralWaves, this.projectileLightLayer, this.bulletLayer, this.effectLayer);
    this.effectLayer.addChild(this.playerSpecials);
    this.blockEffects = new BlockEffects(this.effectLayer);
    this.app.stage.addChild(this.world);
    const gates = this.gates;
    const spectralWaves = this.spectralWaves;
    const playerSpecials = this.playerSpecials;
    const pickups = this.pickups;
    const input = this.input;
    const ship = this.ship;
    const playerHitGlow = this.playerHitGlow;
    const projectiles = this.projectileSystem;
    const enemies = this.enemies;
    const hud = this.hud;
    if (!gates || !spectralWaves || !playerSpecials || !pickups || !input || !ship
      || !playerHitGlow || !projectiles || !enemies || !hud) {
      throw new Error('Game systems must be initialized before the outro presentation.');
    }
    if (this.demoPilot) {
      this.demoWorld = {
        enemies, projectiles: projectiles.pool.items, gates: gates.items,
        bombs: this.hostileBombs?.items ?? [], pickups: pickups.items, defense: this.defense,
      };
      hud.showDemoPilot(this.demoPilot.skill, this.language);
    }
    this.outroPresentation = new OutroPresentation({
      world: this.world, effectLayer: this.effectLayer, stage: this.app.stage, ship,
      playerHitGlow, input, hud, gates, spectralWaves, playerSpecials, pickups,
      enemies, projectiles, hostileBombs: this.hostileBombs,
      callbacks: {
        hideDanger: () => {
          this.danger.visible = false;
          this.danger.alpha = 0;
          this.dangerPhase = 0;
        },
        clearPickupNotice: () => {
          this.pickupNotice = null;
          this.pickupNoticeTimer = 0;
        },
        explode: (x, y, size) => this.explosions?.spawn(x, y, size),
        updateExplosions: dt => this.explosions?.update(dt),
        complete: won => this.end(won),
      },
    });
    this.updateHud();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);
    this.resize();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.lifecycle.setPaused(true); this.input?.reset(); this.showPause(); }
    }, { signal: this.abort.signal });
    window.addEventListener('blur', () => {
      this.lifecycle.setPaused(true);
      this.showPause();
    }, { signal: this.abort.signal });
    this.app.ticker.add(this.tick);
    this.callbacks.phase?.('waves');
    if (this.paused) this.showPause();
  }

  private resize(): void {
    const scale = Math.min(this.host.clientWidth / WIDTH, this.host.clientHeight / HEIGHT);
    this.app.canvas.style.width = `${WIDTH * scale}px`;
    this.app.canvas.style.height = `${HEIGHT * scale}px`;
    this.hud?.resize(scale);
  }

  private showPause(): void {
    this.hud?.showMessage(this.paused ? text(this.language, this.demo ? 'demoPaused' : 'paused') : this.phase === 'outro' ? text(this.language, this.outroWon ? 'bossDestroyed' : 'shipDestroyed') : '');
    this.callbacks.pause?.(this.paused);
    this.updateHud();
  }

  setLanguage(language: Language): void {
    this.language = language;
    if (this.initialized && !this.disposed) this.app.canvas.setAttribute('aria-label', text(language, 'canvasLabel'));
    this.hud?.showMessage(this.paused ? text(language, this.demo ? 'demoPaused' : 'paused') : this.phase === 'outro' ? text(language, this.outroWon ? 'bossDestroyed' : 'shipDestroyed') : '');
    if (this.pickupNotice) this.hud?.showPickupNotice(this.pickupNotice, language);
    if (this.demoPilot && this.demoNoticeTimer > 0) this.hud?.showDemoPilot(this.demoPilot.skill, language);
    this.hudCooldown = 0;
    this.updateHud();
  }

  setPaused(paused: boolean): void {
    this.lifecycle.setPaused(paused);
    this.input?.reset();
    this.showPause();
  }

  private tick = (ticker: Ticker): void => {
    if (!this.input || !this.ship || !this.background || !this.projectileSystem || !this.enemies || !this.explosions) return;
    if (this.input.pausePressed) {
      this.input.pausePressed = false;
      this.lifecycle.togglePause();
      this.input.reset();
      this.showPause();
    }
    const bombPressed = this.input.bombPressed || (this.demo && this.playerSimulation.secondaryReady);
    this.input.bombPressed = false;
    if (this.paused || this.isEnded()) return;
    const dt = Math.min(ticker.deltaTime, CORE_CONFIG.timing.maximumDeltaTime);
    if (this.demoNoticeTimer > 0) {
      this.demoNoticeTimer = Math.max(0, this.demoNoticeTimer - dt);
      if (this.demoNoticeTimer === 0) this.hud?.clearDemoPilot();
    }
    this.updatePickupNotice(dt);
    this.lifecycle.advance(dt / CORE_CONFIG.timing.framesPerSecond);
    this.background.update(dt);
    this.wrecks?.update(dt);
    if (this.phase === 'outro') {
      this.updateOutro(dt);
      return;
    }
    const previousX = this.ship.x;
    const previousY = this.ship.y;
    const keys = this.input.keys;
    if (this.demoPilot && !this.demoWorld) throw new Error('Demo pilot world is not initialized.');
    const pointer = this.demoPilot && this.demoWorld
      ? this.demoPilot.update(dt, this.ship, this.demoWorld) : this.input.pointer;
    this.playerSimulation.move(this.ship, dt, {
      pointer,
      horizontal: Number(keys.has('KeyD') || keys.has('ArrowRight'))
        - Number(keys.has('KeyA') || keys.has('ArrowLeft')),
      vertical: Number(keys.has('KeyS') || keys.has('ArrowDown'))
        - Number(keys.has('KeyW') || keys.has('ArrowUp')),
    });
    this.pickups?.update(dt, this.elapsed, this.phase, this.defense,
      previousX, previousY, this.ship.x, this.ship.y,
      this.pickups.canSpawnEmergency(this.elapsed, this.phase)
        && this.projectileSystem.hasImminentThreat(this.ship.x, this.ship.y));
    this.playerHitGlow?.position.copyFrom(this.ship.position);
    this.playerHitGlow?.update(dt);
    this.playerSimulation.advanceDefenses(dt, this.progress.generator);
    this.ship.alpha = this.playerSimulation.invulnerability > 0
      ? (Math.floor(this.playerSimulation.invulnerability / 5) % 2 ? 0.4 : 1) : 1;
    this.gates?.update(dt, this.elapsed);
    this.ship.flame.scale.y = 0.8 + Math.sin(this.elapsed * 25) * 0.2;
    this.playerSimulation.advanceWeaponCooldowns(dt);
    const firing = this.demo || this.input.keys.has('ControlLeft') || this.input.keys.has('ControlRight') || this.input.pointer !== null;
    const kinetic = this.progress.primaryWeapon === 'kinetic';
    this.kineticOverdrive = kinetic && firing
      ? Math.min(CORE_CONFIG.weapons.primary.kineticOverdriveDuration, this.kineticOverdrive + dt) : 0;
    const overdrive = this.kineticOverdrive / CORE_CONFIG.weapons.primary.kineticOverdriveDuration;
    for (const command of this.input.waveCommands) {
      this.waveOrientation = command === 'side' ? 'side' : nextWaveOrientation(this.waveOrientation, false);
    }
    this.input.waveCommands.length = 0;
    if (firing && this.playerSimulation.primaryReady) {
      for (const [point, side] of [[this.ship.leftWing, -1], [this.ship.rightWing, 1]] as const) {
        const angle = primaryShotAngle(this.progress.primaryWeapon, side,
          this.progress.weaponTiers[this.progress.primaryWeapon], overdrive);
        this.projectileSystem.fire(this.ship.x + point.x, this.ship.y + point.y,
          Math.sin(angle) * this.weapon.speed, -Math.cos(angle) * this.weapon.speed,
          this.weapon.projectile, this.primaryDamage, this.primaryWidth, this.weapon);
      }
      if (this.weapon.barrels === 3) this.projectileSystem.fire(this.ship.x, this.ship.y - 45, 0, -this.weapon.speed,
        this.weapon.projectile, this.primaryDamage, this.primaryWidth, this.weapon);
      const cooldown = kinetic
        ? kineticOverdriveCooldown(this.weapon.cooldown, this.kineticOverdrive) : this.weapon.cooldown;
      this.playerSimulation.startPrimaryCooldown(cooldown);
      this.callbacks.shot?.(this.weapon.sound);
    }
    const secondary = this.progress.secondaryWeapon;
    if (secondary && this.secondary && this.playerSimulation.secondaryReady && (secondary === 'energyWave' ? firing : bombPressed)) {
      const config = this.secondary;
      this.playerSpecials?.launch(secondary, this.ship.x,
        this.ship.y - (secondary === 'bomb' ? CORE_CONFIG.weapons.playerSpecial.bombLaunchOffset : 0),
        this.waveOrientation);
      this.playerSimulation.startSecondaryCooldown(config.cooldown);
      if (secondary === 'energyWave') this.callbacks.shot?.(config.sound);
    }
    this.ambushWarnings?.update(dt, this.spawnAmbush);
    this.waveScheduler.advance(this.level.waves, this.elapsed, this.spawnScheduledWave);
    if (this.elapsed >= this.level.duration && this.lifecycle.beginBoss()) {
      this.spawn('boss', WIDTH / 2, -100, 'boss');
      this.callbacks.phase?.('boss');
    }
    this.enemySimulation.update(this.enemies, dt, this.elapsed, this.ship, previousX, previousY);
    if (this.hostileBombs && secondary === 'energyWave') {
      this.hostileBombs.update(dt, this.ship, this.updatePlayerSpecials);
    } else {
      this.hostileBombs?.update(dt, this.ship);
      if (this.isEnded() || this.isOutro()) return;
      this.updatePlayerSpecials(dt);
    }
    if (this.isEnded() || this.isOutro()) return;
    const waveDamage = this.spectralWaves?.update(dt, previousX, previousY, this.ship.x, this.ship.y) ?? 0;
    if (waveDamage > 0) this.damagePlayer(waveDamage, true);
    if (this.isEnded() || this.isOutro()) return;
    if (this.spectralShake > 0) {
      this.spectralShake = Math.max(0, this.spectralShake - dt);
      const strength = 1.5 * this.spectralShake / 12;
      this.world.position.set(Math.sin(this.spectralShake * 1.7) * strength,
        Math.cos(this.spectralShake * 1.3) * strength);
    }
    this.blockEffects?.update(dt);
    this.projectileSystem.update(dt, this.enemies, this.ship);
    if (this.isEnded() || this.isOutro()) return;
    const gateDamage = this.gates?.contactDamage(previousX, previousY, this.ship.x, this.ship.y) ?? 0;
    if (gateDamage > 0) this.damagePlayer(gateDamage, true);
    if (this.isEnded() || this.isOutro()) return;
    this.updateDanger(dt);
    this.explosions.update(dt);
    this.hudCooldown -= dt;
    if (this.hudCooldown <= 0) {
      this.updateHud();
      this.hudCooldown = CORE_CONFIG.visuals.hudRefresh;
    }
  };

  private updatePickupNotice(dt: number): void {
    if (!this.pickupNotice) return;
    this.pickupNoticeTimer = Math.max(0, this.pickupNoticeTimer - dt);
    if (this.pickupNoticeTimer > 0) return;
    this.pickupNotice = null;
    this.hud?.clearPickupNotice();
  }

  private updateDanger(dt: number): void {
    const healthRatio = this.defense.health / this.defense.maxHealth;
    this.danger.visible = healthRatio < CORE_CONFIG.visuals.dangerLowThreshold;
    if (!this.danger.visible) {
      this.danger.alpha = 0;
      this.dangerPhase = 0;
      return;
    }
    const frequency = healthRatio < CORE_CONFIG.visuals.dangerCriticalThreshold
      ? CORE_CONFIG.visuals.dangerCriticalFrequency : CORE_CONFIG.visuals.dangerLowFrequency;
    this.dangerPhase = (this.dangerPhase
      + dt / CORE_CONFIG.timing.framesPerSecond * frequency * Math.PI * 2) % (Math.PI * 2);
    this.danger.alpha = CORE_CONFIG.visuals.dangerMaximumAlpha / 2 * (1 - Math.cos(this.dangerPhase));
  }

  private beginOutro(x: number, y: number, won: boolean): void {
    if (!this.lifecycle.beginOutro(won)) return;
    this.ambushWarnings?.clear();
    this.blockEffects?.clear();
    const presentation = this.outroPresentation;
    if (!presentation) throw new Error('Outro presentation is not initialized.');
    presentation.begin(x, y, won);
    this.updateHud();
    this.showPause();
    this.callbacks.phase?.('outro');
  }

  private updateOutro(dt: number): void {
    const presentation = this.outroPresentation;
    if (!presentation) throw new Error('Outro presentation is not initialized.');
    const burstDue = this.lifecycle.advanceOutro(dt);
    presentation.update(dt, this.outroElapsed, this.outroWon, burstDue);
  }

  private updateHud(): void {
    const boss = this.enemies?.find(enemy => enemy.active && enemy.kind === 'boss');
    this.hud?.update({
      score: this.score, defeats: this.defeats.stats(), levelName: this.level.name,
      weaponTier: this.progress.weaponTiers[this.progress.primaryWeapon],
      weaponPower: this.weaponPower,
      primaryWeapon: this.progress.primaryWeapon, secondaryWeapon: this.progress.secondaryWeapon,
      secondaryCooldown: this.secondaryCooldown, paused: this.paused, waveOrientation: this.waveOrientation,
      countdown: this.level.duration - this.elapsed, phase: this.phase, won: this.outroWon,
      player: this.defense, boss: boss ?? null,
    }, this.language);
  }

  private spawn(kind: Foe['kind'], x: number, y: number, id: string): void {
    const enemy = this.enemySpawner?.spawn(kind, x, y, this.elapsed);
    if (enemy) this.rewardIds.set(enemy, id);
  }

  private fireEnemyWeapon(enemy: EnemyActor, kind: HostileWeaponKind): void {
    if (!this.ship || !this.sprites) return;
    this.enemyFire.fire(enemy, kind, this.ship);
  }

  private resolveSpecialHits = (effect: PlayerSpecial): void =>
    this.specialHitSystem.resolve(effect, this.enemies);

  private updatePlayerSpecials = (dt: number): void => {
    if (!this.isEnded() && !this.isOutro()) this.playerSpecials?.update(dt, this.resolveSpecialHits);
  };

  private awardCredits(credits: number, id: string): void {
    this.score += credits * 10;
    this.callbacks.reward(credits, id);
  }

  private recordDefeat(id: string): void {
    this.defeats.record(id);
    this.hudCooldown = 0;
  }

  private damagePlayer(damage: number, continuous = false): void {
    if (this.isEnded() || this.isOutro()) return;
    const result = this.playerSimulation.damage(damage, continuous);
    if (!result) return;
    const color = result.shieldHit ? 0x70edff : skinColors[this.progress.skin];
    this.playerHitGlow?.flash(this.sprites?.player, color);
    if (!continuous) this.updateHud();
    if (result.lethal && this.ship) this.beginOutro(this.ship.x, this.ship.y, false);
  }

  private removeEnemy(enemy: EnemyActor, killed: boolean): void {
    if (killed) {
      const id = this.rewardIds.get(enemy);
      if (id === undefined) throw new Error('Missing enemy defeat identity');
      this.recordDefeat(id);
    }
    this.enemyCombat.remove(enemy, killed);
    this.rewardIds.delete(enemy);
  }

  private end(won: boolean): void {
    if (!this.lifecycle.finish(won)) return;
    this.callbacks.phase?.(this.phase);
    this.input?.reset();
    this.callbacks.finish({ won, level: this.level.id, score: this.score, defeats: this.defeats.stats() });
  }

  private isEnded(): boolean {
    return this.lifecycle.isEnded;
  }

  private isOutro(): boolean {
    return this.lifecycle.isOutro;
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.abort.abort();
    this.resizeObserver?.disconnect();
    this.input?.destroy();
    this.gates?.clear();
    this.spectralWaves?.clear();
    this.playerSpecials?.clear();
    this.hostileBombs?.clear();
    this.hud?.destroy();
    if (!this.initialized) return;
    this.app.ticker.remove(this.tick);
    this.background?.dispose();
    this.app.destroy(true, { children: true });
    this.spectralWaves?.dispose();
    this.playerSpecials?.dispose();
    this.projectileSystem?.dispose();
    this.sprites?.destroy();
    this.sprites = null;
  }
}
