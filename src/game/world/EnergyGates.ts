import { Container, Sprite } from 'pixi.js';
import type { EnergyGateDefense, EnergyGateWave, GateSide } from '@/types/game-state';
import type { PlayerSpecial } from '@/types/weapon';
import type { SpriteAssets } from '@/game/assets/SpriteAssets';
import { Pool } from '@/game/shared/Pool';
import { beamContact, damageGatePole, ENEMY_TARGET_CAPACITY, GATE_DAMAGE_PER_SECOND, GATE_POLE_HEALTH, GATE_POLE_RADIUS, gateActiveSeconds, gatePhase, gateSoundActive, HEIGHT, playerSpecialHits, segmentCircleEntry, TERRAIN_SCROLL_SPEED } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';

const gateSides = ['left', 'right'] as const;

interface Gate extends EnergyGateDefense {
  active: boolean;
  mode: EnergyGateWave['mode'];
  age: number;
  body: Container;
  left: Sprite;
  right: Sprite;
  leftPaint: Sprite;
  rightPaint: Sprite;
  leftShadow: Sprite;
  rightShadow: Sprite;
  beam: Sprite;
  glow: Sprite;
  index: number;
  spawnId: number;
  previousY: number;
  previousAge: number;
  stepSeconds: number;
}

export class EnergyGates extends Container {
  private pool: Pool<Gate>;
  private next = 0;
  private waves: EnergyGateWave[];
  private soundActive = false;
  private onSoundChange: (active: boolean) => void;
  private health: number;
  private onPoleDestroyed: (x: number, y: number, disabled: boolean, side: GateSide, index: number) => void;

  get items(): readonly Gate[] { return this.pool.items; }

  constructor(sprites: Pick<SpriteAssets, 'gate'>, waves: EnergyGateWave[], healthMultiplier: number, private readonly accent: number,
    onPoleDestroyed: (x: number, y: number, disabled: boolean, side: GateSide, index: number) => void,
    onSoundChange: (active: boolean) => void = () => {}) {
    super();
    this.waves = waves;
    this.onSoundChange = onSoundChange;
    this.onPoleDestroyed = onPoleDestroyed;
    this.health = Math.ceil(GATE_POLE_HEALTH * healthMultiplier);
    let index = 0;
    this.pool = new Pool(waves.length, () => {
      const body = new Container();
      const left = new Sprite(sprites.gate.left.body);
      const right = new Sprite(sprites.gate.right.body);
      const leftPaint = new Sprite(sprites.gate.left.mask);
      const rightPaint = new Sprite(sprites.gate.right.mask);
      const beam = new Sprite(sprites.gate.beam);
      const glow = new Sprite(sprites.gate.beam);
      const leftShadow = new Sprite(sprites.gate.left.body);
      const rightShadow = new Sprite(sprites.gate.right.body);
      for (const pole of [left, right, leftPaint, rightPaint, leftShadow, rightShadow]) {
        pole.anchor.set(0.5);
        pole.scale.set(0.5);
      }
      leftPaint.tint = rightPaint.tint = this.accent;
      for (const shadow of [leftShadow, rightShadow]) {
        shadow.tint = 0;
        shadow.alpha = 0.5;
        shadow.y = 18;
      }
      for (const light of [beam, glow]) {
        light.anchor.set(0.5);
        light.y = -21;
        light.height = 24;
      }
      glow.blendMode = 'add';
      body.addChild(leftShadow, rightShadow, left, leftPaint, right, rightPaint, glow, beam);
      body.visible = false;
      this.addChild(body);
      return { active: false, mode: 'constant', age: 0, body, left, right, leftPaint, rightPaint, leftShadow, rightShadow, beam, glow,
        index: index++, spawnId: 0, leftHealth: 0, rightHealth: 0, disabled: false,
        previousY: 0, previousAge: 0, stepSeconds: 0 };
    }, 'gates');
  }

  update(dt: number, elapsed: number): void {
    while (this.next < this.waves.length) {
      const wave = this.waves[this.next];
      if (!wave || wave.at > elapsed) break;
      const gate = this.pool.acquire();
      if (!gate) throw new Error('Energy gate pool exhausted');
      gate.mode = wave.mode;
      gate.age = 0;
      gate.spawnId = this.next + 1;
      gate.disabled = false;
      gate.leftHealth = gate.rightHealth = this.health;
      gate.body.y = -110;
      gate.left.x = wave.left;
      gate.right.x = wave.right;
      gate.leftPaint.x = wave.left;
      gate.rightPaint.x = wave.right;
      gate.leftShadow.x = wave.left + 15;
      gate.rightShadow.x = wave.right + 15;
      for (const side of gateSides) {
        gate[side].visible = true;
        gate[side].tint = 0xffffff;
        gate[side].alpha = 1;
        const paint = gate[side === 'left' ? 'leftPaint' : 'rightPaint'];
        paint.visible = true;
        paint.tint = this.accent;
        paint.alpha = 1;
      }
      gate.leftShadow.visible = gate.rightShadow.visible = true;
      for (const beam of [gate.beam, gate.glow]) {
        beam.x = (wave.left + wave.right) / 2;
        beam.width = wave.right - wave.left - 38;
      }
      gate.body.visible = true;
      this.next++;
    }
    let audible = false;
    const seconds = dt / CORE_CONFIG.timing.framesPerSecond;
    for (const gate of this.pool.items) {
      if (!gate.active) continue;
      gate.previousY = gate.body.y;
      gate.previousAge = gate.age;
      gate.stepSeconds = seconds;
      gate.body.y += TERRAIN_SCROLL_SPEED * dt;
      gate.age += seconds;
      const phase = gatePhase(gate.mode, gate.age);
      gate.beam.visible = gate.glow.visible = !gate.disabled && phase !== 'off';
      gate.beam.alpha = phase === 'warning' ? 0.22 : 1;
      gate.glow.alpha = phase === 'warning' ? 0.15 + 0.1 * Math.sin(gate.age * Math.PI * 4) : 0.55;
      if (!gate.disabled && gateSoundActive(gate.mode, gate.age, gate.body.y + gate.beam.y, gate.beam.height)) audible = true;
      if (gate.body.y > HEIGHT + 110) {
        gate.active = false;
        gate.body.visible = false;
      }
    }
    this.setSoundActive(audible);
  }

  contactDamage(previousX: number, previousY: number, x: number, y: number): number {
    let damage = 0;
    for (const gate of this.pool.items) {
      if (!gate.active || gate.disabled) continue;
      const contact = beamContact(previousX, previousY - gate.previousY - gate.beam.y, x, y - gate.body.y - gate.beam.y,
        gate.left.x - 1, gate.right.x + 1, CORE_CONFIG.gates.beamHalfHeight);
      if (contact) damage += GATE_DAMAGE_PER_SECOND * gateActiveSeconds(gate.mode,
        gate.previousAge + contact[0] * gate.stepSeconds, gate.previousAge + contact[1] * gate.stepSeconds);
    }
    return damage;
  }

  hitProjectile(
    x1: number, y1: number, x2: number, y2: number, damage: number, maximumTime = 1, minimumTime = 0,
    impact?: { x: number; y: number },
  ): boolean {
    let target: Gate | null = null;
    let targetSide: GateSide = 'left';
    let first = maximumTime;
    for (const gate of this.pool.items) {
      if (!gate.active) continue;
      for (const side of gateSides) {
        if (gate[side === 'left' ? 'leftHealth' : 'rightHealth'] <= 0) continue;
        const pole = gate[side];
        const entry = segmentCircleEntry(x1 - pole.x, y1 - gate.previousY, x2 - pole.x, y2 - gate.body.y,
          0, 0, GATE_POLE_RADIUS);
        if (entry !== null && entry >= minimumTime && entry <= first) {
          first = entry;
          target = gate;
          targetSide = side;
        }
      }
    }
    if (!target) return false;
    if (impact) {
      impact.x = x1 + (x2 - x1) * first;
      impact.y = y1 + (y2 - y1) * first;
    }
    this.hit(target, targetSide, damage);
    return true;
  }

  hitSpecial(effect: PlayerSpecial, damage: number): void {
    for (const gate of this.pool.items) {
      if (!gate.active) continue;
      for (const side of gateSides) {
        const index = ENEMY_TARGET_CAPACITY + gate.index * 2 + (side === 'left' ? 0 : 1);
        if (effect.hits[index] === gate.spawnId || gate[side === 'left' ? 'leftHealth' : 'rightHealth'] <= 0) continue;
        const pole = gate[side];
        if (!playerSpecialHits(effect, pole.x, gate.previousY, pole.x, gate.body.y, GATE_POLE_RADIUS)) continue;
        effect.hits[index] = gate.spawnId;
        this.hit(gate, side, damage);
      }
    }
  }

  private hit(gate: Gate, side: GateSide, damage: number): void {
    const result = damageGatePole(gate, side, damage);
    if (!result) return;
    const pole = gate[side];
    pole.alpha = 0.55 + 0.45 * gate[side === 'left' ? 'leftHealth' : 'rightHealth'] / this.health;
    const paint = gate[side === 'left' ? 'leftPaint' : 'rightPaint'];
    paint.alpha = pole.alpha;
    if (result === 'hit') return;
    pole.visible = false;
    paint.visible = false;
    gate[side === 'left' ? 'leftShadow' : 'rightShadow'].visible = false;
    gate.beam.visible = gate.glow.visible = false;
    gate[side === 'left' ? 'right' : 'left'].tint = 0x667789;
    gate[side === 'left' ? 'rightPaint' : 'leftPaint'].tint = 0x667789;
    this.setSoundActive(this.pool.items.some(item => item.active && !item.disabled
      && gateSoundActive(item.mode, item.age, item.body.y + item.beam.y, item.beam.height)));
    this.onPoleDestroyed(pole.x, gate.body.y, result === 'disabled', side, gate.spawnId - 1);
  }

  private setSoundActive(active: boolean): void {
    if (active === this.soundActive) return;
    this.soundActive = active;
    this.onSoundChange(active);
  }

  clear(): void {
    for (const gate of this.pool.items) {
      gate.active = false;
      gate.body.visible = false;
    }
    this.setSoundActive(false);
  }
}
