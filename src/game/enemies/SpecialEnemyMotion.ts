import { CORE_CONFIG } from '@/game/config/config';
import type { SpecialEnemyKind } from '@/types/enemy';

export type EntrySide = -1 | 1;

export interface SpecialEnemyMotion {
  kind: SpecialEnemyKind;
  side: EntrySide;
  age: number;
  originX: number;
  x: number;
  y: number;
  rotation: number;
}

const { width, height } = CORE_CONFIG.viewport;
const edge = 70;
const raiderSpeed = CORE_CONFIG.enemies.profiles.raider.speed;
const raiderFollowSpeed = 2;
const backstabberStartSpeed = 1.5;
const backstabberAcceleration = 0.04;
const backstabberMaxSpeed = CORE_CONFIG.enemies.profiles.backstabber.speed;
const hookSpeed = CORE_CONFIG.enemies.profiles.hook.speed;
export const hookRadius = 70;
const hookTurnY = height * 2 / 3;
const hookApproach = (hookTurnY + edge) / hookSpeed;
const hookTurn = Math.PI * hookRadius / hookSpeed;
const hookCycle = 2 * (hookApproach + hookTurn);

export function resetSpecialEnemyMotion(
  motion: SpecialEnemyMotion, kind: SpecialEnemyKind, side: EntrySide, x: number, playerY: number,
): void {
  motion.kind = kind;
  motion.side = side;
  motion.age = 0;
  motion.originX = kind === 'hook'
    ? (side === 1 ? edge + (x - edge) / 3 : width - edge - (width - edge - x) / 3) : x;
  motion.x = kind === 'raider' ? (side === 1 ? -x : 2 * width - x) : motion.originX;
  motion.y = kind === 'raider' ? playerY : kind === 'backstabber' ? height + edge : -edge;
  motion.rotation = kind === 'raider' ? -side * Math.PI / 2 : kind === 'backstabber' ? Math.PI : 0;
}

export function updateSpecialEnemyMotion(motion: SpecialEnemyMotion, dt: number, playerY: number): void {
  motion.age += dt;
  if (motion.kind === 'raider') {
    motion.x += motion.side * raiderSpeed * dt;
    const difference = playerY - motion.y;
    motion.y += Math.max(-raiderFollowSpeed * dt, Math.min(raiderFollowSpeed * dt, difference));
    return;
  }
  if (motion.kind === 'backstabber') {
    const accelerationTime = (backstabberMaxSpeed - backstabberStartSpeed) / backstabberAcceleration;
    const accelerating = Math.min(motion.age, accelerationTime);
    const distance = backstabberStartSpeed * accelerating
      + backstabberAcceleration * accelerating * accelerating / 2
      + backstabberMaxSpeed * Math.max(0, motion.age - accelerationTime);
    motion.y = height + edge - distance;
    return;
  }
  const phase = motion.age % hookCycle;
  if (phase <= hookApproach) {
    motion.x = motion.originX;
    motion.y = -edge + phase * hookSpeed;
    motion.rotation = 0;
  } else if (phase < hookApproach + hookTurn) {
    const angle = (phase - hookApproach) * hookSpeed / hookRadius;
    motion.x = motion.originX + motion.side * hookRadius * (1 - Math.cos(angle));
    motion.y = hookTurnY + hookRadius * Math.sin(angle);
    motion.rotation = -motion.side * angle;
  } else if (phase < 2 * hookApproach + hookTurn) {
    motion.x = motion.originX + motion.side * hookRadius * 2;
    motion.y = hookTurnY - (phase - hookApproach - hookTurn) * hookSpeed;
    motion.rotation = Math.PI;
  } else {
    const angle = (phase - 2 * hookApproach - hookTurn) * hookSpeed / hookRadius;
    motion.x = motion.originX + motion.side * hookRadius * (1 + Math.cos(angle));
    motion.y = -edge - hookRadius * Math.sin(angle);
    motion.rotation = -motion.side * (Math.PI + angle);
  }
}

export function specialEnemyEscaped(motion: SpecialEnemyMotion): boolean {
  if (motion.kind === 'raider') return motion.side === 1 ? motion.x > width + edge : motion.x < -edge;
  if (motion.kind === 'hook') return false;
  return motion.y < -edge;
}

export function specialEnemyCanFire(motion: SpecialEnemyMotion, playerX: number, playerY: number): boolean {
  if (motion.kind === 'raider') return motion.x >= 0 && motion.x <= width;
  if (motion.kind === 'backstabber') return Math.hypot(motion.x - playerX, motion.y - playerY) <= 250;
  const phase = motion.age % hookCycle;
  return phase > hookApproach + hookTurn && phase < 2 * hookApproach + hookTurn;
}
