import type { WaveOrientation } from '@/types/weapon';

const diagonal = Math.SQRT1_2;
type Direction = readonly [number, number];
export const waveDirections: Record<WaveOrientation, readonly [Direction] | readonly [Direction, Direction]> = {
  side: [[-1, 0], [1, 0]],
  forward: [[-diagonal, -diagonal], [diagonal, -diagonal]],
  straightForward: [[0, -1]],
  backward: [[-diagonal, diagonal], [diagonal, diagonal]],
  straightBackward: [[0, 1]],
  leftForward: [[-diagonal, -diagonal], [diagonal, diagonal]],
  rightForward: [[-diagonal, diagonal], [diagonal, -diagonal]],
};

const directedModes: readonly WaveOrientation[] = [
  'forward', 'straightForward', 'backward', 'straightBackward', 'leftForward', 'rightForward',
];
const allModes: readonly WaveOrientation[] = ['side', ...directedModes];

export function nextWaveOrientation(current: WaveOrientation, includeSide: boolean): WaveOrientation {
  const modes = includeSide ? allModes : directedModes;
  return modes[(modes.indexOf(current) + 1) % modes.length];
}
