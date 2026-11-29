import levelData from './levels.json' with { type: 'json' };
import { terrainFloorKinds, terrainPropKinds, terrainStructureKinds, type Level } from '../types/game-state.ts';
import { WIDTH } from './rules.ts';
import { enemyFleetKinds, enemyVariantKinds } from '../types/enemy.ts';

function isLevel(value: (typeof levelData)[number]): value is Level {
  return /^#[0-9a-f]{6}$/i.test(value.backgroundColor)
    && enemyFleetKinds.some(fleet => fleet === value.fleet)
    && terrainFloorKinds.some(floor => floor === value.terrain.floor)
    && (value.terrain.decorations === 'clouds'
      ? value.terrain.props.length === 0 && value.terrain.structures.length === 0
      : value.terrain.decorations === 'props' && value.terrain.props.length > 0 && value.terrain.structures.length === 6)
    && value.terrain.props.every(name => terrainPropKinds.some(kind => kind === name))
    && value.terrain.structures.every(name => terrainStructureKinds.some(kind => kind === name))
    && value.waves.every(wave => {
      const variant = 'variant' in wave ? wave.variant : undefined;
      return (wave.kind === 'scout' || wave.kind === 'fighter' || wave.kind === 'turret')
        && (variant === undefined || (value.fleet === 'reactor'
          && enemyVariantKinds.some(kind => kind === variant)
          && wave.kind === (variant === 'dart' ? 'scout' : 'fighter')));
    })
    && value.gates.every((gate, index) =>
      (gate.mode === 'constant' || gate.mode === 'periodic')
      && Number.isFinite(gate.at) && gate.at >= 0 && gate.at < value.duration
      && Number.isFinite(gate.left) && Number.isFinite(gate.right)
      && gate.left >= 32 && gate.right <= WIDTH - 32 && gate.left < gate.right
      && (gate.mode !== 'constant' || gate.right - gate.left + 68 <= WIDTH * 0.6)
      && (index === 0 || gate.at >= (value.gates[index - 1]?.at ?? 0)));
}

export const levels: Level[] = levelData.filter(isLevel);
if (levels.length === 0 || levels.length !== levelData.length || levels.some((level, index) => level.id !== index + 1)) {
  throw new Error('Invalid level data.');
}
