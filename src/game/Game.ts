import { Application, Container, Graphics, Sprite, type Texture, type Ticker } from 'pixi.js';
import type { Enemy } from '@/types/enemy';
import type { DefenseState, ExplosionKind, ExplosionState, Level, PickupKind, Progress, RunPhase, RunResult } from '@/types/game-state';
import type { HostileWeaponKind, PlayerSpecial, Projectile, ProjectileKind, SecondaryWeapon, ShotSound, WaveOrientation, Weapon } from '@/types/weapon';
import { Background } from '@/game/Background';
import { Input } from '@/game/Input';
import { Pool } from '@/game/Pool';
import { HitGlow, Ship, projectileTextures, skinColors, type ProjectileVisual } from '@/game/visuals';
import { EnergyGates } from '@/game/EnergyGates';
import { SpectralWaves } from '@/game/SpectralWaves';
import { PlayerSpecials } from '@/game/PlayerSpecials';
import { GameHud } from '@/game/GameHud';
import { loadSpriteAssets, type PaintedSprite, type SpriteAssets } from '@/game/SpriteAssets';
import { retainAssetsUnlessDisposed } from '@/game/AssetLifecycle';
import { EXPLOSION_FRAME_TIME, GATE_REWARD, loadoutDps, loadoutHealthMultiplier, playerDefenseFor, playerSpecialHits, primaryWeaponForProgress, secondaryWeaponForProgress, applyDefenseDamage, applyPickup, isPickupUseful, BOSS_CHASE_SPEED, BOSS_CONTACT_DAMAGE_PER_SECOND, bossCombatPhase, bossHoverOffset, circleContactFraction, clamp, enemyBaseHealth, enemyHorizontalOffset, enemyLoadoutFor, enemyProfileFor, enemyScalingFor, enemySpriteScale, HEIGHT, hostileShotAngle, hostileWeaponFor, MAX_ENEMY_POOL_SIZE, PLAYER_POINTER_SPEED, PLAYER_SPEED, segmentCircleEntry, segmentHitsCircle, SPECTRAL_COOLDOWN, steerBomberBomb, TERRAIN_SCROLL_SPEED, turnTowards, WIDTH } from '@/game/rules';
import { text, type Language } from '@/i18n';
import { CORE_CONFIG } from '@/game/config/config';

interface Bullet extends Projectile { sprite: Sprite; glow: Sprite }
interface Foe extends Enemy { sprite: Sprite; paint: Sprite; head: Sprite; headPaint: Sprite; shadow: Sprite; baseLight: Sprite; hitGlow: HitGlow }
interface Explosion extends ExplosionState { sprite: Sprite }
interface Wreck { active: boolean; sprite: Sprite; paint: Sprite }
interface Pickup {
  active: boolean;
  kind: PickupKind;
  sprite: Sprite;
}
interface HostileBomb {
  active: boolean;
  warning: number;
  age: number;
  targetY: number;
  velocityX: number;
  velocityY: number;
  damage: number;
  sprite: Sprite;
  indicator: Graphics;
}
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
  private bullets: Pool<Bullet> | null = null;
  private enemies: Pool<Foe> | null = null;
  private explosions: Pool<Explosion> | null = null;
  private wrecks: Pool<Wreck> | null = null;
  private pickups: Pool<Pickup> | null = null;
  private hostileBombs: Pool<HostileBomb> | null = null;
  private wreckLayer = new Container();
  private pickupsLayer = new Container();
  private textures: Texture[] = [];
  private projectileVisuals: Record<ProjectileKind, ProjectileVisual> | null = null;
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
  private outroElapsed = 0;
  private outroBurstCooldown = 0;
  private outroWon = false;
  private explosionPosition = { x: 0, y: 0 };
  private hud: GameHud | null = null;
  private phase: RunPhase = 'waves';
  private elapsed = 0;
  private wave = 0;
  private pickupNotice: PickupKind | null = null;
  private pickupNoticeTimer = 0;
  private shotCooldown = 0;
  private secondaryCooldown = 0;
  private waveOrientation: WaveOrientation = 'side';
  private spawnSequence = 0;
  private pickupSequence = 0;
  private nextPickupAt = CORE_CONFIG.pickups.firstAt;
  private shieldCooldown = 0;
  private defense: DefenseState;
  private invulnerability = 0;
  private score = 0;
  private experienceEarned = 0;
  private weapon: Weapon;
  private secondary: SecondaryWeapon | null;
  private weaponPower: number;
  private paused = false;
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
    this.defense = playerDefenseFor(progress);
    this.weapon = primaryWeaponForProgress(progress);
    this.secondary = secondaryWeaponForProgress(progress);
    this.weaponPower = loadoutDps(this.progress).total;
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
    const fleet = sprites.fleet;
    const enemyTexture = fleet.scout;
    this.projectileVisuals = projectileTextures(this.app.renderer);
    const defaultProjectile = this.projectileVisuals.playerPlasma;
    for (const visual of Object.values(this.projectileVisuals)) this.textures.push(visual.core, visual.glow);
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
    this.bullets = new Pool(CORE_CONFIG.pools.projectiles, () => {
      const sprite = new Sprite(defaultProjectile.core);
      const glow = new Sprite(defaultProjectile.glow);
      sprite.anchor.set(0.5);
      glow.anchor.set(0.5);
      sprite.visible = false;
      glow.visible = false;
      glow.blendMode = 'add';
      glow.alpha = 0.7;
      this.projectileLightLayer.addChild(glow);
      this.bulletLayer.addChild(sprite);
      return { active: false, kind: 'playerPlasma', sprite, glow, hostile: false, damage: 0, vx: 0, vy: 0, previousX: 0, previousY: 0 };
    });
    if (sprites.bomberBomb) {
      const bombTexture = sprites.bomberBomb;
      this.hostileBombs = new Pool(CORE_CONFIG.pools.hostileBombs, () => {
        const sprite = new Sprite(bombTexture);
        sprite.anchor.set(0.5);
        sprite.width = 32;
        sprite.height = 96;
        sprite.visible = false;
        const indicator = new Graphics();
        indicator.visible = false;
        this.effectLayer.addChild(indicator, sprite);
        return {
          active: false, warning: CORE_CONFIG.bomber.warning, age: 0, targetY: 0,
          velocityX: 0, velocityY: CORE_CONFIG.bomber.speed, damage: CORE_CONFIG.bomber.damage, sprite, indicator,
        };
      });
    }
    this.pickups = new Pool(CORE_CONFIG.pickups.poolSize, () => {
      const sprite = new Sprite(sprites.pickups.energy);
      sprite.anchor.set(0.5);
      sprite.scale.set(0.13);
      sprite.visible = false;
      this.pickupsLayer.addChild(sprite);
      return { active: false, kind: 'energy', sprite };
    });
    this.enemies = new Pool(MAX_ENEMY_POOL_SIZE, () => {
      const sprite = new Sprite(enemyTexture);
      sprite.anchor.set(0.5);
      sprite.rotation = Math.PI;
      sprite.visible = false;
      const paint = new Sprite(fleet.masks.scout);
      paint.anchor.set(0.5);
      paint.visible = false;
      this.shipsLayer.addChild(sprite, paint);
      const head = new Sprite(fleet.turretHead);
      const headPaint = new Sprite(fleet.turretHeadMask);
      const shadow = new Sprite(fleet.turret);
      const baseLight = new Sprite(fleet.turretHeadMask);
      for (const visual of [head, headPaint, shadow, baseLight]) {
        visual.anchor.set(0.5);
        visual.visible = false;
      }
      shadow.tint = 0x000000;
      shadow.alpha = 0.5;
      baseLight.alpha = 0.28;
      baseLight.blendMode = 'add';
      this.groundLayer.addChild(shadow, baseLight, head, headPaint);
      const hitGlow = new HitGlow(enemyTexture, 0xffab75);
      this.effectLayer.addChild(hitGlow);
      return {
        active: false, spawnId: 0, previousX: 0, previousY: 0, sprite, paint, head, headPaint, shadow, baseLight, hitGlow, kind: 'scout', weapon: 'laser', secondaryWeapon: null,
        health: 0, maxHealth: 0, shield: 0, maxShield: 0, radius: 28, age: 0, originX: 0, cooldown: 0, secondaryCooldown: 0, assaultCooldown: 0, spectrumCooldown: 0,
        damageMultiplier: 1, cooldownMultiplier: 1,
      };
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
    this.world.addChild(this.background, this.danger, this.gates, this.shipsLayer, this.shipLightLayer, this.pickupsLayer,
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
      if (document.hidden) { this.paused = true; this.input?.reset(); this.showPause(); }
    }, { signal: this.abort.signal });
    window.addEventListener('blur', () => {
      this.paused = true;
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
    this.paused = paused;
    this.input?.reset();
    this.showPause();
  }

  private tick = (ticker: Ticker): void => {
    if (!this.input || !this.ship || !this.background || !this.bullets || !this.enemies || !this.explosions) return;
    if (this.input.pausePressed) {
      this.input.pausePressed = false;
      this.paused = !this.paused;
      this.input.reset();
      this.showPause();
    }
    const bombPressed = this.input.bombPressed || (this.demo && this.secondaryCooldown === 0);
    this.input.bombPressed = false;
    if (this.paused || this.isEnded()) return;
    const dt = Math.min(ticker.deltaTime, CORE_CONFIG.timing.maximumDeltaTime);
    this.updatePickupNotice(dt);
    this.elapsed += dt / CORE_CONFIG.timing.framesPerSecond;
    this.background.update(dt);
    this.updateWrecks(dt);
    if (this.phase === 'outro') {
      this.updateOutro(dt);
      return;
    }
    const previousX = this.ship.x;
    const previousY = this.ship.y;
    this.movePlayer(dt);
    this.spawnScheduledPickups();
    this.updatePickups(dt, previousX, previousY);
    this.playerHitGlow?.position.copyFrom(this.ship.position);
    this.playerHitGlow?.update(dt);
    this.invulnerability = Math.max(0, this.invulnerability - dt);
    this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
    if (this.shieldCooldown === 0) this.defense.shield = Math.min(this.defense.maxShield,
      this.defense.shield + dt * (CORE_CONFIG.player.shieldRegenerationBase
        + this.progress.generator * CORE_CONFIG.player.shieldRegenerationPerGenerator));
    this.ship.alpha = this.invulnerability > 0 ? (Math.floor(this.invulnerability / 5) % 2 ? 0.4 : 1) : 1;
    this.gates?.update(dt, this.elapsed);
    this.ship.flame.scale.y = 0.8 + Math.sin(this.elapsed * 25) * 0.2;
    this.shotCooldown -= dt;
    this.secondaryCooldown = Math.max(0, this.secondaryCooldown - dt);
    const firing = this.demo || this.input.keys.has('ControlLeft') || this.input.keys.has('ControlRight') || this.input.pointer !== null;
    if (this.input.keys.has('KeyT')) this.waveOrientation = 'side';
    if (this.input.keys.has('KeyV')) this.waveOrientation = 'forward';
    if (firing && this.shotCooldown <= 0) {
      for (const point of [this.ship.leftWing, this.ship.rightWing]) {
        this.fire(this.ship.x + point.x, this.ship.y + point.y, 0, -this.weapon.speed, this.weapon.projectile, this.weapon.damage);
      }
      if (this.weapon.barrels === 3) this.fire(this.ship.x, this.ship.y - 45, 0, -this.weapon.speed, this.weapon.projectile, this.weapon.damage);
      this.shotCooldown = this.weapon.cooldown;
      this.callbacks.shot?.(this.weapon.sound);
    }
    const secondary = this.progress.secondaryWeapon;
    if (secondary && this.secondary && this.secondaryCooldown === 0 && (secondary === 'energyWave' ? firing : bombPressed)) {
      const config = this.secondary;
      this.playerSpecials?.launch(secondary, this.ship.x,
        this.ship.y - (secondary === 'bomb' ? CORE_CONFIG.weapons.playerSpecial.bombLaunchOffset : 0),
        this.waveOrientation);
      this.secondaryCooldown = config.cooldown;
      if (secondary === 'energyWave') this.callbacks.shot?.(config.sound);
    }
    while (this.wave < this.level.waves.length) {
      const wave = this.level.waves[this.wave];
      if (!wave || wave.at > this.elapsed) break;
      const margin = wave.kind === 'turret' ? CORE_CONFIG.enemies.spawn.turretMargin
        : CORE_CONFIG.enemies.spawn.normalMargin;
      for (let i = 0; i < wave.count; i++) this.spawn(wave.kind,
        margin + i * (WIDTH - margin * 2) / Math.max(1, wave.count - 1),
        CORE_CONFIG.enemies.spawn.y - (i % 2) * CORE_CONFIG.enemies.spawn.rowOffset);
      this.wave++;
    }
    if (this.phase === 'waves' && this.elapsed >= this.level.duration) {
      this.phase = 'boss';
      this.spawn('boss', WIDTH / 2, -100);
      this.callbacks.phase?.('boss');
    }
    this.updateEnemies(dt, previousX, previousY);
    this.updateHostileBombs(dt);
    if (this.isEnded() || this.isOutro()) return;
    this.playerSpecials?.update(dt, this.hitWithSpecial);
    if (this.isEnded() || this.isOutro()) return;
    const waveDamage = this.spectralWaves?.update(dt, previousX, previousY, this.ship.x, this.ship.y) ?? 0;
    if (waveDamage > 0) this.damagePlayer(waveDamage, true);
    if (this.isEnded() || this.isOutro()) return;
    this.updateBullets(dt);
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

  private spawnScheduledPickups(): void {
    if (!this.pickups || !this.sprites) return;
    const kinds: readonly PickupKind[] = ['energy', 'shield', 'xp'];
    while ((this.phase === 'waves' || this.phase === 'boss') && this.elapsed >= this.nextPickupAt) {
      let kind: PickupKind | null = null;
      for (let offset = 0; offset < kinds.length; offset++) {
        const candidate = kinds[(this.pickupSequence + offset) % kinds.length]!;
        if (!isPickupUseful(candidate, this.defense)) continue;
        kind = candidate;
        this.pickupSequence += offset + 1;
        break;
      }
      this.nextPickupAt += CORE_CONFIG.pickups.interval;
      if (!kind) {
        this.pickupSequence++;
        continue;
      }
      const pickup = this.pickups.acquire();
      if (!pickup) continue;
      pickup.kind = kind;
      const x = CORE_CONFIG.pickups.edgeInset
        + ((this.pickupSequence - 1) * 173) % (WIDTH - CORE_CONFIG.pickups.edgeInset * 2);
      pickup.sprite.texture = this.sprites.pickups[pickup.kind];
      pickup.sprite.position.set(x, -48);
      pickup.sprite.visible = true;
    }
  }

  private updatePickups(dt: number, previousPlayerX: number, previousPlayerY: number): void {
    if (!this.pickups || !this.ship) return;
    for (const pickup of this.pickups.items) {
      if (!pickup.active) continue;
      if (!isPickupUseful(pickup.kind, this.defense)) {
        pickup.active = false;
        pickup.sprite.visible = false;
        continue;
      }
      const oldX = pickup.sprite.x;
      const oldY = pickup.sprite.y;
      pickup.sprite.y += CORE_CONFIG.pickups.speed * dt;
      const contact = segmentCircleEntry(
        oldX - previousPlayerX, oldY - previousPlayerY,
        pickup.sprite.x - this.ship.x, pickup.sprite.y - this.ship.y,
        0, 0, CORE_CONFIG.pickups.radius,
      );
      if (contact !== null) {
        const experience = applyPickup(pickup.kind, this.defense);
        if (experience !== null) {
          if (experience > 0) {
            this.experienceEarned += experience;
            this.callbacks.gainExperience(experience);
          }
          pickup.active = false;
          pickup.sprite.visible = false;
          this.hudCooldown = 0;
          this.pickupNotice = pickup.kind;
          this.pickupNoticeTimer = CORE_CONFIG.pickups.noticeDuration;
          this.hud?.showPickupNotice(pickup.kind, this.language);
          this.updateHud();
          continue;
        }
      }
      if (pickup.sprite.y > HEIGHT + 60) {
        pickup.active = false;
        pickup.sprite.visible = false;
      }
    }
  }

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
    if (this.isEnded() || this.isOutro()) return;
    this.phase = 'outro';
    this.danger.visible = false;
    this.danger.alpha = 0;
    this.dangerPhase = 0;
    this.outroWon = won;
    this.outroElapsed = 0;
    this.outroBurstCooldown = 8;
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
    for (const pickup of this.pickups?.items ?? []) {
      pickup.active = false;
      pickup.sprite.visible = false;
    }
    this.input?.reset();
    for (const foe of this.enemies?.items ?? []) {
      foe.active = false;
      foe.sprite.visible = false;
      foe.paint.visible = false;
      foe.head.visible = foe.headPaint.visible = foe.shadow.visible = foe.baseLight.visible = false;
      foe.hitGlow.reset();
    }
    for (const bullet of this.bullets?.items ?? []) {
      bullet.active = false;
      bullet.sprite.visible = false;
      bullet.glow.visible = false;
    }
    for (const bomb of this.hostileBombs?.items ?? []) {
      bomb.active = false;
      bomb.sprite.visible = false;
      bomb.indicator.visible = false;
    }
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
    this.outroElapsed += dt;
    this.outroBurstCooldown -= dt;
    if (this.outroElapsed < 108 && this.outroBurstCooldown <= 0) {
      const angle = this.outroElapsed * 2.4;
      const radius = 25 + Math.random() * 55;
      this.explode(this.explosionPosition.x + Math.cos(angle) * radius, this.explosionPosition.y + Math.sin(angle) * radius, 1.5);
      this.outroBurstCooldown = 8;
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

  private movePlayer(dt: number): void {
    if (!this.ship || !this.input) return;
    if (this.demo || this.input.pointer) {
      const dx = (this.demo ? WIDTH / 2 + Math.sin(this.elapsed * 0.8) * (WIDTH * 0.32)
        : this.input.pointer!.x) - this.ship.x;
      const dy = (this.demo ? HEIGHT - 220 + Math.sin(this.elapsed * 0.45) * 90
        : this.input.pointer!.y) - this.ship.y;
      const length = Math.hypot(dx, dy);
      const distance = Math.min(length, PLAYER_POINTER_SPEED * dt);
      if (length > 0) { this.ship.x += dx / length * distance; this.ship.y += dy / length * distance; }
    } else {
      const keys = this.input.keys;
      const dx = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
      const dy = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
      const length = Math.hypot(dx, dy) || 1;
      this.ship.x += dx / length * PLAYER_SPEED * dt;
      this.ship.y += dy / length * PLAYER_SPEED * dt;
    }
    this.ship.x = clamp(this.ship.x, CORE_CONFIG.player.movement.left,
      WIDTH - CORE_CONFIG.player.movement.rightInset);
    this.ship.y = clamp(this.ship.y, CORE_CONFIG.player.movement.top,
      HEIGHT - CORE_CONFIG.player.movement.bottomInset);
  }

  private spawn(kind: Foe['kind'], x: number, y: number): void {
    if (!this.sprites) return;
    const foe = this.enemies?.acquire();
    if (!foe) return;
    const turret = kind === 'turret';
    const loadout = enemyLoadoutFor(kind, this.level.fleet);
    const scaling = enemyScalingFor(this.progress, this.elapsed, this.level.duration, kind, this.level.id);
    foe.kind = kind;
    foe.spawnId = ++this.spawnSequence;
    foe.previousX = x;
    foe.previousY = y;
    foe.weapon = loadout.primary;
    foe.secondaryWeapon = loadout.secondary;
    const baseHealth = kind === 'boss' ? this.level.bossHealth : enemyBaseHealth(kind, this.level.id);
    foe.maxHealth = foe.health = Math.ceil(baseHealth * scaling.healthMultiplier);
    foe.maxShield = foe.shield = kind === 'boss'
      ? Math.ceil(foe.maxHealth * CORE_CONFIG.boss.shieldFraction) : 0;
    foe.damageMultiplier = scaling.damageMultiplier;
    foe.cooldownMultiplier = scaling.cooldownMultiplier;
    const profile = enemyProfileFor(kind);
    foe.radius = profile.radius;
    foe.originX = x;
    foe.age = 0;
    foe.cooldown = (kind === 'boss' ? CORE_CONFIG.boss.initialCooldown : 100) * foe.cooldownMultiplier;
    foe.secondaryCooldown = loadout.secondary ? hostileWeaponFor(loadout.secondary).cooldown * foe.cooldownMultiplier : 0;
    foe.assaultCooldown = 0;
    foe.spectrumCooldown = 0;
    const fleet = this.sprites.fleet;
    const texture = fleet[kind];
    if (!texture) throw new Error(`Missing enemy sprite: ${kind}`);
    foe.sprite.texture = texture;
    foe.sprite.rotation = 0;
    foe.sprite.position.set(x, y);
    const scale = enemySpriteScale(profile, texture.frame.width, texture.frame.height);
    foe.sprite.scale.set(scale.x, scale.y);
    foe.sprite.tint = 0xffffff;
    foe.paint.visible = kind !== 'boss';
    if (kind !== 'boss') foe.paint.texture = fleet.masks[kind];
    foe.paint.tint = this.level.accent;
    foe.paint.position.copyFrom(foe.sprite.position);
    foe.paint.scale.copyFrom(foe.sprite.scale);
    foe.paint.rotation = foe.sprite.rotation;
    foe.sprite.visible = true;
    const light = turret ? fleet.turretHeadMask : kind === 'boss' ? fleet.bossLight : undefined;
    foe.head.visible = foe.headPaint.visible = foe.shadow.visible = turret;
    foe.baseLight.visible = light !== undefined;
    if (light) foe.baseLight.texture = light;
    if (turret) {
      foe.head.texture = fleet.turretHead;
      foe.headPaint.texture = fleet.turretHeadMask;
      foe.headPaint.tint = this.level.accent;
      foe.shadow.texture = fleet.turret;
      this.groundLayer.addChild(foe.sprite, foe.paint, foe.baseLight, foe.head, foe.headPaint);
      foe.shadow.scale.copyFrom(foe.sprite.scale);
      const headScale = enemySpriteScale(profile, foe.head.texture.frame.width, foe.head.texture.frame.height);
      foe.head.scale.set(headScale.x, headScale.y);
      foe.baseLight.scale.copyFrom(foe.head.scale);
      foe.baseLight.tint = this.level.accent;
      foe.head.rotation = this.ship ? Math.atan2(this.ship.x - x, y - this.ship.y) : Math.PI;
      this.updateTurret(foe, 0);
    } else {
      this.shipsLayer.addChild(foe.sprite, foe.paint);
      if (light) this.shipLightLayer.addChild(foe.baseLight);
      foe.baseLight.tint = 0xffffff;
      foe.baseLight.scale.copyFrom(foe.sprite.scale);
      foe.baseLight.position.copyFrom(foe.sprite.position);
      foe.baseLight.rotation = foe.sprite.rotation;
      foe.head.rotation = 0;
    }
    foe.hitGlow.reset();
    foe.hitGlow.texture = foe.sprite.texture;
    foe.hitGlow.width = foe.sprite.width * 1.04;
    foe.hitGlow.height = foe.sprite.height * 1.04;
    foe.hitGlow.rotation = foe.sprite.rotation;
    foe.hitGlow.position.copyFrom(foe.sprite.position);
  }

  private updateTurret(enemy: Foe, dt: number): void {
    if (!this.ship) return;
    const target = Math.atan2(this.ship.x - enemy.sprite.x, enemy.sprite.y - this.ship.y);
    enemy.head.rotation = turnTowards(enemy.head.rotation, target, 0.04 * dt);
    enemy.head.position.copyFrom(enemy.sprite.position);
    enemy.headPaint.position.copyFrom(enemy.head.position);
    enemy.headPaint.rotation = enemy.head.rotation;
    enemy.headPaint.scale.copyFrom(enemy.head.scale);
    enemy.baseLight.position.copyFrom(enemy.head.position);
    enemy.baseLight.rotation = enemy.head.rotation;
    enemy.baseLight.scale.copyFrom(enemy.head.scale);
    enemy.shadow.position.set(enemy.sprite.x + 15, enemy.sprite.y + 18);
  }

  private launchBomberBomb(enemy: Foe): void {
    const bomb = this.hostileBombs?.acquire();
    if (!bomb) return;
    bomb.warning = CORE_CONFIG.bomber.warning;
    bomb.age = 0;
    bomb.targetY = this.ship?.y ?? Math.min(enemy.sprite.y + 190, HEIGHT - 140);
    const dx = (this.ship?.x ?? enemy.sprite.x) - enemy.sprite.x;
    const dy = bomb.targetY - (enemy.sprite.y + CORE_CONFIG.bomber.launchOffset);
    const length = Math.hypot(dx, dy) || 1;
    bomb.velocityX = dx / length * CORE_CONFIG.bomber.speed;
    bomb.velocityY = dy / length * CORE_CONFIG.bomber.speed;
    bomb.damage = Math.round(CORE_CONFIG.bomber.damage * enemy.damageMultiplier);
    bomb.sprite.position.set(enemy.sprite.x, enemy.sprite.y + CORE_CONFIG.bomber.launchOffset);
    bomb.sprite.visible = true;
    bomb.sprite.alpha = 1;
    bomb.indicator.position.set(enemy.sprite.x, bomb.targetY);
    bomb.indicator.clear()
      .circle(0, 0, 55).stroke({ color: 0xff4b3d, width: 2, alpha: 0.85 })
      .circle(0, 0, 8).stroke({ color: 0xffc05c, width: 2, alpha: 0.9 })
      .moveTo(-55, 0).lineTo(-38, 0).moveTo(38, 0).lineTo(55, 0)
      .moveTo(0, -55).lineTo(0, -38).moveTo(0, 38).lineTo(0, 55)
      .stroke({ color: 0xff4b3d, width: 3, alpha: 0.85 });
    bomb.indicator.alpha = 1;
    bomb.indicator.visible = true;
    this.callbacks.shot?.('bossCannon');
  }

  private updateHostileBombs(dt: number): void {
    if (!this.hostileBombs || !this.ship) return;
    for (const bomb of this.hostileBombs.items) {
      if (!bomb.active) continue;
      if (bomb.warning > 0) {
        bomb.warning -= dt;
        bomb.targetY = this.ship.y;
        bomb.indicator.position.set(this.ship.x, this.ship.y);
        bomb.indicator.alpha = 0.35 + 0.35 * (1 + Math.sin(bomb.warning * 0.45));
        if (bomb.warning > 0) continue;
        bomb.indicator.visible = false;
      }
      bomb.age += dt;
      const dx = this.ship.x - bomb.sprite.x;
      const dy = this.ship.y - bomb.sprite.y;
      const distance = Math.hypot(dx, dy) || 1;
      const velocity = steerBomberBomb(
        bomb.velocityX, bomb.velocityY, bomb.sprite.x, bomb.sprite.y,
        this.ship.x, this.ship.y, dt);
      bomb.velocityX = velocity.x;
      bomb.velocityY = velocity.y;
      bomb.sprite.x += bomb.velocityX * dt;
      bomb.sprite.y += bomb.velocityY * dt;
      if (distance > 34 + 20 && bomb.age < CORE_CONFIG.bomber.maximumAge
        && bomb.sprite.x > -50 && bomb.sprite.x < WIDTH + 50
        && bomb.sprite.y > -50 && bomb.sprite.y < HEIGHT + 50) continue;
      bomb.indicator.visible = false;
      bomb.active = false;
      bomb.sprite.visible = false;
      this.explode(bomb.sprite.x, bomb.sprite.y, 0.65, 'terrain', true);
      if (distance <= CORE_CONFIG.bomber.detonationRadius) {
        this.damagePlayer(bomb.damage);
      }
      if (this.isEnded() || this.isOutro()) return;
    }
  }

  private fire(x: number, y: number, vx: number, vy: number, kind: ProjectileKind, damage: number): void {
    if (!this.projectileVisuals) return;
    const bullet = this.bullets?.acquire();
    if (!bullet) return;
    const visual = this.projectileVisuals[kind];
    Object.assign(bullet, { kind, hostile: kind !== 'playerPlasma' && kind !== 'playerKinetic' && kind !== 'playerLaser', damage, vx, vy, previousX: x, previousY: y });
    bullet.sprite.texture = visual.core;
    bullet.glow.texture = visual.glow;
    bullet.sprite.position.set(x, y);
    bullet.glow.position.set(x, y);
    bullet.sprite.scale.set(1);
    bullet.sprite.tint = 0xffffff;
    bullet.glow.tint = visual.color;
    bullet.sprite.rotation = Math.atan2(vx, -vy);
    bullet.glow.rotation = bullet.sprite.rotation;
    bullet.sprite.visible = true;
    bullet.glow.visible = true;
  }

  private fireEnemyWeapon(enemy: Foe, kind: HostileWeaponKind): void {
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
      this.fire(x + Math.cos(angle) * barrel, y - Math.sin(angle) * barrel,
        Math.sin(a) * weapon.speed, Math.cos(a) * weapon.speed, weapon.projectile,
        Math.round(weapon.damage * enemy.damageMultiplier));
    }
    this.callbacks.shot?.(weapon.sound);
  }

  private updateEnemies(dt: number, previousPlayerX: number, previousPlayerY: number): void {
    if (!this.enemies || !this.ship) return;
    for (const enemy of this.enemies.items) {
      if (!enemy.active) continue;
      enemy.age += dt;
      const boss = enemy.kind === 'boss';
      const turret = enemy.kind === 'turret';
      const assault = boss && bossCombatPhase(enemy.health, enemy.maxHealth) >= 1;
      const oldX = enemy.sprite.x;
      const oldY = enemy.sprite.y;
      enemy.previousX = oldX;
      enemy.previousY = oldY;
      if (assault) {
        const dx = this.ship.x - oldX;
        const dy = this.ship.y - oldY;
        const distance = Math.hypot(dx, dy);
        const step = Math.min(distance, BOSS_CHASE_SPEED * dt);
        if (distance > 0) {
          enemy.sprite.x = clamp(oldX + dx / distance * step,
            CORE_CONFIG.boss.movement.left, WIDTH - CORE_CONFIG.boss.movement.rightInset);
          enemy.sprite.y = clamp(oldY + dy / distance * step, Math.min(0, oldY),
            HEIGHT - CORE_CONFIG.boss.movement.bottomInset);
        }
      } else {
        enemy.sprite.y = boss
          ? enemy.age >= CORE_CONFIG.boss.entryAge
            ? CORE_CONFIG.boss.targetY + bossHoverOffset(this.level.fleet, enemy.age)
            : Math.min(CORE_CONFIG.boss.targetY, enemy.sprite.y + dt * CORE_CONFIG.boss.approachSpeed)
          : enemy.sprite.y + dt * enemyProfileFor(enemy.kind).speed;
        const x = enemy.originX + enemyHorizontalOffset(enemy.kind, this.level.fleet, enemy.age);
        enemy.sprite.x = enemy.kind === 'fighter' && this.level.fleet === 'fortress' ? clamp(x, 45, WIDTH - 45) : x;
      }
      if (turret) this.updateTurret(enemy, dt);
      else if (enemy.baseLight.visible) {
        enemy.baseLight.position.copyFrom(enemy.sprite.position);
        enemy.baseLight.rotation = enemy.sprite.rotation;
        enemy.baseLight.alpha = 0.2 + 0.08 * (1 + Math.sin(this.elapsed * 0.12 + enemy.spawnId));
      }
      if (enemy.paint.visible) {
        enemy.paint.position.copyFrom(enemy.sprite.position);
        enemy.paint.rotation = enemy.sprite.rotation;
      }
      enemy.hitGlow.position.copyFrom(enemy.sprite.position);
      enemy.hitGlow.rotation = enemy.sprite.rotation;
      enemy.hitGlow.update(dt);
      enemy.cooldown -= dt;
      if (enemy.secondaryWeapon) enemy.secondaryCooldown -= dt;
      if (enemy.cooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80) {
        if (enemy.kind === 'bomber') this.launchBomberBomb(enemy);
        else this.fireEnemyWeapon(enemy, enemy.weapon);
        const cooldown = enemy.kind === 'bomber'
          ? CORE_CONFIG.bomber.cooldown : hostileWeaponFor(enemy.weapon).cooldown;
        enemy.cooldown = (boss ? Math.max(CORE_CONFIG.boss.minimumRageCooldown,
          cooldown - (1 - enemy.health / enemy.maxHealth) * CORE_CONFIG.boss.rageCooldownReduction)
          : cooldown) * enemy.cooldownMultiplier;
      }
      if (enemy.secondaryWeapon && enemy.secondaryCooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80) {
        this.fireEnemyWeapon(enemy, enemy.secondaryWeapon);
        enemy.secondaryCooldown = hostileWeaponFor(enemy.secondaryWeapon).cooldown * enemy.cooldownMultiplier;
      }
      if (assault) {
        enemy.assaultCooldown -= dt;
        if (enemy.assaultCooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80) {
          this.fireEnemyWeapon(enemy, 'bossAssault');
          enemy.assaultCooldown = hostileWeaponFor('bossAssault').cooldown * enemy.cooldownMultiplier;
        }
        if (bossCombatPhase(enemy.health, enemy.maxHealth) === 2) {
          enemy.spectrumCooldown -= dt;
          if (enemy.spectrumCooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80) {
            this.spectralWaves?.launch(enemy.sprite.x, enemy.sprite.y, enemy.damageMultiplier);
            enemy.spectrumCooldown = SPECTRAL_COOLDOWN;
          }
        }
        const contact = circleContactFraction(previousPlayerX - oldX, previousPlayerY - oldY,
          this.ship.x - enemy.sprite.x, this.ship.y - enemy.sprite.y,
          enemy.radius + CORE_CONFIG.boss.contactRadiusPadding);
        if (contact > 0) this.damagePlayer(BOSS_CONTACT_DAMAGE_PER_SECOND * enemy.damageMultiplier
          * contact * dt / CORE_CONFIG.timing.framesPerSecond, true);
        if (this.isOutro() || this.isEnded()) return;
      } else if (Math.hypot(enemy.sprite.x - this.ship.x, enemy.sprite.y - this.ship.y)
        < enemy.radius + CORE_CONFIG.player.collisionRadius) {
        this.damagePlayer(Math.round(25 * enemy.damageMultiplier));
        if (this.isOutro() || this.isEnded()) return;
        if (!boss && !turret) this.removeEnemy(enemy, false);
      }
      if (enemy.sprite.y > HEIGHT + 80) this.removeEnemy(enemy, false);
    }
  }

  private updateBullets(dt: number): void {
    if (!this.bullets || !this.enemies || !this.ship) return;
    for (const bullet of this.bullets.items) {
      if (!bullet.active) continue;
      bullet.previousX = bullet.sprite.x;
      bullet.previousY = bullet.sprite.y;
      bullet.sprite.x += bullet.vx * dt;
      bullet.sprite.y += bullet.vy * dt;
      bullet.glow.position.copyFrom(bullet.sprite.position);
      if (bullet.hostile) {
        if (segmentHitsCircle(bullet.previousX, bullet.previousY, bullet.sprite.x, bullet.sprite.y,
          this.ship.x, this.ship.y, CORE_CONFIG.player.collisionRadius)) {
          this.damagePlayer(bullet.damage);
          bullet.active = false;
        }
      } else {
        let target: Foe | null = null;
        let first = 1;
        for (const enemy of this.enemies.items) {
          if (!enemy.active) continue;
          const entry = segmentCircleEntry(bullet.previousX - enemy.previousX, bullet.previousY - enemy.previousY,
            bullet.sprite.x - enemy.sprite.x, bullet.sprite.y - enemy.sprite.y, 0, 0, enemy.radius);
          if (entry === null || entry > first) continue;
          target = enemy;
          first = entry;
        }
        if (this.gates?.hitProjectile(bullet.previousX, bullet.previousY, bullet.sprite.x, bullet.sprite.y, bullet.damage, first)) {
          bullet.active = false;
        } else if (target) {
          const color = target.shield > 0 ? 0x70edff : 0xffb05c;
          applyDefenseDamage(target, bullet.damage);
          target.hitGlow.flash(target.sprite.texture, color);
          bullet.active = false;
          if (target.health <= 0) this.removeEnemy(target, true);
        }
      }
      if (bullet.sprite.y < -50 || bullet.sprite.y > HEIGHT + 50 || bullet.sprite.x < -50 || bullet.sprite.x > WIDTH + 50) bullet.active = false;
      bullet.sprite.visible = bullet.active;
      bullet.glow.visible = bullet.active;
      if (this.isEnded() || this.isOutro()) return;
    }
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
      const color = enemy.shield > 0 ? 0x70edff : 0xffb05c;
      applyDefenseDamage(enemy, config.damage);
      enemy.hitGlow.flash(enemy.sprite.texture, color);
      if (enemy.health <= 0) this.removeEnemy(enemy, true);
      if (this.isEnded() || this.isOutro()) return;
    }
    this.gates?.hitSpecial(effect, config.damage);
    if (effect.kind === 'energyWave' && this.bullets) {
      // The wave sweeps hostile projectiles out of its path.
      const sweepRadius = CORE_CONFIG.weapons.playerSpecial.waveProjectileSweepRadius;
      for (const bullet of this.bullets.items) {
        if (!bullet.active || !bullet.hostile) continue;
        if (!playerSpecialHits(effect, bullet.previousX, bullet.previousY,
          bullet.sprite.x, bullet.sprite.y, sweepRadius)) continue;
        bullet.active = false;
        bullet.sprite.visible = false;
        bullet.glow.visible = false;
      }
    }
  };

  private awardCredits(credits: number): void {
    this.score += credits * 10;
    this.callbacks.reward(credits);
  }

  private damagePlayer(damage: number, continuous = false): void {
    if ((!continuous && this.invulnerability > 0) || this.isEnded() || this.isOutro()) return;
    const color = this.defense.shield > 0 ? 0x70edff : skinColors[this.progress.skin];
    applyDefenseDamage(this.defense, damage);
    this.shieldCooldown = CORE_CONFIG.player.shieldCooldown;
    if (!continuous) this.invulnerability = CORE_CONFIG.player.projectileInvulnerability;
    this.playerHitGlow?.flash(this.sprites?.player, color);
    if (!continuous) this.updateHud();
    if (this.defense.health <= 0 && this.ship) this.beginOutro(this.ship.x, this.ship.y, false);
  }

  private removeEnemy(enemy: Foe, killed: boolean): void {
    enemy.active = false;
    enemy.sprite.visible = false;
    enemy.paint.visible = false;
    enemy.head.visible = enemy.headPaint.visible = enemy.shadow.visible = enemy.baseLight.visible = false;
    enemy.hitGlow.reset();
    if (!killed) return;
    if (enemy.kind === 'turret' && this.sprites) {
      this.leaveWreck(enemy.sprite.x, enemy.sprite.y, this.sprites.wrecks.cannon, 76, 85, enemy.head.rotation);
    }
    if (enemy.kind !== 'boss') this.explode(enemy.sprite.x, enemy.sprite.y, 1,
      enemy.kind === 'turret' ? 'terrain' : 'ship', enemy.kind === 'turret');
    this.awardCredits(enemyProfileFor(enemy.kind).reward);
    if (enemy.kind === 'boss') this.beginOutro(enemy.sprite.x, enemy.sprite.y, true);
  }

  private end(won: boolean): void {
    if (this.phase === 'won' || this.phase === 'lost') return;
    this.phase = won ? 'won' : 'lost';
    this.callbacks.phase?.(this.phase);
    this.input?.reset();
    this.callbacks.finish({ won, level: this.level.id, score: this.score, experienceEarned: this.experienceEarned });
  }

  private isEnded(): boolean {
    return this.phase === 'won' || this.phase === 'lost';
  }

  private isOutro(): boolean {
    return this.phase === 'outro';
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
    for (const bomb of this.hostileBombs?.items ?? []) {
      bomb.active = false;
      bomb.sprite.visible = false;
      bomb.indicator.visible = false;
    }
    this.hud?.destroy();
    if (!this.initialized) return;
    this.app.ticker.remove(this.tick);
    this.background?.dispose();
    this.app.destroy(true, { children: true });
    this.spectralWaves?.dispose();
    this.playerSpecials?.dispose();
    for (const texture of this.textures) texture.destroy(true);
    this.sprites?.destroy();
    this.sprites = null;
  }
}
