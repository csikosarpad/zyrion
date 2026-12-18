export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function turnTowards(current: number, target: number, maxStep: number): number {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + clamp(delta, -maxStep, maxStep);
}

export function circleContactFraction(x1: number, y1: number, x2: number, y2: number, radius: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const a = dx * dx + dy * dy;
  const c = x1 * x1 + y1 * y1 - radius * radius;
  if (a === 0) return c < 0 ? 1 : 0;
  const b = 2 * (x1 * dx + y1 * dy);
  const discriminant = b * b - 4 * a * c;
  if (discriminant <= 0) return 0;
  const root = Math.sqrt(discriminant);
  return Math.max(0, Math.min(1, (-b + root) / (2 * a)) - Math.max(0, (-b - root) / (2 * a)));
}

// Clip the relative player movement against the beam's expanded AABB.
export function beamContact(
  x1: number, y1: number, x2: number, y2: number, left: number, right: number, halfHeight: number,
): [number, number] | null {
  let entry = 0;
  let exit = 1;
  const axes: [number, number, number, number][] = [
    [x1, x2 - x1, left, right],
    [y1, y2 - y1, -halfHeight, halfHeight],
  ];
  for (const [position, velocity, min, max] of axes) {
    if (velocity === 0) {
      if (position < min || position > max) return null;
    } else {
      const a = (min - position) / velocity;
      const b = (max - position) / velocity;
      entry = Math.max(entry, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (entry > exit) return null;
    }
  }
  return [entry, exit];
}

// Swept collision prevents fast projectiles from skipping small targets.
export function segmentHitsCircle(
  x1: number, y1: number, x2: number, y2: number,
  cx: number, cy: number, radius: number,
): boolean {
  return segmentCircleEntry(x1, y1, x2, y2, cx, cy, radius) !== null;
}

export function segmentCircleEntry(
  x1: number, y1: number, x2: number, y2: number,
  cx: number, cy: number, radius: number,
): number | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  const x = x1 - cx;
  const y = y1 - cy;
  const c = x * x + y * y - radius * radius;
  if (c <= 0) return 0;
  if (lengthSquared === 0) return null;
  const projection = x * dx + y * dy;
  const discriminant = projection * projection - lengthSquared * c;
  if (discriminant < 0) return null;
  const entry = (-projection - Math.sqrt(discriminant)) / lengthSquared;
  return entry >= 0 && entry <= 1 ? entry : null;
}
