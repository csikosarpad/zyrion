import { Application, Container, Graphics, Sprite, Text, type Texture, type Ticker } from 'pixi.js';
import type { Enemy } from '../types/enemy';
import type { Level, Progress, RunPhase, RunResult } from '../types/game-state';
import type { Projectile, ShotSound, Weapon } from '../types/weapon';
import { Background } from './Background';
import { Input } from './Input';
import { Pool } from './Pool';
import { Ship, bulletTexture, shipTexture } from './visuals';
import { clamp, HEIGHT, segmentHitsCircle, weaponFor, WIDTH } from './rules';
import { levelName, text, type Language } from '../i18n';

interface Bullet extends Projectile { sprite: Sprite }
interface Foe extends Enemy { sprite: Sprite }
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
  private bullets: Pool<Bullet> | null = null;
  private enemies: Pool<Foe> | null = null;
  private explosions: Pool<Explosion> | null = null;
  private textures: Texture[] = [];
  private world = new Container();
  private shipsLayer = new Container();
  private bulletLayer = new Container();
  private effectLayer = new Container();
  private fade = new Graphics().rect(0, 0, WIDTH, HEIGHT).fill(0x080e1a);
  private shockwave = new Graphics().circle(0, 0, 65).stroke({ color: 0xffc079, width: 3 });
  private outroElapsed = 0;
  private outroBurstCooldown = 0;
  private outroWon = false;
  private explosionPosition = { x: 0, y: 0 };
  private hud = new Text({ text: '', style: { fontFamily: 'monospace', fontSize: 21, fill: 0xeaf6ff, lineHeight: 30 } });
  private bossHud = new Text({ text: '', style: { fontFamily: 'monospace', fontSize: 22, fill: 0xffb27f } });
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
    this.progress = progress;
    this.callbacks = callbacks;
    this.language = language;
    this.maxHealth = this.health = 100 + progress.armor * 30;
    this.maxShield = this.shield = 60 + progress.generator * 25;
    this.weapon = weaponFor(progress.weapon);
  }

  async init(): Promise<void> {
    await this.app.init({
      width: WIDTH, height: HEIGHT, background: 0x080e1a,
      antialias: true, resolution: Math.min(window.devicePixelRatio, 2), autoDensity: true,
    });
    this.initialized = true;
    if (this.disposed) { this.app.destroy(true, { children: true }); return; }
    this.host.appendChild(this.app.canvas);
    this.app.canvas.tabIndex = 0;
    this.app.canvas.focus({ preventScroll: true });
    this.app.canvas.setAttribute('aria-label', text(this.language, 'canvasLabel'));
    this.input = new Input(this.app.canvas);
    this.background = new Background(this.app.renderer, this.level.accent);
    const playerTexture = shipTexture(this.app.renderer);
    const enemyTexture = shipTexture(this.app.renderer, true);
    const projectileTexture = bulletTexture(this.app.renderer);
    this.textures.push(playerTexture, enemyTexture, projectileTexture);
    this.ship = new Ship(playerTexture, this.progress.skin);
    this.ship.position.set(WIDTH / 2, HEIGHT - 170);
    this.shipsLayer.addChild(this.ship);
    this.bullets = new Pool(320, () => {
      const sprite = new Sprite(projectileTexture);
      sprite.anchor.set(0.5);
      sprite.visible = false;
      this.bulletLayer.addChild(sprite);
      return { active: false, sprite, hostile: false, damage: 0, vx: 0, vy: 0, previousX: 0, previousY: 0 };
    });
    this.enemies = new Pool(40, () => {
      const sprite = new Sprite(enemyTexture);
      sprite.anchor.set(0.5);
      sprite.rotation = Math.PI;
      sprite.visible = false;
      this.shipsLayer.addChild(sprite);
      return { active: false, sprite, kind: 'scout', health: 0, maxHealth: 0, radius: 28, age: 0, originX: 0, cooldown: 0 };
    });
    this.explosions = new Pool(48, () => {
      const sprite = new Graphics().circle(0, 0, 25).fill({ color: 0xffa849, alpha: 0.3 })
        .circle(0, 0, 15).fill(0xffd371).circle(0, 0, 7).fill(0xfff6c9);
      sprite.visible = false;
      this.effectLayer.addChild(sprite);
      return { active: false, age: 0, size: 1, sprite };
    });
    this.world.addChild(this.background, this.shipsLayer, this.bulletLayer, this.effectLayer);
    this.shockwave.visible = false;
    this.effectLayer.addChild(this.shockwave);
    this.fade.alpha = 0;
    const hudBacking = new Graphics().rect(0, 0, WIDTH, 118).fill({ color: 0x070d19, alpha: 0.88 });
    this.hud.position.set(24, 20);
    this.bossHud.anchor.set(0.5, 0);
    this.bossHud.position.set(WIDTH / 2, 130);
    this.message.anchor.set(0.5);
    this.message.position.set(WIDTH / 2, HEIGHT / 2);
    this.app.stage.addChild(this.world, hudBacking, this.hud, this.bossHud, this.fade, this.message);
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
        this.fire(this.ship.x + point.x, this.ship.y + point.y, 0, -this.weapon.speed, false, this.weapon.damage);
      }
      if (this.weapon.barrels === 3) this.fire(this.ship.x, this.ship.y - 45, 0, -this.weapon.speed, false, this.weapon.damage);
      this.shotCooldown = this.weapon.cooldown;
      this.callbacks.shot?.(this.weapon.sound);
    }
    while (this.wave < this.level.waves.length) {
      const wave = this.level.waves[this.wave];
      if (!wave || wave.at > this.elapsed) break;
      for (let i = 0; i < wave.count; i++) this.spawn(wave.kind, 70 + i * (WIDTH - 140) / Math.max(1, wave.count - 1), -60 - (i % 2) * 65);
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
    this.input?.reset();
    for (const foe of this.enemies?.items ?? []) {
      foe.active = false;
      foe.sprite.visible = false;
    }
    for (const bullet of this.bullets?.items ?? []) {
      bullet.active = false;
      bullet.sprite.visible = false;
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
    this.ship.y = clamp(this.ship.y, 165, HEIGHT - 65);
  }

  private spawn(kind: Foe['kind'], x: number, y: number): void {
    const foe = this.enemies?.acquire();
    if (!foe) return;
    foe.kind = kind;
    foe.maxHealth = foe.health = kind === 'boss' ? this.level.bossHealth : (kind === 'fighter' ? 24 : 12) + (this.level.id - 1) * 6;
    foe.radius = kind === 'boss' ? 65 : 27;
    foe.originX = x;
    foe.age = 0;
    foe.cooldown = kind === 'boss' ? 75 : 100;
    foe.sprite.position.set(x, y);
    foe.sprite.scale.set(kind === 'boss' ? 2.25 : kind === 'fighter' ? 0.95 : 0.75);
    foe.sprite.tint = kind === 'boss' ? 0xffbc80 : 0xff83ac;
    foe.sprite.visible = true;
  }

  private fire(x: number, y: number, vx: number, vy: number, hostile: boolean, damage: number): void {
    const bullet = this.bullets?.acquire();
    if (!bullet) return;
    Object.assign(bullet, { hostile, damage, vx, vy, previousX: x, previousY: y });
    bullet.sprite.position.set(x, y);
    bullet.sprite.scale.set(hostile ? 0.9 : 0.75, hostile ? 0.45 : 1);
    bullet.sprite.tint = hostile ? 0xff6088 : 0x53efff;
    bullet.sprite.rotation = Math.atan2(vx, -vy);
    bullet.sprite.visible = true;
  }

  private updateEnemies(dt: number): void {
    if (!this.enemies || !this.ship) return;
    for (const enemy of this.enemies.items) {
      if (!enemy.active) continue;
      enemy.age += dt;
      const boss = enemy.kind === 'boss';
      enemy.sprite.y = boss ? Math.min(255, enemy.sprite.y + dt * 2) : enemy.sprite.y + dt * (enemy.kind === 'fighter' ? 2.5 : 3.5);
      enemy.sprite.x = enemy.originX + Math.sin(enemy.age / (boss ? 90 : 40)) * (boss ? 190 : 28);
      enemy.cooldown -= dt;
      if (enemy.cooldown <= 0 && enemy.sprite.y > 100 && enemy.sprite.y < HEIGHT - 80) {
        const angle = Math.atan2(this.ship.x - enemy.sprite.x, this.ship.y - enemy.sprite.y);
        const shots = boss ? 5 : 1;
        for (let i = 0; i < shots; i++) {
          const a = angle + (i - (shots - 1) / 2) * 0.22;
          this.fire(enemy.sprite.x, enemy.sprite.y + 35, Math.sin(a) * 4.5, Math.cos(a) * 4.5, true, boss ? 18 : 12);
        }
        enemy.cooldown = boss ? Math.max(25, 65 - (1 - enemy.health / enemy.maxHealth) * 30) : 150;
        this.callbacks.shot?.(boss ? 'bossCannon' : 'enemyLaser');
      }
      if (Math.hypot(enemy.sprite.x - this.ship.x, enemy.sprite.y - this.ship.y) < enemy.radius + 20) {
        this.damagePlayer(25);
        if (this.isOutro() || this.isEnded()) return;
        if (!boss) this.removeEnemy(enemy, false);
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
          bullet.active = false;
          if (enemy.health <= 0) this.removeEnemy(enemy, true);
          break;
        }
      }
      if (bullet.sprite.y < -50 || bullet.sprite.y > HEIGHT + 50 || bullet.sprite.x < -50 || bullet.sprite.x > WIDTH + 50) bullet.active = false;
      bullet.sprite.visible = bullet.active;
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
    if (this.health <= 0 && this.ship) this.beginOutro(this.ship.x, this.ship.y, false);
  }

  private removeEnemy(enemy: Foe, killed: boolean): void {
    enemy.active = false;
    enemy.sprite.visible = false;
    if (!killed) return;
    if (enemy.kind !== 'boss') this.explode(enemy.sprite.x, enemy.sprite.y);
    const reward = enemy.kind === 'boss' ? 150 : enemy.kind === 'fighter' ? 15 : 10;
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
    this.disposed = true;
    this.abort.abort();
    this.resizeObserver?.disconnect();
    this.input?.destroy();
    if (!this.initialized) return;
    this.app.ticker.remove(this.tick);
    this.background?.dispose();
    this.app.destroy(true, { children: true });
    for (const texture of this.textures) texture.destroy(true);
  }
}
