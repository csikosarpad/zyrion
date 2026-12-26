import { Container, Sprite } from 'pixi.js';
import { isSpecialEnemyKind, type EnemyKind } from '@/types/enemy';
import type { Difficulty, Level, Progress } from '@/types/game-state';
import { CORE_CONFIG } from '@/game/config/config';
import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import { Pool } from '@/game/shared/Pool';
import type { SpriteAssets } from '@/game/assets/SpriteAssets';
import { HitGlow } from '@/game/visuals';
import { resetSpecialEnemyMotion } from '@/game/enemies/SpecialEnemyMotion';
import {
  MAX_ENEMY_POOL_SIZE, enemyBaseHealth, enemyLoadoutFor, enemyProfileFor, enemyScalingFor,
  enemySpriteScale, hostileWeaponFor,
} from '@/game/rules';

export interface EnemyInstance extends EnemyActor {
  sprite: Sprite;
  paint: Sprite;
  head: Sprite;
  headPaint: Sprite;
  shadow: Sprite;
  baseLight: Sprite;
  hitGlow: HitGlow;
}

interface EnemySpawnerOptions {
  level: Level;
  progress: Progress;
  difficulty: Difficulty;
  sprites: Pick<SpriteAssets, 'fleet' | 'specialFleet'>;
  groundLayer: Container;
  shipsLayer: Container;
  shipLightLayer: Container;
  effectLayer: Container;
  getPlayer: () => { x: number; y: number } | null;
  orientTurret: (enemy: EnemyInstance, dt: number, player: { x: number; y: number }) => void;
}

export class EnemySpawner {
  readonly items: readonly EnemyInstance[];
  private readonly pool: Pool<EnemyInstance>;
  private readonly bossPool: Pool<EnemyInstance>;
  private spawnSequence = 0;

  constructor(private readonly options: EnemySpawnerOptions) {
    const fleet = options.sprites.fleet;
    const createEnemy = (): EnemyInstance => {
      const sprite = new Sprite(fleet.scout);
      sprite.anchor.set(0.5);
      sprite.rotation = Math.PI;
      sprite.visible = false;
      const paint = new Sprite(fleet.masks.scout);
      paint.anchor.set(0.5);
      paint.visible = false;
      options.shipsLayer.addChild(sprite, paint);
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
      options.groundLayer.addChild(shadow, baseLight, head, headPaint);
      const hitGlow = new HitGlow(fleet.scout, 0xffab75);
      options.effectLayer.addChild(hitGlow);
      return {
        active: false, spawnId: 0, previousX: 0, previousY: 0, sprite, paint, head, headPaint, shadow,
        specialMotion: { kind: 'raider', side: 1, age: 0, originX: 0, x: 0, y: 0, rotation: 0 },
        baseLight, hitGlow, kind: 'scout', weapon: 'laser', secondaryWeapon: null,
        health: 0, maxHealth: 0, shield: 0, maxShield: 0, radius: 28, age: 0, originX: 0,
        evadeCooldown: 0, evadeRemaining: 0, evadeDirection: 0,
        cooldown: 0, secondaryCooldown: 0, assaultCooldown: 0, spectrumCooldown: 0,
        damageMultiplier: 1, cooldownMultiplier: 1,
      };
    };
    this.pool = new Pool(MAX_ENEMY_POOL_SIZE, createEnemy, 'enemies');
    this.bossPool = new Pool(1, createEnemy, 'boss');
    this.items = [...this.pool.items, ...this.bossPool.items];
  }

  spawn(kind: EnemyKind, x: number, y: number, elapsed: number): EnemyInstance | undefined {
    const foe = (kind === 'boss' ? this.bossPool : this.pool).acquire();
    if (!foe) return undefined;
    const { level, progress, difficulty, sprites } = this.options;
    const turret = kind === 'turret';
    const loadout = enemyLoadoutFor(kind, level.fleet);
    const scaling = enemyScalingFor(progress, elapsed, level.duration, kind, level.id);
    foe.kind = kind;
    foe.spawnId = ++this.spawnSequence;
    foe.previousX = x;
    foe.previousY = y;
    foe.weapon = loadout.primary;
    foe.secondaryWeapon = loadout.secondary;
    const baseHealth = kind === 'boss' ? level.bossHealth : enemyBaseHealth(kind, level.id);
    const balance = CORE_CONFIG.difficulties[difficulty];
    const health = baseHealth * scaling.healthMultiplier;
    foe.maxHealth = foe.health = Math.ceil(balance.healthPercent === 100 ? health : health * balance.healthPercent / 100);
    foe.maxShield = foe.shield = kind === 'boss'
      ? Math.ceil(foe.maxHealth * CORE_CONFIG.boss.shieldFraction) : 0;
    foe.damageMultiplier = balance.damagePercent === 100 ? scaling.damageMultiplier
      : scaling.damageMultiplier * balance.damagePercent / 100;
    foe.cooldownMultiplier = scaling.cooldownMultiplier;
    const profile = enemyProfileFor(kind);
    foe.radius = profile.radius;
    foe.originX = x;
    foe.age = 0;
    foe.evadeCooldown = foe.evadeRemaining = foe.evadeDirection = 0;
    foe.cooldown = (kind === 'boss' ? CORE_CONFIG.boss.initialCooldown : 100) * foe.cooldownMultiplier;
    foe.secondaryCooldown = loadout.secondary
      ? hostileWeaponFor(loadout.secondary).cooldown * foe.cooldownMultiplier : 0;
    foe.assaultCooldown = 0;
    foe.spectrumCooldown = 0;

    const fleet = sprites.fleet;
    const special = isSpecialEnemyKind(kind);
    const texture = special ? sprites.specialFleet?.[kind] : fleet[kind];
    if (!texture) throw new Error(`Missing enemy sprite: ${kind}`);
    foe.sprite.texture = texture;
    foe.sprite.rotation = 0;
    foe.sprite.position.set(x, y);
    const scale = enemySpriteScale(profile, texture.frame.width, texture.frame.height);
    foe.sprite.scale.set(scale.x, scale.y);
    foe.sprite.tint = 0xffffff;
    foe.paint.visible = kind !== 'boss' && !special;
    if (kind !== 'boss' && !special) foe.paint.texture = fleet.masks[kind];
    foe.paint.tint = level.accent;
    foe.paint.position.copyFrom(foe.sprite.position);
    foe.paint.scale.copyFrom(foe.sprite.scale);
    foe.paint.rotation = foe.sprite.rotation;
    foe.sprite.visible = true;
    if (special) {
      const side = x < CORE_CONFIG.viewport.width / 2 ? 1 : -1;
      resetSpecialEnemyMotion(foe.specialMotion, kind, side, x, this.options.getPlayer()?.y ?? CORE_CONFIG.viewport.height / 2);
      foe.sprite.position.set(foe.specialMotion.x, foe.specialMotion.y);
      foe.sprite.rotation = foe.specialMotion.rotation;
      foe.previousX = foe.sprite.x;
      foe.previousY = foe.sprite.y;
      foe.cooldown = 30 * foe.cooldownMultiplier;
    }
    const light = turret ? fleet.turretHeadMask : kind === 'boss' ? fleet.bossLight : undefined;
    foe.head.visible = foe.headPaint.visible = foe.shadow.visible = turret;
    foe.baseLight.visible = light !== undefined;
    if (light) foe.baseLight.texture = light;
    if (turret) {
      foe.head.texture = fleet.turretHead;
      foe.headPaint.texture = fleet.turretHeadMask;
      foe.headPaint.tint = level.accent;
      foe.shadow.texture = fleet.turret;
      this.options.groundLayer.addChild(foe.sprite, foe.paint, foe.baseLight, foe.head, foe.headPaint);
      foe.shadow.scale.copyFrom(foe.sprite.scale);
      const headScale = enemySpriteScale(profile, foe.head.texture.frame.width, foe.head.texture.frame.height);
      foe.head.scale.set(headScale.x, headScale.y);
      foe.baseLight.scale.copyFrom(foe.head.scale);
      foe.baseLight.tint = level.accent;
      const player = this.options.getPlayer();
      foe.head.rotation = player ? Math.atan2(player.x - x, y - player.y) : Math.PI;
      if (player) this.options.orientTurret(foe, 0, player);
    } else {
      this.options.shipsLayer.addChild(foe.sprite, foe.paint);
      if (light) this.options.shipLightLayer.addChild(foe.baseLight);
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
    return foe;
  }
}
