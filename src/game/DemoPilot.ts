import type { DemoSkill, DefenseState, EnergyGateWave, PickupKind, Progress, Skin } from '@/types/game-state';
import type { EnemyKind } from '@/types/enemy';
import { CORE_CONFIG } from '@/game/config/config';
import { newCampaignProgress } from '@/game/progression/CampaignProgress';
import { clamp, defaultWeapons, gatePhase, HEIGHT, isPickupUseful, PLAYER_POINTER_SPEED, WIDTH } from '@/game/rules';

interface Point { x: number; y: number }
interface PilotEnemy {
  active: boolean;
  kind: EnemyKind;
  radius: number;
  sprite: Point;
}
interface PilotProjectile {
  active: boolean;
  hostile: boolean;
  vx: number;
  vy: number;
  sprite: Point;
}
interface PilotGate {
  active: boolean;
  disabled: boolean;
  age: number;
  mode: EnergyGateWave['mode'];
  body: Point;
  beam: Point;
  left: Point;
  right: Point;
}
interface PilotBomb {
  active: boolean;
  warning: number;
  velocityX: number;
  velocityY: number;
  sprite: Point;
}
interface PilotPickup {
  active: boolean;
  kind: PickupKind;
  sprite: Point;
}

export interface DemoWorld {
  enemies: readonly PilotEnemy[];
  projectiles: readonly PilotProjectile[];
  gates: readonly PilotGate[];
  bombs: readonly PilotBomb[];
  pickups: readonly PilotPickup[];
  defense: DefenseState;
}

const skills: readonly DemoSkill[] = ['beginner', 'advanced', 'expert'];
const settings: Record<DemoSkill, { interval: number; horizon: number; safety: number }> = {
  beginner: { interval: 18, horizon: 24, safety: 40 },
  advanced: { interval: 10, horizon: 48, safety: 52 },
  expert: { interval: 5, horizon: 72, safety: 64 },
};
const horizontalOffsets = [-220, -110, 0, 110, 220] as const;
const verticalOffsets = [-150, 0, 150] as const;

export function chooseDemoSkill(random = Math.random): DemoSkill {
  return skills[Math.floor(random() * skills.length)]!;
}

export function demoLoadout(skin: Skin): Progress {
  return {
    credits: 0, xp: 0, campaignProgress: newCampaignProgress(),
    ...defaultWeapons,
    weaponTiers: { ...defaultWeapons.weaponTiers, plasma: 5, energyWave: 3 },
    primaryWeapon: 'plasma', secondaryWeapon: 'energyWave', ownedWeapons: ['plasma', 'energyWave'],
    armor: 4, generator: 4, skin, skins: [skin],
  };
}

export class DemoPilot {
  readonly target: Point = { x: WIDTH / 2, y: HEIGHT - 220 };
  private decisionCooldown = 0;

  constructor(readonly skill: DemoSkill) {}

  update(dt: number, player: Point, world: DemoWorld): Point {
    this.decisionCooldown -= dt;
    if (this.decisionCooldown > 0) return this.target;
    const config = settings[this.skill];
    this.decisionCooldown += config.interval;

    let goalX = WIDTH / 2;
    let goalY = HEIGHT - 270;
    let priority = Infinity;
    for (const enemy of world.enemies) {
      if (!enemy.active || enemy.sprite.y >= player.y - 30 || enemy.sprite.y < -40) continue;
      const score = enemy.kind === 'boss' ? -1000
        : (player.y - enemy.sprite.y) + Math.abs(player.x - enemy.sprite.x) * 0.4;
      if (score < priority) {
        priority = score;
        goalX = enemy.sprite.x;
      }
    }
    for (const pickup of world.pickups) {
      if (!pickup.active || !isPickupUseful(pickup.kind, world.defense)
        || pickup.sprite.y < 150 || pickup.sprite.y > HEIGHT - 100) continue;
      const ratio = pickup.kind === 'energy'
        ? world.defense.health / world.defense.maxHealth : world.defense.shield / world.defense.maxShield;
      if (ratio > 0.65) continue;
      const distance = Math.hypot(pickup.sprite.x - player.x, pickup.sprite.y - player.y);
      if (distance < 360) {
        goalX = pickup.sprite.x;
        goalY = pickup.sprite.y + 30;
        break;
      }
    }

    let best = Infinity;
    const evaluate = (x: number, y: number): void => {
      x = clamp(x, CORE_CONFIG.player.movement.left, WIDTH - CORE_CONFIG.player.movement.rightInset);
      y = clamp(y, CORE_CONFIG.player.movement.top, HEIGHT - CORE_CONFIG.player.movement.bottomInset);
      const dx = x - player.x;
      const dy = y - player.y;
      const distance = Math.hypot(dx, dy);
      let cost = Math.abs(x - goalX) * 0.5 + Math.abs(y - goalY) * 0.15 + distance * 0.08;
      for (let time = 0; time <= config.horizon; time += 6) {
        const progress = distance > 0 ? Math.min(1, PLAYER_POINTER_SPEED * time / distance) : 0;
        const px = player.x + dx * progress;
        const py = player.y + dy * progress;
        const weight = 1 / (1 + time / 50);
        for (const bullet of world.projectiles) {
          if (!bullet.active || !bullet.hostile) continue;
          const bx = bullet.sprite.x + bullet.vx * time - px;
          const by = bullet.sprite.y + bullet.vy * time - py;
          const separation = Math.hypot(bx, by);
          if (separation < config.safety) cost += (config.safety - separation) ** 2 * weight;
        }
        for (const bomb of world.bombs) {
          if (!bomb.active) continue;
          const motion = bomb.warning > time ? 0 : time - Math.max(0, bomb.warning);
          const separation = Math.hypot(bomb.sprite.x + bomb.velocityX * motion - px,
            bomb.sprite.y + bomb.velocityY * motion - py);
          if (separation < 110) cost += (110 - separation) ** 2 * weight;
        }
        for (const enemy of world.enemies) {
          if (!enemy.active) continue;
          const separation = Math.hypot(enemy.sprite.x - px, enemy.sprite.y - py);
          const safe = enemy.radius + CORE_CONFIG.player.collisionRadius + 40;
          if (separation < safe) cost += (safe - separation) ** 2 * weight;
        }
        for (const gate of world.gates) {
          if (!gate.active || gate.disabled || gatePhase(gate.mode, gate.age + time / 60) !== 'active') continue;
          const gateY = gate.body.y + gate.beam.y + CORE_CONFIG.terrain.scrollSpeed * time;
          if (px >= gate.left.x - 25 && px <= gate.right.x + 25 && Math.abs(py - gateY) < 70) {
            cost += 12000 * weight;
          }
        }
      }
      if (cost < best) {
        best = cost;
        this.target.x = x;
        this.target.y = y;
      }
    };

    evaluate(goalX, goalY);
    for (const ox of horizontalOffsets) {
      for (const oy of verticalOffsets) evaluate(player.x + ox, player.y + oy);
    }
    return this.target;
  }
}
