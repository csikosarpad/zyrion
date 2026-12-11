import { Container, Sprite, type Texture } from 'pixi.js';
import type { DefenseState, PickupKind, RunPhase } from '@/types/game-state';
import { Pool } from '@/game/Pool';
import { applyPickup, isPickupUseful, segmentCircleEntry, HEIGHT, WIDTH } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';

interface Pickup {
  active: boolean;
  kind: PickupKind;
  sprite: Sprite;
}

interface PickupCallbacks {
  experience: (amount: number) => void;
  collected: (kind: PickupKind) => void;
}

const pickupKinds: readonly PickupKind[] = ['energy', 'shield', 'xp'];

export class PickupSystem extends Container {
  private readonly pool: Pool<Pickup>;
  private pickupSequence = 0;
  private nextPickupAt = CORE_CONFIG.pickups.firstAt;

  constructor(
    private readonly textures: Record<PickupKind, Texture>,
    private readonly callbacks: PickupCallbacks,
  ) {
    super();
    this.pool = new Pool(CORE_CONFIG.pickups.poolSize, () => {
      const sprite = new Sprite(textures.energy);
      sprite.anchor.set(0.5);
      sprite.scale.set(0.13);
      sprite.visible = false;
      this.addChild(sprite);
      return { active: false, kind: 'energy', sprite };
    });
  }

  update(
    dt: number,
    elapsed: number,
    phase: RunPhase,
    defense: DefenseState,
    previousPlayerX: number,
    previousPlayerY: number,
    playerX: number,
    playerY: number,
  ): void {
    this.spawnScheduled(elapsed, phase, defense);
    for (const pickup of this.pool.items) {
      if (!pickup.active) continue;
      if (!isPickupUseful(pickup.kind, defense)) {
        pickup.active = false;
        pickup.sprite.visible = false;
        continue;
      }
      const oldX = pickup.sprite.x;
      const oldY = pickup.sprite.y;
      pickup.sprite.y += CORE_CONFIG.pickups.speed * dt;
      const contact = segmentCircleEntry(
        oldX - previousPlayerX, oldY - previousPlayerY,
        pickup.sprite.x - playerX, pickup.sprite.y - playerY,
        0, 0, CORE_CONFIG.pickups.radius,
      );
      if (contact !== null) {
        const experience = applyPickup(pickup.kind, defense);
        if (experience !== null) {
          if (experience > 0) this.callbacks.experience(experience);
          pickup.active = false;
          pickup.sprite.visible = false;
          this.callbacks.collected(pickup.kind);
          continue;
        }
      }
      if (pickup.sprite.y > HEIGHT + 60) {
        pickup.active = false;
        pickup.sprite.visible = false;
      }
    }
  }

  clear(): void {
    for (const pickup of this.pool.items) {
      pickup.active = false;
      pickup.sprite.visible = false;
    }
  }

  private spawnScheduled(elapsed: number, phase: RunPhase, defense: DefenseState): void {
    if (phase !== 'waves' && phase !== 'boss') return;
    while (elapsed >= this.nextPickupAt) {
      let kind: PickupKind | null = null;
      for (let offset = 0; offset < pickupKinds.length; offset++) {
        const candidate = pickupKinds[(this.pickupSequence + offset) % pickupKinds.length]!;
        if (!isPickupUseful(candidate, defense)) continue;
        kind = candidate;
        this.pickupSequence += offset + 1;
        break;
      }
      this.nextPickupAt += CORE_CONFIG.pickups.interval;
      if (!kind) {
        this.pickupSequence++;
        continue;
      }
      const pickup = this.pool.acquire();
      if (!pickup) continue;
      pickup.kind = kind;
      const x = CORE_CONFIG.pickups.edgeInset
        + ((this.pickupSequence - 1) * 173) % (WIDTH - CORE_CONFIG.pickups.edgeInset * 2);
      pickup.sprite.texture = this.textures[kind];
      pickup.sprite.position.set(x, -48);
      pickup.sprite.visible = true;
    }
  }
}
