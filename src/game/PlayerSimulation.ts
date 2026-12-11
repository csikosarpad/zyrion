import type { DefenseState, Progress } from '@/types/game-state';
import { applyDefenseDamage, clamp, playerDefenseFor, HEIGHT, PLAYER_POINTER_SPEED, PLAYER_SPEED, WIDTH } from '@/game/rules';
import { CORE_CONFIG } from '@/game/config/config';

export interface PlayerPosition {
  x: number;
  y: number;
}

export interface PlayerMovementInput {
  demo: boolean;
  pointer: PlayerPosition | null;
  horizontal: number;
  vertical: number;
}

export interface PlayerDamageResult {
  shieldHit: boolean;
  lethal: boolean;
}

export class PlayerSimulation {
  readonly defense: DefenseState;
  private primaryCooldown = 0;
  private _secondaryCooldown = 0;
  private shieldCooldown = 0;
  private _invulnerability = 0;

  constructor(progress: Progress) {
    this.defense = playerDefenseFor(progress);
  }

  get secondaryCooldown(): number { return this._secondaryCooldown; }
  get invulnerability(): number { return this._invulnerability; }
  get primaryReady(): boolean { return this.primaryCooldown <= 0; }
  get secondaryReady(): boolean { return this._secondaryCooldown === 0; }

  move(position: PlayerPosition, deltaTime: number, elapsed: number, input: PlayerMovementInput): void {
    if (input.demo || input.pointer) {
      const targetX = input.demo ? WIDTH / 2 + Math.sin(elapsed * 0.8) * (WIDTH * 0.32) : input.pointer!.x;
      const targetY = input.demo ? HEIGHT - 220 + Math.sin(elapsed * 0.45) * 90 : input.pointer!.y;
      const dx = targetX - position.x;
      const dy = targetY - position.y;
      const length = Math.hypot(dx, dy);
      const distance = Math.min(length, PLAYER_POINTER_SPEED * deltaTime);
      if (length > 0) {
        position.x += dx / length * distance;
        position.y += dy / length * distance;
      }
    } else {
      const length = Math.hypot(input.horizontal, input.vertical) || 1;
      position.x += input.horizontal / length * PLAYER_SPEED * deltaTime;
      position.y += input.vertical / length * PLAYER_SPEED * deltaTime;
    }
    position.x = clamp(position.x, CORE_CONFIG.player.movement.left,
      WIDTH - CORE_CONFIG.player.movement.rightInset);
    position.y = clamp(position.y, CORE_CONFIG.player.movement.top,
      HEIGHT - CORE_CONFIG.player.movement.bottomInset);
  }

  advanceDefenses(deltaTime: number, generator: number): void {
    this._invulnerability = Math.max(0, this._invulnerability - deltaTime);
    this.shieldCooldown = Math.max(0, this.shieldCooldown - deltaTime);
    if (this.shieldCooldown === 0) {
      this.defense.shield = Math.min(this.defense.maxShield,
        this.defense.shield + deltaTime * (CORE_CONFIG.player.shieldRegenerationBase
          + generator * CORE_CONFIG.player.shieldRegenerationPerGenerator));
    }
  }

  advanceWeaponCooldowns(deltaTime: number): void {
    this.primaryCooldown -= deltaTime;
    this._secondaryCooldown = Math.max(0, this._secondaryCooldown - deltaTime);
  }

  startPrimaryCooldown(cooldown: number): void {
    this.primaryCooldown = cooldown;
  }

  startSecondaryCooldown(cooldown: number): void {
    this._secondaryCooldown = cooldown;
  }

  damage(damage: number, continuous: boolean): PlayerDamageResult | null {
    if (!continuous && this._invulnerability > 0) return null;
    const shieldHit = this.defense.shield > 0;
    applyDefenseDamage(this.defense, damage);
    this.shieldCooldown = CORE_CONFIG.player.shieldCooldown;
    if (!continuous) this._invulnerability = CORE_CONFIG.player.projectileInvulnerability;
    return { shieldHit, lethal: this.defense.health <= 0 };
  }
}
