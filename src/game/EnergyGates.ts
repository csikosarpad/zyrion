import { Container, Sprite } from 'pixi.js';
import type { EnergyGateWave } from '../types/game-state';
import type { SpriteAssets } from './SpriteAssets';
import { Pool } from './Pool';
import { beamContact, GATE_DAMAGE_PER_SECOND, gateActiveSeconds, gatePhase, gateSoundActive, HEIGHT, TERRAIN_SCROLL_SPEED } from './rules';

interface Gate {
  active: boolean;
  mode: EnergyGateWave['mode'];
  age: number;
  body: Container;
  left: Sprite;
  right: Sprite;
  leftShadow: Sprite;
  rightShadow: Sprite;
  beam: Sprite;
  glow: Sprite;
}

export class EnergyGates extends Container {
  private pool: Pool<Gate>;
  private next = 0;
  private waves: EnergyGateWave[];
  private soundActive = false;
  private onSoundChange: (active: boolean) => void;

  constructor(sprites: SpriteAssets, waves: EnergyGateWave[], onSoundChange: (active: boolean) => void = () => {}) {
    super();
    this.waves = waves;
    this.onSoundChange = onSoundChange;
    this.pool = new Pool(waves.length, () => {
      const body = new Container();
      const left = new Sprite(sprites.gate.left);
      const right = new Sprite(sprites.gate.right);
      const beam = new Sprite(sprites.gate.beam);
      const glow = new Sprite(sprites.gate.beam);
      const leftShadow = new Sprite(sprites.gate.left);
      const rightShadow = new Sprite(sprites.gate.right);
      for (const pole of [left, right, leftShadow, rightShadow]) {
        pole.anchor.set(0.5);
        pole.scale.set(0.5);
      }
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
      body.addChild(leftShadow, rightShadow, left, right, glow, beam);
      body.visible = false;
      this.addChild(body);
      return { active: false, mode: 'constant', age: 0, body, left, right, leftShadow, rightShadow, beam, glow };
    });
  }

  update(dt: number, elapsed: number, previousX: number, previousY: number, x: number, y: number): number {
    while (this.next < this.waves.length) {
      const wave = this.waves[this.next];
      if (!wave || wave.at > elapsed) break;
      const gate = this.pool.acquire();
      if (!gate) throw new Error('Energy gate pool exhausted');
      gate.mode = wave.mode;
      gate.age = 0;
      gate.body.y = -110;
      gate.left.x = wave.left;
      gate.right.x = wave.right;
      gate.leftShadow.x = wave.left + 15;
      gate.rightShadow.x = wave.right + 15;
      for (const beam of [gate.beam, gate.glow]) {
        beam.x = (wave.left + wave.right) / 2;
        beam.width = wave.right - wave.left - 38;
      }
      gate.body.visible = true;
      this.next++;
    }
    let damage = 0;
    let audible = false;
    const seconds = dt / 60;
    for (const gate of this.pool.items) {
      if (!gate.active) continue;
      const oldY = gate.body.y + gate.beam.y;
      const age = gate.age;
      gate.body.y += TERRAIN_SCROLL_SPEED * dt;
      gate.age += seconds;
      const contact = beamContact(previousX, previousY - oldY, x, y - gate.body.y - gate.beam.y,
        gate.left.x - 1, gate.right.x + 1, 26);
      if (contact) damage += GATE_DAMAGE_PER_SECOND * gateActiveSeconds(gate.mode,
        age + contact[0] * seconds, age + contact[1] * seconds);
      const phase = gatePhase(gate.mode, gate.age);
      gate.beam.visible = gate.glow.visible = phase !== 'off';
      gate.beam.alpha = phase === 'warning' ? 0.22 : 1;
      gate.glow.alpha = phase === 'warning' ? 0.15 + 0.1 * Math.sin(gate.age * Math.PI * 4) : 0.55;
      if (gateSoundActive(gate.mode, gate.age, gate.body.y + gate.beam.y, gate.beam.height)) audible = true;
      if (gate.body.y > HEIGHT + 110) {
        gate.active = false;
        gate.body.visible = false;
      }
    }
    this.setSoundActive(audible);
    return damage;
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
