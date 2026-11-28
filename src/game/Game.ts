import { Application, Container, Graphics, Sprite, Text, type Texture, type Ticker } from 'pixi.js';
import type { Enemy } from '../types/enemy';
import type { Level, Progress, RunPhase, RunResult } from '../types/game-state';
import type { HostileWeaponKind, Projectile, ProjectileKind, ShotSound, Weapon } from '../types/weapon';
import { Background } from './Background';
import { Input } from './Input';
import { Pool } from './Pool';
import { HealthBar, HitGlow, Ship, hitGlowTexture, projectileTextures, skinColors, type ProjectileVisual } from './visuals';
import { loadSpriteAssets, type SpriteAssets } from './SpriteAssets';
import { clamp, enemyLoadoutFor, enemyScalingFor, HEIGHT, hostileWeaponFor, segmentHitsCircle, TERRAIN_SCROLL_SPEED, weaponFor, WIDTH } from './rules';
import { levelName, text, type Language } from '../i18n';

interface Bullet extends Projectile { sprite: Sprite; glow: Sprite }
interface Foe extends Enemy { sprite: Sprite; hitGlow: HitGlow }
interface Explosion { active: boolean; age: number; size: number; sprite: Graphics }
interface GameCallbacks {
  reward: (credits: number) => void;
  finish: (result: RunResult) => void;
  phase?: (phase: RunPhase) => void;
  pause?: (paused: boolean) => void;
  shot?: (sound: ShotSound) => void;
}

export class Game {
  private app = new Application();
  private host: HTMLElement;
  private level: Level;
  private progress: Progress;
  private callbacks: GameCallbacks;
  private language: Language;
  private initialized = false;
  private disposed = false;
  private input: Input | null = null;
  private background: Background | null = null;
  private ship: Ship | null = null;
  private playerHitGlow: HitGlow | null = null;
  private bullets: Pool<Bullet> | null = null;
  private enemies: Pool<Foe> | null = null;
  private explosions: Pool<Explosion> | null = null;
  private textures: Texture[] = [];
  private projectileVisuals: Record<ProjectileKind, ProjectileVisual> | null = null;
  private sprites: SpriteAssets | null = null;
  private world = new Container();
  private shipsLayer = new Container();
  private bulletLayer = new Container();
  private projectileLightLayer = new Container();
  private effectLayer = new Container();
  private fade = new Graphics().rect(0, 0, WIDTH, HEIGHT).fill(0x080e1a);
  private shockwave = new Graphics().circle(0, 0, 65).stroke({ color: 0xffc079, width: 3 });
  private outroElapsed = 0;
  private outroBurstCooldown = 0;
  private outroWon = false;
  private explosionPosition = { x: 0, y: 0 };
  private hud = new Text({ text: '', style: { fontFamily: 'monospace', fontSize: 21, fill: 0xeaf6ff, lineHeight: 30 } });
  private bossHud = new Text({ text: '', style: { fontFamily: 'monospace', fontSize: 22, fill: 0xff6686 } });
  private bossBar = new HealthBar(0xff4d70);
  private playerBar: HealthBar;
  private playerHud = new Text({ text: '', style: { fontFamily: 'monospace', fontSize: 18, fill: 0xeaf6ff } });
  private message = new Text({
    text: '', style: { fontFamily: 'monospace', fontSize: 32, fill: 0xeaf6ff, align: 'center' },
  });
  private phase: RunPhase = 'waves';
  private elapsed = 0;
  private wave = 0;
  private shotCooldown = 0;
  private shieldCooldown = 0;
  private shield: number;
  private maxShield: number;
  private health: number;
  private maxHealth: number;
  private invulnerability = 0;
  private score = 0;
  private weapon: Weapon;
  private paused = false;
  private hudCooldown = 0;
  private resizeObserver: ResizeObserver | null = null;
  private abort = new AbortController();

  constructor(host: HTMLElement, level: Level, progress: Progress, callbacks: GameCallbacks, language: Language = 'hu') {
    this.host = host;
    this.level = level;
    this.progress = { ...progress };
    this.callbacks = callbacks;
    this.language = language;
    this.maxHealth = this.health = 100 + progress.armor * 30;
    this.maxShield = this.shield = 60 + progress.generator * 25;
    this.weapon = weaponFor(progress.weapon);
    this.playerBar = new HealthBar(skinColors[progress.skin], skinColors[progress.skin]);
    this.playerHud.style.fill = skinColors[progress.skin];
  }

  async init(): Promise<void> {
    await this.app.init({
      width: WIDTH, height: HEIGHT, background: 0x080e1a,
      antialias: true, resolution: Math.min(window.devicePixelRatio, 2), autoDensity: true,
    });
    this.initialized = true;
    if (this.disposed) { this.app.destroy(true, { children: true }); return; }
    const sprites = await loadSpriteAssets();
    if (this.disposed) { sprites.destroy(); return; }
    this.sprites = sprites;
    this.host.appendChild(this.app.canvas);
    this.app.canvas.tabIndex = 0;
    this.app.canvas.focus({ preventScroll: true });
    this.app.canvas.setAttribute('aria-label', text(this.language, 'canvasLabel'));
    this.input = new Input(this.app.canvas);
    this.background = new Background(this.app.renderer, this.level.accent, sprites);
    const enemyTexture = sprites.scout;
    this.projectileVisuals = projectileTextures(this.app.renderer);
    const defaultProjectile = this.projectileVisuals.playerPlasma;
    for (const visual of Object.values(this.projectileVisuals)) this.textures.push(visual.core, visual.glow);
    this.ship = new Ship(sprites.player, sprites.paint, sprites.shield, this.progress.skin);
    this.ship.position.set(WIDTH / 2, HEIGHT - 170);
    this.shipsLayer.addChild(this.ship);
    const glowTexture = hitGlowTexture(this.app.renderer);
    this.textures.push(glowTexture);
    this.playerHitGlow = new HitGlow(glowTexture, skinColors[this.progress.skin]);
    this.playerHitGlow.width = 124;
    this.playerHitGlow.height = 138;
    this.effectLayer.addChild(this.playerHitGlow);
    this.bullets = new Pool(320, () => {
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
    this.enemies = new Pool(40, () => {
      const sprite = new Sprite(enemyTexture);
      sprite.anchor.set(0.5);
      sprite.rotation = Math.PI;
      sprite.visible = false;
      this.shipsLayer.addChild(sprite);
      const hitGlow = new HitGlow(glowTexture, 0xffab75);
      this.effectLayer.addChild(hitGlow);
      return {
        active: false, sprite, hitGlow, kind: 'scout', weapon: 'laser', secondaryWeapon: null,
        health: 0, maxHealth: 0, radius: 28, age: 0, originX: 0, cooldown: 0, secondaryCooldown: 0,
        damageMultiplier: 1, cooldownMultiplier: 1,
      };
    });
    this.explosions = new Pool(48, () => {
      const sprite = new Graphics().circle(0, 0, 25).fill({ color: 0xffa849, alpha: 0.3 })
        .circle(0, 0, 15).fill(0xffd371).circle(0, 0, 7).fill(0xfff6c9);
      sprite.visible = false;
      this.effectLayer.addChild(sprite);
      return { active: false, age: 0, size: 1, sprite };
    });
    this.world.addChild(this.background, this.shipsLayer, this.projectileLightLayer, this.bulletLayer, this.effectLayer);
    this.shockwave.visible = false;
    this.effectLayer.addChild(this.shockwave);
    this.fade.alpha = 0;
    const hudBacking = new Graphics().rect(0, 0, WIDTH, 118).fill({ color: 0x070d19, alpha: 0.88 });
    this.hud.position.set(24, 20);
    this.bossHud.anchor.set(0.5, 0);
    this.bossHud.position.set(WIDTH / 2, 130);
    this.bossBar.position.set(WIDTH / 2, 176);
    const playerBacking = new Graphics().rect(0, HEIGHT - 65, WIDTH, 65).fill({ color: 0x070d19, alpha: 0.88 });
    this.playerHud.anchor.set(0.5);
    this.playerHud.position.set(WIDTH / 2, HEIGHT - 48);
    this.playerBar.position.set(WIDTH / 2, HEIGHT - 25);
    this.message.anchor.set(0.5);
    this.message.position.set(WIDTH / 2, HEIGHT / 2);
    this.app.stage.addChild(this.world, hudBacking, this.hud, this.bossHud, this.bossBar, playerBacking,
      this.playerHud, this.playerBar, this.fade, this.message);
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
  }

  private resize(): void {
    const scale = Math.min(this.host.clientWidth / WIDTH, this.host.clientHeight / HEIGHT);
    this.app.canvas.style.width = `${WIDTH * scale}px`;
    this.app.canvas.style.height = `${HEIGHT * scale}px`;
  }

  private showPause(): void {
    this.message.text = this.paused ? text(this.language, 'paused') : this.phase === 'outro' ? text(this.language, this.outroWon ? 'bossDestroyed' : 'shipDestroyed') : '';
    this.callbacks.pause?.(this.paused);
  }

  setLanguage(language: Language): void {
    this.language = language;
    if (this.initialized && !this.disposed) this.app.canvas.setAttribute('aria-label', text(language, 'canvasLabel'));
    this.message.text = this.paused ? text(language, 'paused') : this.phase === 'outro' ? text(language, this.outroWon ? 'bossDestroyed' : 'shipDestroyed') : '';
    this.hudCooldown = 0;
    this.updateHud();
  }

  private tick = (ticker: Ticker): void => {
    if (!this.input || !this.ship || !this.background || !this.bullets || !this.enemies || !this.explosions) return;
    if (this.input.pausePressed) {
      this.input.pausePressed = false;
      this.paused = !this.paused;
      this.showPause();
    }
    if (this.paused || this.isEnded()) return;
    const dt = Math.min(ticker.deltaTime, 3);
    this.elapsed += dt / 60;
    this.background.update(dt);
    if (this.phase === 'outro') {
      this.updateOutro(dt);
      return;
    }
    this.movePlayer(dt);
    this.playerHitGlow?.position.copyFrom(this.ship.position);
    this.playerHitGlow?.update(dt);
    this.invulnerability = Math.max(0, this.invulnerability - dt);
    this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
    if (this.shieldCooldown === 0) this.shield = Math.min(this.maxShield, this.shield + dt * (0.06 + this.progress.generator * 0.03));
    this.ship.alpha = this.invulnerability > 0 ? (Math.floor(this.invulnerability / 5) % 2 ? 0.4 : 1) : 1;
    this.ship.shield.visible = this.shield > 0;
    this.ship.shield.alpha = 0.25 + this.shield / this.maxShield * 0.55;
    this.ship.flame.scale.y = 0.8 + Math.sin(this.elapsed * 25) * 0.2;
    this.shotCooldown -= dt;
    if ((this.input.keys.has('Space') || this.input.pointer) && this.shotCooldown <= 0) {
      for (const point of [this.ship.leftWing, this.ship.rightWing]) {
        this.fire(this.ship.x + point.x, this.ship.y + point.y, 0, -this.weapon.speed, 'playerPlasma', this.weapon.damage);
      }
      if (this.weapon.barrels === 3) this.fire(this.ship.x, this.ship.y - 45, 0, -this.weapon.speed, 'playerPlasma', this.weapon.damage);
      this.shotCooldown = this.weapon.cooldown;
      this.callbacks.shot?.(this.weapon.sound);
    }
    while (this.wave < this.level.waves.length) {
      const wave = this.level.waves[this.wave];
      if (!wave || wave.at > this.elapsed) break;
      const margin = wave.kind === 'turret' ? 150 : 70;
      for (let i = 0; i < wave.count; i++) this.spawn(wave.kind, margin + i * (WIDTH - margin * 2) / Math.max(1, wave.count - 1), -60 - (i % 2) * 65);
      this.wave++;
    }
    if (this.phase === 'waves' && this.elapsed >= this.level.duration) {
      this.phase = 'boss';
      this.spawn('boss', WIDTH / 2, -100);
      this.callbacks.phase?.('boss');
    }
    this.updateEnemies(dt);
    if (this.isEnded() || this.isOutro()) return;
    this.updateBullets(dt);
    if (this.isEnded() || this.isOutro()) return;
    this.updateExplosions(dt);
    this.hudCooldown -= dt;
    if (this.hudCooldown <= 0) {
      this.updateHud();
      this.hudCooldown = 6;
    }
  };

  private updateExplosions(dt: number): void {
    if (!this.explosions) return;
    for (const explosion of this.explosions.items) {
      if (!explosion.active) continue;
      explosion.age += dt;
      explosion.sprite.scale.set(explosion.size * (0.4 + explosion.age / 12));
      explosion.sprite.alpha = Math.max(0, 1 - explosion.age / 28);
      if (explosion.age >= 28) { explosion.active = false; explosion.sprite.visible = false; }
    }
  }

  private explode(x: number, y: number, size = 1): void {
    const explosion = this.explosions?.acquire();
    if (!explosion) return;
    explosion.age = 0;
    explosion.size = size;
    explosion.sprite.position.set(x, y);
    explosion.sprite.scale.set(size * 0.4);
    explosion.sprite.alpha = 1;
    explosion.sprite.visible = true;
  }

  private beginOutro(x: number, y: number, won: boolean): void {
    if (this.isEnded() || this.isOutro()) return;
    this.phase = 'outro';
    this.outroWon = won;
    this.outroElapsed = 0;
    this.outroBurstCooldown = 8;
    this.explosionPosition.x = x;
    this.explosionPosition.y = y;
    if (!won && this.ship) this.ship.visible = false;
    this.playerHitGlow?.reset();
    this.input?.reset();
    for (const foe of this.enemies?.items ?? []) {
      foe.active = false;
      foe.sprite.visible = false;
      foe.hitGlow.reset();
    }
    for (const bullet of this.bullets?.items ?? []) {
      bullet.active = false;
      bullet.sprite.visible = false;
      bullet.glow.visible = false;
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
    if (this.outroElapsed >= 180) {
      this.world.position.set(0, 0);
      this.end(this.outroWon);
    }
  }

  private updateHud(): void {
    const t = (key: Parameters<typeof text>[1]) => text(this.language, key);
    this.hud.text = `${t('score')} ${String(this.score).padStart(6, '0')}     ${levelName(this.language, this.level.id).toUpperCase()}\n${t('shield')} ${Math.ceil(this.shield)}/${this.maxShield}   ${t('hull')} ${Math.ceil(this.health)}/${this.maxHealth}\n${t('plasma')} MK.${this.progress.weapon + 1}   ${this.phase === 'waves' ? `${t('bossCountdown')}: ${Math.max(0, Math.ceil(this.level.duration - this.elapsed))}s` : t(this.phase === 'outro' ? this.outroWon ? 'sectorCleared' : 'disconnected' : 'boss')}`;
    const boss = this.enemies?.items.find(enemy => enemy.active && enemy.kind === 'boss');
    this.bossHud.text = boss ? `SENTINEL // ${Math.ceil(boss.health / boss.maxHealth * 100)}%` : '';
    if (boss) this.bossBar.setHealth(boss.health, boss.maxHealth);
    else this.bossBar.visible = false;
    this.playerBar.setHealth(this.health, this.maxHealth);
    this.playerHud.text = `${t('hull')} ${Math.ceil(this.health)} / ${this.maxHealth}`;
  }

  private movePlayer(dt: number): void {
    if (!this.ship || !this.input) return;
    if (this.input.pointer) {
      const dx = this.input.pointer.x - this.ship.x;
      const dy = this.input.pointer.y - this.ship.y;
      const length = Math.hypot(dx, dy);
      const distance = Math.min(length, 8 * dt);
      if (length > 0) { this.ship.x += dx / length * distance; this.ship.y += dy / length * distance; }
    } else {
      const keys = this.input.keys;
      const dx = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
      const dy = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
      const length = Math.hypot(dx, dy) || 1;
      this.ship.x += dx / length * 7 * dt;
      this.ship.y += dy / length * 7 * dt;
    }
    this.ship.x = clamp(this.ship.x, 45, WIDTH - 45);
    this.ship.y = clamp(this.ship.y, 165, HEIGHT - 135);
  }

  private spawn(kind: Foe['kind'], x: number, y: number): void {
    if (!this.sprites) return;
    const foe = this.enemies?.acquire();
    if (!foe) return;
    const turret = kind === 'turret';
    const loadout = enemyLoadoutFor(kind);
    const scaling = enemyScalingFor(this.progress, this.elapsed, this.level.duration, kind);
    foe.kind = kind;
    foe.weapon = loadout.primary;
    foe.secondaryWeapon = loadout.secondary;
    const baseHealth = kind === 'boss' ? this.level.bossHealth : (turret ? 90 : kind === 'fighter' ? 24 : 12) + (this.level.id - 1) * (turret ? 30 : 6);
    foe.maxHealth = foe.health = Math.ceil(baseHealth * scaling.healthMultiplier);
    foe.damageMultiplier = scaling.damageMultiplier;
    foe.cooldownMultiplier = scaling.cooldownMultiplier;
    foe.radius = kind === 'boss' ? 65 : turret ? 37 : 27;
    foe.originX = x;
    foe.age = 0;
    foe.cooldown = (kind === 'boss' ? 75 : 100) * foe.cooldownMultiplier;
    foe.secondaryCooldown = loadout.secondary ? hostileWeaponFor(loadout.secondary).cooldown * foe.cooldownMultiplier : 0;
    const texture = this.sprites[kind];
    foe.sprite.texture = texture;
    foe.sprite.rotation = kind === 'boss' ? 0 : Math.PI;
    foe.sprite.position.set(x, y);
    const width = kind === 'boss' ? 190 : turret ? 76 : kind === 'fighter' ? 80 : 64;
    const height = kind === 'boss' ? 215 : turret ? 85 : kind === 'fighter' ? 86 : 76;
    foe.sprite.scale.set(Math.min(width / texture.orig.width, height / texture.orig.height));
    foe.sprite.tint = 0xffffff;
    foe.sprite.visible = true;
    foe.hitGlow.reset();
    foe.hitGlow.width = foe.sprite.width + 35;
    foe.hitGlow.height = foe.sprite.height + 35;
    foe.hitGlow.position.copyFrom(foe.sprite.position);
  }

  private fire(x: number, y: number, vx: number, vy: number, kind: ProjectileKind, damage: number): void {
    if (!this.projectileVisuals) return;
    const bullet = this.bullets?.acquire();
    if (!bullet) return;
    const visual = this.projectileVisuals[kind];
    Object.assign(bullet, { kind, hostile: kind !== 'playerPlasma', damage, vx, vy, previousX: x, previousY: y });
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
    if (!this.ship) return;
    const weapon = hostileWeaponFor(kind);
    const angle = Math.atan2(this.ship.x - enemy.sprite.x, this.ship.y - enemy.sprite.y);
    for (let i = 0; i < weapon.shots; i++) {
      const a = angle + (i - (weapon.shots - 1) / 2) * weapon.spread;
      this.fire(enemy.sprite.x, enemy.sprite.y + 35, Math.sin(a) * weapon.speed, Math.cos(a) * weapon.speed, weapon.projectile,
        Math.round(weapon.damage * enemy.damageMultiplier));
    }
    this.callbacks.shot?.(weapon.sound);
  }

  private updateEnemies(dt: number): void {
    if (!this.enemies || !this.ship) return;
    for (const enemy of this.enemies.items) {
      if (!enemy.active) continue;
      enemy.age += dt;
      const boss = enemy.kind === 'boss';
      const turret = enemy.kind === 'turret';
      enemy.sprite.y = boss ? Math.min(255, enemy.sprite.y + dt * 2) : enemy.sprite.y + dt * (turret ? TERRAIN_SCROLL_SPEED : enemy.kind === 'fighter' ? 2.5 : 3.5);
      enemy.sprite.x = turret ? enemy.originX : enemy.originX + Math.sin(enemy.age / (boss ? 90 : 40)) * (boss ? 190 : 28);
      enemy.hitGlow.position.copyFrom(enemy.sprite.position);
      enemy.hitGlow.update(dt);
      enemy.cooldown -= dt;
      if (enemy.secondaryWeapon) enemy.secondaryCooldown -= dt;
      if (enemy.cooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80) {
        this.fireEnemyWeapon(enemy, enemy.weapon);
        const cooldown = hostileWeaponFor(enemy.weapon).cooldown;
        enemy.cooldown = (boss ? Math.max(25, cooldown - (1 - enemy.health / enemy.maxHealth) * 30) : cooldown) * enemy.cooldownMultiplier;
      }
      if (enemy.secondaryWeapon && enemy.secondaryCooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80) {
        this.fireEnemyWeapon(enemy, enemy.secondaryWeapon);
        enemy.secondaryCooldown = hostileWeaponFor(enemy.secondaryWeapon).cooldown * enemy.cooldownMultiplier;
      }
      if (Math.hypot(enemy.sprite.x - this.ship.x, enemy.sprite.y - this.ship.y) < enemy.radius + 20) {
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
        if (segmentHitsCircle(bullet.previousX, bullet.previousY, bullet.sprite.x, bullet.sprite.y, this.ship.x, this.ship.y, 20)) {
          this.damagePlayer(bullet.damage);
          bullet.active = false;
        }
      } else {
        for (const enemy of this.enemies.items) {
          if (!enemy.active) continue;
          if (!segmentHitsCircle(bullet.previousX, bullet.previousY, bullet.sprite.x, bullet.sprite.y, enemy.sprite.x, enemy.sprite.y, enemy.radius)) continue;
          enemy.health -= bullet.damage;
          enemy.hitGlow.flash();
          bullet.active = false;
          if (enemy.health <= 0) this.removeEnemy(enemy, true);
          break;
        }
      }
      if (bullet.sprite.y < -50 || bullet.sprite.y > HEIGHT + 50 || bullet.sprite.x < -50 || bullet.sprite.x > WIDTH + 50) bullet.active = false;
      bullet.sprite.visible = bullet.active;
      bullet.glow.visible = bullet.active;
      if (this.isEnded() || this.isOutro()) return;
    }
  }

  private damagePlayer(damage: number): void {
    if (this.invulnerability > 0 || this.isEnded() || this.isOutro()) return;
    const absorbed = Math.min(this.shield, damage);
    this.shield -= absorbed;
    this.health = Math.max(0, this.health - (damage - absorbed));
    this.shieldCooldown = 180;
    this.invulnerability = 35;
    this.playerHitGlow?.flash();
    this.updateHud();
    if (this.health <= 0 && this.ship) this.beginOutro(this.ship.x, this.ship.y, false);
  }

  private removeEnemy(enemy: Foe, killed: boolean): void {
    enemy.active = false;
    enemy.sprite.visible = false;
    enemy.hitGlow.reset();
    if (!killed) return;
    if (enemy.kind !== 'boss') this.explode(enemy.sprite.x, enemy.sprite.y);
    const reward = enemy.kind === 'boss' ? 150 : enemy.kind === 'turret' ? 35 : enemy.kind === 'fighter' ? 15 : 10;
    this.score += reward * 10;
    this.callbacks.reward(reward);
    if (enemy.kind === 'boss') this.beginOutro(enemy.sprite.x, enemy.sprite.y, true);
  }

  private end(won: boolean): void {
    if (this.phase === 'won' || this.phase === 'lost') return;
    this.phase = won ? 'won' : 'lost';
    this.callbacks.phase?.(this.phase);
    this.input?.reset();
    this.callbacks.finish({ won, level: this.level.id, score: this.score });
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
    if (!this.initialized) return;
    this.app.ticker.remove(this.tick);
    this.background?.dispose();
    this.app.destroy(true, { children: true });
    for (const texture of this.textures) texture.destroy(true);
    this.sprites?.destroy();
    this.sprites = null;
  }
}
