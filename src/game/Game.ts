import { Application, Container, Graphics, Sprite, type Ticker } from 'pixi.js';
import type { DefenseState, ExplosionKind, ExplosionState, Level, PickupKind, Progress, RunPhase, RunResult, Wave } from '@/types/game-state';
import type { HostileWeaponKind, PlayerSpecial, SecondaryWeapon, ShotSound, WaveOrientation, Weapon } from '@/types/weapon';
import { Background } from '@/game/Background';
import { Input } from '@/game/Input';
import { Pool } from '@/game/Pool';
import { HitGlow, Ship, projectileTextures, skinColors } from '@/game/visuals';
import { EnergyGates } from '@/game/EnergyGates';
import { SpectralWaves } from '@/game/SpectralWaves';
import { PlayerSpecials } from '@/game/PlayerSpecials';
import { GameHud } from '@/game/GameHud';
import { PickupSystem } from '@/game/PickupSystem';
import { WaveScheduler } from '@/game/WaveScheduler';
import { EnemySimulation, type EnemyActor } from '@/game/EnemySimulation';
import { EnemySpawner, type EnemyInstance } from '@/game/EnemySpawner';
import { EnemyCombat } from '@/game/EnemyCombat';
import { ProjectileSystem } from '@/game/ProjectileSystem';
import { RunLifecycle } from '@/game/RunLifecycle';
import { PlayerSimulation } from '@/game/PlayerSimulation';
import { HostileBombSystem } from '@/game/HostileBombSystem';
import { loadSpriteAssets, type PaintedSprite, type SpriteAssets } from '@/game/SpriteAssets';
import { retainAssetsUnlessDisposed } from '@/game/AssetLifecycle';
import { EXPLOSION_FRAME_TIME, GATE_REWARD, loadoutDps, loadoutHealthMultiplier, playerSpecialHits, primaryWeaponForProgress, secondaryWeaponForProgress, clamp, HEIGHT, hostileShotAngle, hostileWeaponFor, MAX_ENEMY_POOL_SIZE, TERRAIN_SCROLL_SPEED, WIDTH } from '@/game/rules';
import { text, type Language } from '@/i18n';
import { CORE_CONFIG } from '@/game/config/config';

type Foe = EnemyInstance;
interface Explosion extends ExplosionState { sprite: Sprite }
interface Wreck { active: boolean; sprite: Sprite; paint: Sprite }
interface GameCallbacks {
  reward: (credits: number) => void;
  gainExperience: (amount: number) => void;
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
  private progress: Progress;
  private callbacks: GameCallbacks;
  private language: Language;
  private demo: boolean;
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
  private get enemies(): Pool<Foe> | null { return this.enemySpawner?.pool ?? null; }
  private explosions: Pool<Explosion> | null = null;
  private wrecks: Pool<Wreck> | null = null;
  private pickups: PickupSystem | null = null;
  private enemyCombat: EnemyCombat;
  private enemySimulation: EnemySimulation;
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
  private fade = new Graphics().rect(0, 0, WIDTH, HEIGHT).fill(0x080e1a);
  private shockwave = new Graphics().circle(0, 0, 65).stroke({ color: 0xffc079, width: 3 });
  private explosionPosition = { x: 0, y: 0 };
  private hud: GameHud | null = null;
  private readonly lifecycle = new RunLifecycle();
  private get phase(): RunPhase { return this.lifecycle.phase; }
  private get elapsed(): number { return this.lifecycle.elapsed; }
  private get paused(): boolean { return this.lifecycle.paused; }
  private get outroElapsed(): number { return this.lifecycle.outroElapsed; }
  private get outroWon(): boolean { return this.lifecycle.outroWon; }
  private get defense(): DefenseState { return this.playerSimulation.defense; }
  private get secondaryCooldown(): number { return this.playerSimulation.secondaryCooldown; }
  private readonly waveScheduler = new WaveScheduler();
  private readonly spawnScheduledWave = (wave: Wave): void => {
    const margin = wave.kind === 'turret' ? CORE_CONFIG.enemies.spawn.turretMargin
      : CORE_CONFIG.enemies.spawn.normalMargin;
    for (let i = 0; i < wave.count; i++) this.spawn(wave.kind,
      margin + i * (WIDTH - margin * 2) / Math.max(1, wave.count - 1),
      CORE_CONFIG.enemies.spawn.y - (i % 2) * CORE_CONFIG.enemies.spawn.rowOffset);
  };
  private pickupNotice: PickupKind | null = null;
  private pickupNoticeTimer = 0;
  private waveOrientation: WaveOrientation = 'side';
  private score = 0;
  private experienceEarned = 0;
  private weapon: Weapon;
  private secondary: SecondaryWeapon | null;
  private weaponPower: number;
  private hudCooldown = 0;
  private resizeObserver: ResizeObserver | null = null;
  private abort = new AbortController();

  constructor(host: HTMLElement, level: Level, progress: Progress, callbacks: GameCallbacks, language: Language = 'hu-HU', demo = false) {
    this.host = host;
    this.level = level;
    this.progress = { ...progress, weaponTiers: { ...progress.weaponTiers } };
    this.callbacks = callbacks;
    this.language = language;
    this.demo = demo;
    this.playerSimulation = new PlayerSimulation(progress);
    this.weapon = primaryWeaponForProgress(progress);
    this.secondary = secondaryWeaponForProgress(progress);
    this.weaponPower = loadoutDps(this.progress).total;
    this.enemyCombat = new EnemyCombat({
      turretDestroyed: enemy => {
        if (this.sprites) {
          this.leaveWreck(enemy.sprite.x, enemy.sprite.y, this.sprites.wrecks.cannon, 76, 85, enemy.head.rotation);
        }
      },
      explode: enemy => this.explode(enemy.sprite.x, enemy.sprite.y, 1,
        enemy.kind === 'turret' ? 'terrain' : 'ship', enemy.kind === 'turret'),
      reward: credits => this.awardCredits(credits),
      bossDestroyed: enemy => this.beginOutro(enemy.sprite.x, enemy.sprite.y, true),
    });
    this.enemySimulation = new EnemySimulation(level.fleet, {
      fireWeapon: (enemy, weapon) => this.fireEnemyWeapon(enemy, weapon),
      launchBomberBomb: enemy => this.hostileBombs?.launch(
        enemy.sprite.x, enemy.sprite.y, enemy.damageMultiplier, this.ship),
      launchSpectralWave: (x, y, damageMultiplier) => this.spectralWaves?.launch(x, y, damageMultiplier),
      damagePlayer: (damage, continuous) => this.damagePlayer(damage, continuous),
      removeEnemy: (enemy, killed) => this.removeEnemy(enemy, killed),
      shouldStop: () => this.isOutro() || this.isEnded(),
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
    this.wrecks = new Pool(wreckCapacity, () => {
      const sprite = new Sprite(sprites.wrecks.cannon.body);
      const paint = new Sprite(sprites.wrecks.cannon.mask);
      for (const visual of [sprite, paint]) {
        visual.anchor.set(0.5);
        visual.visible = false;
      }
      paint.tint = this.level.accent;
      this.wreckLayer.addChild(sprite, paint);
      return { active: false, sprite, paint };
    });
    this.gates = new EnergyGates(sprites, this.level.gates, loadoutHealthMultiplier(this.progress), this.level.accent, (x, y, disabled, side) => {
      this.leaveWreck(x, y, side === 'left' ? sprites.wrecks.gateLeft : sprites.wrecks.gateRight, 64, 105);
      this.explode(x, y, 1, 'electric', true);
      if (disabled) this.awardCredits(GATE_REWARD);
    }, this.callbacks.gate);
    this.spectralWaves = new SpectralWaves(this.app.renderer, this.level.fleet);
    this.playerSpecials = new PlayerSpecials(this.app.renderer,
      MAX_ENEMY_POOL_SIZE + this.level.gates.length * 2, this.progress.weaponTiers.energyWave);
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
        this.waveOrientation = this.waveOrientation === 'side' ? 'forward' : 'side';
        this.updateHud();
        this.app.canvas.focus({ preventScroll: true });
      },
    });
    this.projectileSystem = new ProjectileSystem(projectileTextures(this.app.renderer),
      this.bulletLayer, this.projectileLightLayer, {
        damagePlayer: damage => this.damagePlayer(damage),
        hitEnemy: (enemy, damage) => this.enemyCombat.hit(enemy, damage),
        killEnemy: enemy => this.removeEnemy(enemy, true),
        hitGate: (x1, y1, x2, y2, damage, maximumTime) =>
          this.gates?.hitProjectile(x1, y1, x2, y2, damage, maximumTime) ?? false,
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
        explode: (x, y) => this.explode(x, y, 0.65, 'terrain', true),
        shot: () => this.callbacks.shot?.('bossCannon'),
        shouldStop: () => this.isEnded() || this.isOutro(),
      });
      this.effectLayer.addChild(this.hostileBombs);
    }
    const pickupSystem = new PickupSystem(sprites.pickups, {
      experience: amount => {
        this.experienceEarned += amount;
        this.callbacks.gainExperience(amount);
      },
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
      sprites,
      groundLayer: this.groundLayer,
      shipsLayer: this.shipsLayer,
      shipLightLayer: this.shipLightLayer,
      effectLayer: this.effectLayer,
      getPlayer: () => this.ship,
      orientTurret: (enemy, dt, player) => this.enemySimulation.updateTurret(enemy, dt, player),
    });
    const firstExplosionFrame = sprites.explosions.ship?.[0];
    if (!firstExplosionFrame) throw new Error('Missing ship explosion sprite.');
    this.explosions = new Pool(CORE_CONFIG.pools.explosions, () => {
      const sprite = new Sprite(firstExplosionFrame);
      sprite.anchor.set(0.5);
      sprite.visible = false;
      this.effectLayer.addChild(sprite);
      return { active: false, age: 0, size: 1, kind: 'ship', ground: false, sprite };
    });
    this.danger.alpha = 0;
    this.danger.visible = false;
    this.world.addChild(this.background, this.danger, this.gates, this.shipsLayer, this.shipLightLayer, pickupSystem,
      this.spectralWaves, this.projectileLightLayer, this.bulletLayer, this.effectLayer);
    this.shockwave.visible = false;
    this.effectLayer.addChild(this.playerSpecials);
    this.effectLayer.addChild(this.shockwave);
    this.fade.alpha = 0;
    this.app.stage.addChild(this.world, this.fade);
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
    this.updatePickupNotice(dt);
    this.lifecycle.advance(dt / CORE_CONFIG.timing.framesPerSecond);
    this.background.update(dt);
    this.updateWrecks(dt);
    if (this.phase === 'outro') {
      this.updateOutro(dt);
      return;
    }
    const previousX = this.ship.x;
    const previousY = this.ship.y;
    const keys = this.input.keys;
    this.playerSimulation.move(this.ship, dt, this.elapsed, {
      demo: this.demo,
      pointer: this.input.pointer,
      horizontal: Number(keys.has('KeyD') || keys.has('ArrowRight'))
        - Number(keys.has('KeyA') || keys.has('ArrowLeft')),
      vertical: Number(keys.has('KeyS') || keys.has('ArrowDown'))
        - Number(keys.has('KeyW') || keys.has('ArrowUp')),
    });
    this.pickups?.update(dt, this.elapsed, this.phase, this.defense,
      previousX, previousY, this.ship.x, this.ship.y);
    this.playerHitGlow?.position.copyFrom(this.ship.position);
    this.playerHitGlow?.update(dt);
    this.playerSimulation.advanceDefenses(dt, this.progress.generator);
    this.ship.alpha = this.playerSimulation.invulnerability > 0
      ? (Math.floor(this.playerSimulation.invulnerability / 5) % 2 ? 0.4 : 1) : 1;
    this.gates?.update(dt, this.elapsed);
    this.ship.flame.scale.y = 0.8 + Math.sin(this.elapsed * 25) * 0.2;
    this.playerSimulation.advanceWeaponCooldowns(dt);
    const firing = this.demo || this.input.keys.has('ControlLeft') || this.input.keys.has('ControlRight') || this.input.pointer !== null;
    if (this.input.keys.has('KeyT')) this.waveOrientation = 'side';
    if (this.input.keys.has('KeyV')) this.waveOrientation = 'forward';
    if (firing && this.playerSimulation.primaryReady) {
      for (const point of [this.ship.leftWing, this.ship.rightWing]) {
        this.projectileSystem.fire(this.ship.x + point.x, this.ship.y + point.y, 0, -this.weapon.speed, this.weapon.projectile, this.weapon.damage);
      }
      if (this.weapon.barrels === 3) this.projectileSystem.fire(this.ship.x, this.ship.y - 45, 0, -this.weapon.speed, this.weapon.projectile, this.weapon.damage);
      this.playerSimulation.startPrimaryCooldown(this.weapon.cooldown);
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
    this.waveScheduler.advance(this.level.waves, this.elapsed, this.spawnScheduledWave);
    if (this.elapsed >= this.level.duration && this.lifecycle.beginBoss()) {
      this.spawn('boss', WIDTH / 2, -100);
      this.callbacks.phase?.('boss');
    }
    this.enemySimulation.update(this.enemies.items, dt, this.elapsed, this.ship, previousX, previousY);
    this.hostileBombs?.update(dt, this.ship);
    if (this.isEnded() || this.isOutro()) return;
    this.playerSpecials?.update(dt, this.hitWithSpecial);
    if (this.isEnded() || this.isOutro()) return;
    const waveDamage = this.spectralWaves?.update(dt, previousX, previousY, this.ship.x, this.ship.y) ?? 0;
    if (waveDamage > 0) this.damagePlayer(waveDamage, true);
    if (this.isEnded() || this.isOutro()) return;
    this.projectileSystem.update(dt, this.enemies.items, this.ship);
    if (this.isEnded() || this.isOutro()) return;
    const gateDamage = this.gates?.contactDamage(previousX, previousY, this.ship.x, this.ship.y) ?? 0;
    if (gateDamage > 0) this.damagePlayer(gateDamage, true);
    if (this.isEnded() || this.isOutro()) return;
    this.updateDanger(dt);
    this.updateExplosions(dt);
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

  private updateExplosions(dt: number): void {
    if (!this.explosions || !this.sprites) return;
    for (const explosion of this.explosions.items) {
      if (!explosion.active) continue;
      explosion.age += dt;
      const frames = this.sprites.explosions[explosion.kind];
      if (!frames) throw new Error(`Explosion sprite was not loaded: ${explosion.kind}`);
      const texture = frames[Math.floor(explosion.age / EXPLOSION_FRAME_TIME)];
      if (!texture) { explosion.active = false; explosion.sprite.visible = false; continue; }
      explosion.sprite.texture = texture;
      const fade = clamp((frames.length * EXPLOSION_FRAME_TIME - explosion.age)
        / ((frames.length - 4) * EXPLOSION_FRAME_TIME), 0, 1);
      explosion.sprite.alpha = fade * fade;
      if (explosion.ground) explosion.sprite.y += TERRAIN_SCROLL_SPEED * dt;
    }
  }

  private updateWrecks(dt: number): void {
    for (const wreck of this.wrecks?.items ?? []) {
      if (!wreck.active) continue;
      wreck.sprite.y += TERRAIN_SCROLL_SPEED * dt;
      wreck.paint.y = wreck.sprite.y;
      if (wreck.sprite.y > HEIGHT + Math.max(wreck.sprite.width, wreck.sprite.height) / 2) {
        wreck.active = false;
        wreck.sprite.visible = false;
        wreck.paint.visible = false;
      }
    }
  }

  private leaveWreck(x: number, y: number, appearance: PaintedSprite, width: number, height: number, rotation = 0): void {
    const wreck = this.wrecks?.acquire();
    if (!wreck) return;
    wreck.sprite.texture = appearance.body;
    wreck.paint.texture = appearance.mask;
    wreck.sprite.position.set(x, y);
    wreck.sprite.scale.set(Math.min(width / appearance.body.orig.width, height / appearance.body.orig.height));
    wreck.sprite.rotation = rotation;
    wreck.sprite.visible = true;
    wreck.paint.position.copyFrom(wreck.sprite.position);
    wreck.paint.scale.copyFrom(wreck.sprite.scale);
    wreck.paint.rotation = rotation;
    wreck.paint.visible = true;
  }

  private explode(x: number, y: number, size = 1, kind: ExplosionKind = 'ship', ground = false): void {
    const explosion = this.explosions?.acquire();
    if (!explosion) return;
    explosion.age = 0;
    explosion.size = size;
    explosion.kind = kind;
    explosion.ground = ground;
    const texture = this.sprites?.explosions[kind]?.[0];
    if (!texture) throw new Error('Missing explosion sprite.');
    explosion.sprite.texture = texture;
    explosion.sprite.position.set(x, y);
    explosion.sprite.scale.set(size * 0.5);
    explosion.sprite.alpha = 1;
    explosion.sprite.visible = true;
  }

  private beginOutro(x: number, y: number, won: boolean): void {
    if (!this.lifecycle.beginOutro(won)) return;
    this.danger.visible = false;
    this.danger.alpha = 0;
    this.dangerPhase = 0;
    this.explosionPosition.x = x;
    this.explosionPosition.y = y;
    if (!won && this.ship) this.ship.visible = false;
    this.playerHitGlow?.reset();
    this.gates?.clear();
    this.spectralWaves?.clear();
    this.playerSpecials?.clear();
    this.pickupNotice = null;
    this.pickupNoticeTimer = 0;
    this.hud?.clearPickupNotice();
    this.pickups?.clear();
    this.input?.reset();
    for (const foe of this.enemies?.items ?? []) {
      foe.active = false;
      foe.sprite.visible = false;
      foe.paint.visible = false;
      foe.head.visible = foe.headPaint.visible = foe.shadow.visible = foe.baseLight.visible = false;
      foe.hitGlow.reset();
    }
    this.projectileSystem?.clear();
    this.hostileBombs?.clear();
    this.explode(x, y, 4);
    this.shockwave.position.set(x, y);
    this.shockwave.scale.set(1);
    this.shockwave.alpha = 0.8;
    this.shockwave.visible = true;
    this.updateHud();
    this.showPause();
    this.callbacks.phase?.('outro');
  }

  private updateOutro(dt: number): void {
    if (this.lifecycle.advanceOutro(dt)) {
      const angle = this.outroElapsed * 2.4;
      const radius = 25 + Math.random() * 55;
      this.explode(this.explosionPosition.x + Math.cos(angle) * radius, this.explosionPosition.y + Math.sin(angle) * radius, 1.5);
    }
    this.updateExplosions(dt);
    const shake = Math.max(0, 1 - this.outroElapsed / 90) * 4;
    this.world.position.set(Math.sin(this.outroElapsed * 1.7) * shake, Math.cos(this.outroElapsed * 1.3) * shake);
    this.shockwave.scale.set(1 + this.outroElapsed / 25);
    this.shockwave.alpha = Math.max(0, 0.8 * (1 - this.outroElapsed / 90));
    if (this.outroWon && this.ship) {
      this.ship.alpha = 1;
      this.ship.y -= dt * 2.5;
    }
    this.fade.alpha = clamp((this.outroElapsed - 120) / 60, 0, 1);
    this.hud?.fade(this.fade.alpha);
    if (this.outroElapsed >= 180) {
      this.world.position.set(0, 0);
      this.end(this.outroWon);
    }
  }

  private updateHud(): void {
    const boss = this.enemies?.items.find(enemy => enemy.active && enemy.kind === 'boss');
    this.hud?.update({
      score: this.score, levelName: this.level.name, weaponTier: this.progress.weaponTiers[this.progress.primaryWeapon],
      weaponPower: this.weaponPower,
      primaryWeapon: this.progress.primaryWeapon, secondaryWeapon: this.progress.secondaryWeapon,
      secondaryCooldown: this.secondaryCooldown, paused: this.paused, waveOrientation: this.waveOrientation,
      countdown: this.level.duration - this.elapsed, phase: this.phase, won: this.outroWon,
      player: this.defense, boss: boss ?? null,
    }, this.language);
  }

  private spawn(kind: Foe['kind'], x: number, y: number): void {
    this.enemySpawner?.spawn(kind, x, y, this.elapsed);
  }

  private fireEnemyWeapon(enemy: EnemyActor, kind: HostileWeaponKind): void {
    if (!this.ship || !this.sprites) return;
    const weapon = hostileWeaponFor(kind);
    const turret = enemy.kind === 'turret';
    const angle = turret ? Math.PI - enemy.head.rotation : Math.atan2(this.ship.x - enemy.sprite.x, this.ship.y - enemy.sprite.y);
    const muzzle = (enemy.head.texture.orig.height / 2 - (enemy.head.texture.trim?.y ?? 0))
      * enemy.head.scale.y;
    const x = enemy.sprite.x + (turret ? Math.sin(enemy.head.rotation) * muzzle : 0);
    const y = enemy.sprite.y + (turret ? -Math.cos(enemy.head.rotation) * muzzle : weapon.pattern === 'radial' ? 0 : 35);
    for (let i = 0; i < weapon.shots; i++) {
      const a = hostileShotAngle(weapon, angle, enemy.age, i);
      const barrel = kind === 'doubleFlak' ? (i - 0.5) * 18 : 0;
      this.projectileSystem?.fire(x + Math.cos(angle) * barrel, y - Math.sin(angle) * barrel,
        Math.sin(a) * weapon.speed, Math.cos(a) * weapon.speed, weapon.projectile,
        Math.round(weapon.damage * enemy.damageMultiplier));
    }
    this.callbacks.shot?.(weapon.sound);
  }

  private hitWithSpecial = (effect: PlayerSpecial): void => {
    if (!this.enemies || !this.secondary || this.isEnded() || this.isOutro()) return;
    const config = this.secondary;
    if (effect.kind === 'bomb') this.callbacks.shot?.(config.sound);
    for (let i = 0; i < this.enemies.items.length; i++) {
      const enemy = this.enemies.items[i];
      if (!enemy || !enemy.active || effect.hits[i] === enemy.spawnId) continue;
      if (!playerSpecialHits(effect, enemy.previousX, enemy.previousY, enemy.sprite.x, enemy.sprite.y, enemy.radius)) continue;
      effect.hits[i] = enemy.spawnId;
      if (this.enemyCombat.hit(enemy, config.damage)) this.removeEnemy(enemy, true);
      if (this.isEnded() || this.isOutro()) return;
    }
    this.gates?.hitSpecial(effect, config.damage);
    if (effect.kind === 'energyWave') this.projectileSystem?.sweepHostileProjectiles(effect);
  };

  private awardCredits(credits: number): void {
    this.score += credits * 10;
    this.callbacks.reward(credits);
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
    this.enemyCombat.remove(enemy, killed);
  }

  private end(won: boolean): void {
    if (!this.lifecycle.finish(won)) return;
    this.callbacks.phase?.(this.phase);
    this.input?.reset();
    this.callbacks.finish({ won, level: this.level.id, score: this.score, experienceEarned: this.experienceEarned });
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
