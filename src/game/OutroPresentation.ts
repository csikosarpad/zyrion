import { Container, Graphics } from 'pixi.js';
import type { EnemyActor } from '@/game/enemies/EnemySimulation';
import type { Input } from '@/game/Input';
import type { PickupSystem } from '@/game/PickupSystem';
import type { PlayerSpecials } from '@/game/combat/PlayerSpecials';
import type { ProjectileSystem } from '@/game/combat/ProjectileSystem';
import type { HostileBombSystem } from '@/game/combat/HostileBombSystem';
import type { EnergyGates } from '@/game/world/EnergyGates';
import type { SpectralWaves } from '@/game/combat/SpectralWaves';
import { clamp, HEIGHT, WIDTH } from '@/game/rules';

interface OutroShip {
  visible: boolean;
  alpha: number;
  y: number;
}

interface Resettable {
  reset(): void;
}

interface OutroHud {
  clearPickupNotice(): void;
  fade(alpha: number): void;
}

interface OutroCallbacks {
  hideDanger: () => void;
  clearPickupNotice: () => void;
  explode: (x: number, y: number, size: number) => void;
  updateExplosions: (deltaTime: number) => void;
  complete: (won: boolean) => void;
}

interface OutroPresentationOptions {
  world: Container;
  effectLayer: Container;
  stage: Container;
  ship: OutroShip;
  playerHitGlow: Resettable;
  input: Pick<Input, 'reset'>;
  hud: OutroHud;
  gates: Pick<EnergyGates, 'clear'>;
  spectralWaves: Pick<SpectralWaves, 'clear'>;
  playerSpecials: Pick<PlayerSpecials, 'clear'>;
  pickups: Pick<PickupSystem, 'clear'>;
  enemies: readonly EnemyActor[];
  projectiles: Pick<ProjectileSystem, 'clear'>;
  hostileBombs: Pick<HostileBombSystem, 'clear'> | null;
  callbacks: OutroCallbacks;
}

export class OutroPresentation {
  private readonly shockwave = new Graphics().circle(0, 0, 65).stroke({ color: 0xffc079, width: 3 });
  private readonly fade = new Graphics().rect(0, 0, WIDTH, HEIGHT).fill(0x080e1a);
  private explosionX = 0;
  private explosionY = 0;

  constructor(private readonly options: OutroPresentationOptions) {
    this.shockwave.visible = false;
    this.fade.alpha = 0;
    options.effectLayer.addChild(this.shockwave);
    options.stage.addChild(this.fade);
  }

  begin(x: number, y: number, won: boolean): void {
    const {
      ship, playerHitGlow, gates, spectralWaves, playerSpecials, pickups,
      input, enemies, projectiles, hostileBombs, callbacks,
    } = this.options;
    callbacks.hideDanger();
    this.explosionX = x;
    this.explosionY = y;
    if (!won) ship.visible = false;
    playerHitGlow.reset();
    gates.clear();
    spectralWaves.clear();
    playerSpecials.clear();
    callbacks.clearPickupNotice();
    this.options.hud.clearPickupNotice();
    pickups.clear();
    input.reset();
    for (const foe of enemies) {
      foe.active = false;
      foe.sprite.visible = false;
      foe.paint.visible = false;
      foe.head.visible = foe.headPaint.visible = foe.shadow.visible = foe.baseLight.visible = false;
      foe.hitGlow.reset();
    }
    projectiles.clear();
    hostileBombs?.clear();
    callbacks.explode(x, y, 4);
    this.shockwave.position.set(x, y);
    this.shockwave.scale.set(1);
    this.shockwave.alpha = 0.8;
    this.shockwave.visible = true;
  }

  update(deltaTime: number, elapsed: number, won: boolean, burstDue: boolean): void {
    const { world, ship, hud, callbacks } = this.options;
    if (burstDue) {
      const angle = elapsed * 2.4;
      const radius = 25 + Math.random() * 55;
      callbacks.explode(
        this.explosionX + Math.cos(angle) * radius,
        this.explosionY + Math.sin(angle) * radius,
        1.5,
      );
    }
    callbacks.updateExplosions(deltaTime);
    const shake = Math.max(0, 1 - elapsed / 90) * 4;
    world.position.set(Math.sin(elapsed * 1.7) * shake, Math.cos(elapsed * 1.3) * shake);
    this.shockwave.scale.set(1 + elapsed / 25);
    this.shockwave.alpha = Math.max(0, 0.8 * (1 - elapsed / 90));
    if (won) {
      ship.alpha = 1;
      ship.y -= deltaTime * 2.5;
    }
    this.fade.alpha = clamp((elapsed - 120) / 60, 0, 1);
    hud.fade(this.fade.alpha);
    if (elapsed >= 180) {
      world.position.set(0, 0);
      callbacks.complete(won);
    }
  }
}
