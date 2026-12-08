import { Assets, Spritesheet, type SpritesheetData, type Texture } from 'pixi.js';
import coreData from '@/assets/sprites/player-core.json';
import terrainCombatData from '@/assets/sprites/terrain-combat.json';
import terrainPropsData from '@/assets/sprites/terrain-props.json';
import neonFleetData from '@/assets/sprites/neon-forge-fleet.json';
import neonFleetLightData from '@/assets/sprites/neon-forge-fleet-light.json';
import crystalFleetData from '@/assets/sprites/crystal-rift-fleet.json';
import crystalFleetLightData from '@/assets/sprites/crystal-rift-fleet-light.json';
import magmaFleetData from '@/assets/sprites/magma-core-fleet.json';
import magmaFleetLightData from '@/assets/sprites/magma-core-fleet-light.json';
import antarcticFleetData from '@/assets/sprites/antarctic-fleet.json';
import antarcticFleetLightData from '@/assets/sprites/antarctic-fleet-light.json';
import industrialFloorData from '@/assets/sprites/neon-forge-floor.json';
import crystallineFloorData from '@/assets/sprites/crystal-rift-floor.json';
import volcanicFloorData from '@/assets/sprites/magma-core-floor.json';
import antarcticFloorData from '@/assets/sprites/antarctic-floor.json';
import antarcticTerrainData from '@/assets/sprites/antarctic-terrain.json';
import cloudData from '@/assets/sprites/terrain-clouds-sprites-01.json';
import shipExplosionData from '@/assets/sprites/ship_explosion_sprite_01.json';
import electricExplosionData from '@/assets/sprites/ship_explosion_sprite_02.json';
import terrainExplosionData from '@/assets/sprites/terrain_explosion_sprite_01.json';
import cannonWreckData from '@/assets/sprites/destroyed_cannon_01.json';
import destroySpriteData from '@/assets/sprites/destroy-sprite.json';
import combatWeaponData from '@/assets/sprites/combat-weapon.json';
import coreUrl from '@/assets/sprites/player-core.png?url';
import terrainCombatUrl from '@/assets/sprites/terrain-combat.png?url';
import terrainPropsUrl from '@/assets/sprites/terrain-props.png?url';
import neonFleetUrl from '@/assets/sprites/neon-forge-fleet.png?url';
import neonFleetLightUrl from '@/assets/sprites/neon-forge-fleet-light.png?url';
import crystalFleetUrl from '@/assets/sprites/crystal-rift-fleet.png?url';
import crystalFleetLightUrl from '@/assets/sprites/crystal-rift-fleet-light.png?url';
import magmaFleetUrl from '@/assets/sprites/magma-core-fleet.png?url';
import magmaFleetLightUrl from '@/assets/sprites/magma-core-fleet-light.png?url';
import antarcticFleetUrl from '@/assets/sprites/antarctic-fleet.png?url';
import antarcticFleetLightUrl from '@/assets/sprites/antarctic-fleet-light.png?url';
import industrialFloorUrl from '@/assets/sprites/neon-forge-floor.png?url';
import crystallineFloorUrl from '@/assets/sprites/crystal-rift-floor.png?url';
import volcanicFloorUrl from '@/assets/sprites/magma-core-floor.png?url';
import antarcticFloorUrl from '@/assets/sprites/antarctic-floor.png?url';
import antarcticTerrainUrl from '@/assets/sprites/antarctic-terrain.png?url';
import cloudUrl from '@/assets/sprites/terrain-clouds-sprites-01.png?url';
import shipExplosionUrl from '@/assets/sprites/ship_explosion_sprite_01.png?url';
import electricExplosionUrl from '@/assets/sprites/ship_explosion_sprite_02.png?url';
import terrainExplosionUrl from '@/assets/sprites/terrain_explosion_sprite_01.png?url';
import cannonWreckUrl from '@/assets/sprites/destroyed_cannon_01.png?url';
import destroySpriteUrl from '@/assets/sprites/destroy-sprite.png?url';
import combatWeaponUrl from '@/assets/sprites/combat-weapon.png?url';
import type {
  ExplosionKind, Level, TerrainFloorKind, TerrainPropKind, TerrainStructureKind,
} from '@/types/game-state';
import type { PrimaryWeaponKind } from '@/types/weapon';

export interface TerrainProp { body: Texture; light: Texture }

interface FleetSprites {
  scout: Texture;
  fighter: Texture;
  heavy: Texture;
  bomber: Texture;
  boss: Texture;
  turret: Texture;
  turretHead: Texture;
  turretLight: Texture;
  turretMuzzle: number;
  lights: Partial<Record<'scout' | 'fighter' | 'heavy' | 'bomber' | 'boss' | 'turret', Texture>>;
}

export class SpriteAssetError extends Error {
  constructor(cause: unknown) {
    super('Sprite assets could not be loaded.', { cause });
    this.name = 'SpriteAssetError';
  }
}

function frame(sheet: Spritesheet, name: string): Texture {
  const texture = sheet.textures[name];
  if (!texture) throw new Error(`Missing sprite frame: ${name}`);
  return texture;
}

// Weapon-specific MK.3 nose cannons; missing variants fall back to the neutral barrel.
function noseCannons(core: Spritesheet): Record<PrimaryWeaponKind, Texture> {
  const fallback = frame(core, 'nose_cannon');
  return {
    plasma: core.textures['nose_plasma'] ?? fallback,
    kinetic: core.textures['nose_kinetic'] ?? fallback,
    laser: core.textures['nose_laser'] ?? fallback,
  };
}

function wingCannons(core: Spritesheet): Record<PrimaryWeaponKind, { left: Texture; right: Texture }> {
  return {
    plasma: { left: frame(core, 'wing_plasma_left'), right: frame(core, 'wing_plasma_right') },
    kinetic: { left: frame(core, 'wing_kinetic_left'), right: frame(core, 'wing_kinetic_right') },
    laser: { left: frame(core, 'wing_laser_left'), right: frame(core, 'wing_laser_right') },
  };
}

function prop(sheet: Spritesheet, name: string): TerrainProp {
  return { body: frame(sheet, name), light: frame(sheet, `${name}_light`) };
}

function explosionFrames(sheet: Spritesheet): readonly Texture[] {
  const frames = sheet.animations.explosion;
  if (frames?.length !== 16) throw new Error('Missing explosion animation frames.');
  return frames;
}

function required<T>(value: T | null | undefined, name: string): T {
  if (value == null) throw new Error(`Missing required sprite asset: ${name}`);
  return value;
}

class SheetOwner {
  private disposed = false;

  constructor(protected readonly sheets: Spritesheet[]) {}

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const sheet of new Set(this.sheets)) sheet.destroy(false);
  }
}

export class HangarSpriteAssets extends SheetOwner {
  readonly player: Texture;
  readonly paint: Texture;
  readonly noseCannons: Record<PrimaryWeaponKind, Texture>;
  readonly wingCannons: Record<PrimaryWeaponKind, { left: Texture; right: Texture }>;

  constructor(core: Spritesheet) {
    super([core]);
    this.player = frame(core, 'player');
    this.paint = frame(core, 'player_light');
    this.noseCannons = noseCannons(core);
    this.wingCannons = wingCannons(core);
  }
}

export class SpriteAssets extends SheetOwner {
  readonly player: Texture;
  readonly paint: Texture;
  readonly noseCannons: Record<PrimaryWeaponKind, Texture>;
  readonly wingCannons: Record<PrimaryWeaponKind, { left: Texture; right: Texture }>;
  readonly turret: Texture;
  readonly turretHead: Texture;
  readonly turretLight: Texture;
  readonly gate: { left: Texture; right: Texture; beam: Texture };
  readonly wrecks: {
    gateLeft: Texture;
    gateRight: Texture;
    cannon: Texture;
    crystal: Texture;
    reactor: Texture;
  };
  readonly props: Partial<Record<TerrainPropKind, TerrainProp>>;
  readonly structures: Partial<Record<TerrainStructureKind, TerrainProp>>;
  readonly fleet: FleetSprites;
  readonly floor: Texture;
  readonly clouds: { low: readonly Texture[]; high: readonly Texture[] } | null;
  readonly explosions: Partial<Record<ExplosionKind, readonly Texture[]>>;
  readonly bomberBomb: Texture | null;

  constructor(
    level: Level,
    core: Spritesheet,
    assets: {
      terrainProps: Spritesheet | null;
      terrainCombat: Spritesheet;
      neonFleet: Spritesheet | null;
      neonFleetLight: Spritesheet | null;
      crystalFleet: Spritesheet | null;
      crystalFleetLight: Spritesheet | null;
      magmaFleet: Spritesheet | null;
      magmaFleetLight: Spritesheet | null;
      antarcticFleet: Spritesheet | null;
      antarcticFleetLight: Spritesheet | null;
      antarcticTerrain: Spritesheet | null;
      floor: Spritesheet;
      clouds: Spritesheet | null;
      shipExplosion: Spritesheet;
      electricExplosion: Spritesheet;
      terrainExplosion: Spritesheet;
      cannonWrecks: Spritesheet;
      destroySprites: Spritesheet;
      combatWeapon: Spritesheet | null;
    },
  ) {
    super([
      core, assets.terrainCombat, assets.floor, assets.shipExplosion, assets.electricExplosion,
      assets.terrainExplosion, assets.cannonWrecks, assets.destroySprites,
      ...([assets.terrainProps, assets.neonFleet, assets.neonFleetLight, assets.crystalFleet,
        assets.crystalFleetLight, assets.magmaFleet, assets.magmaFleetLight, assets.antarcticFleet,
        assets.antarcticFleetLight, assets.antarcticTerrain, assets.clouds, assets.combatWeapon]
        .filter((sheet): sheet is Spritesheet => sheet !== null)),
    ]);
    this.player = frame(core, 'player');
    this.paint = frame(core, 'player_light');
    this.noseCannons = noseCannons(core);
    this.wingCannons = wingCannons(core);
    this.turret = frame(assets.terrainCombat, 'platform');
    this.turretHead = frame(assets.terrainCombat, 'turret_head');
    this.turretLight = frame(assets.terrainCombat, 'platform_light');
    this.floor = frame(assets.floor, 'floor');
    this.bomberBomb = assets.combatWeapon
      ? frame(assets.combatWeapon, level.fleet === 'reactor' ? 'magma_bomb' : 'bomber_bomb')
      : null;
    this.gate = {
      left: frame(assets.terrainCombat, 'gate_left'),
      right: frame(assets.terrainCombat, 'gate_right'),
      beam: frame(assets.terrainCombat, 'gate_beam'),
    };
    this.wrecks = {
      gateLeft: frame(assets.terrainCombat, 'gate_wreck_left'),
      gateRight: frame(assets.terrainCombat, 'gate_wreck_right'),
      cannon: frame(assets.cannonWrecks, 'cannon_wreck'),
      crystal: frame(assets.destroySprites, 'crystal_rift_turret_wreck'),
      reactor: frame(assets.destroySprites, 'reactor_turret_wreck'),
    };
    this.clouds = assets.clouds ? {
      low: [frame(assets.clouds, 'fog_dense'), frame(assets.clouds, 'fog_curl')],
      high: [frame(assets.clouds, 'cloud_wisp'), frame(assets.clouds, 'cloud_small')],
    } : null;
    this.explosions = {
      ship: explosionFrames(assets.shipExplosion),
      electric: explosionFrames(assets.electricExplosion),
      terrain: explosionFrames(assets.terrainExplosion),
    };
    this.props = {};
    for (const kind of level.terrain.props) {
      if (level.terrain.floor === 'antarctic') {
        this.props[kind] = prop(required(assets.antarcticTerrain, 'Antarctic terrain'), kind);
      } else if (['crate_small', 'crate_medium', 'crate_stack', 'crate_large', 'generator', 'radar_left'].includes(kind)) {
        this.props[kind] = prop(required(assets.terrainProps, `${kind} atlas`), kind);
      } else if (['bunker', 'platform'].includes(kind)) {
        this.props[kind] = prop(assets.terrainCombat, kind);
      } else {
        this.props[kind] = prop(required(assets.terrainProps, `${kind} atlas`), kind);
      }
    }
    this.structures = {};
    for (const kind of level.terrain.structures) {
      const structureSheet = level.terrain.floor === 'antarctic'
        ? required(assets.antarcticTerrain, 'Antarctic terrain')
        : assets.terrainCombat;
      this.structures[kind] = prop(
        structureSheet,
        level.terrain.floor === 'antarctic'
          ? kind === 'ventRound' ? 'vent_round'
            : kind === 'ventSquare' ? 'vent_square' : kind
          : kind === 'panel' ? 'dock_panel'
          : kind === 'ventSquare' ? 'vent_square'
            : kind === 'ventRound' ? 'vent_round'
              : kind === 'arrows' ? 'arrow_cyan'
                : kind,
      );
    }
    if (level.fleet === 'harbor') {
      const fleet = required(assets.neonFleet, 'Neon Forge fleet');
      const lights = assets.neonFleetLight;
      this.fleet = {
        scout: frame(fleet, 'scout'),
        fighter: frame(fleet, 'fighter'),
        heavy: frame(fleet, 'heavy'),
        bomber: frame(fleet, 'bomber'),
        boss: frame(fleet, 'neon_forge_boss'),
        turret: frame(assets.terrainCombat, 'platform'),
        turretHead: frame(fleet, 'turret_head'),
        turretLight: lights ? frame(lights, 'turret_head_light') : this.turretLight,
        turretMuzzle: 32,
        lights: lights ? {
          scout: frame(lights, 'scout_light'),
          fighter: frame(lights, 'fighter_light'),
          heavy: frame(lights, 'heavy_light'),
          bomber: frame(lights, 'bomber_light'),
          boss: frame(lights, 'neon_forge_boss_light'),
          turret: frame(lights, 'turret_head_light'),
        } : {},
      };
    } else if (level.fleet === 'fortress') {
      const fleet = required(assets.crystalFleet, 'Crystal Rift fleet');
      const lights = assets.crystalFleetLight;
      this.fleet = {
        scout: frame(fleet, 'scout'),
        fighter: frame(fleet, 'fighter'),
        heavy: frame(fleet, 'heavy'),
        bomber: frame(fleet, 'bomber'),
        boss: frame(fleet, 'crystal_rift_boss'),
        turret: frame(assets.terrainCombat, 'platform'),
        turretHead: frame(fleet, 'turret_head'),
        turretLight: lights ? frame(lights, 'turret_head_light') : this.turretLight,
        turretMuzzle: 52,
        lights: lights ? {
          scout: frame(lights, 'scout_light'),
          fighter: frame(lights, 'fighter_light'),
          heavy: frame(lights, 'heavy_light'),
          bomber: frame(lights, 'bomber_light'),
          boss: frame(lights, 'crystal_rift_boss_light'),
          turret: frame(lights, 'turret_head_light'),
        } : {},
      };
    } else if (level.fleet === 'reactor') {
      const fleet = required(assets.magmaFleet, 'Magma Core fleet');
      const lights = assets.magmaFleetLight;
      this.fleet = {
        scout: frame(fleet, 'scout'),
        fighter: frame(fleet, 'fighter'),
        heavy: frame(fleet, 'heavy'),
        bomber: frame(fleet, 'bomber'),
        boss: frame(fleet, 'magma_core_boss'),
        turret: this.turret,
        turretHead: frame(fleet, 'turret_head'),
        turretLight: lights ? frame(lights, 'turret_head_light') : this.turretLight,
        turretMuzzle: 52,
        lights: lights ? {
          scout: frame(lights, 'scout_light'),
          fighter: frame(lights, 'fighter_light'),
          heavy: frame(lights, 'heavy_light'),
          bomber: frame(lights, 'bomber_light'),
          boss: frame(lights, 'magma_core_boss_light'),
          turret: frame(lights, 'turret_head_light'),
        } : {},
      };
    } else {
      const fleet = required(assets.antarcticFleet, 'Antarctic fleet');
      const lights = assets.antarcticFleetLight;
      this.fleet = {
        scout: frame(fleet, 'scout'),
        fighter: frame(fleet, 'fighter'),
        heavy: frame(fleet, 'heavy'),
        bomber: frame(fleet, 'bomber'),
        boss: frame(fleet, 'antarctic_boss'),
        turret: this.turret,
        turretHead: frame(fleet, 'turret_head'),
        turretLight: lights ? frame(lights, 'turret_head_light') : this.turretLight,
        turretMuzzle: 52,
        lights: lights ? {
          scout: frame(lights, 'scout_light'),
          fighter: frame(lights, 'fighter_light'),
          heavy: frame(lights, 'heavy_light'),
          bomber: frame(lights, 'bomber_light'),
          boss: frame(lights, 'antarctic_boss_light'),
          turret: frame(lights, 'turret_head_light'),
        } : {},
      };
    }
  }

}

interface LoadedSheets {
  sheets: Spritesheet[];
  load(url: string, data: SpritesheetData): Promise<Spritesheet>;
  fail(error: unknown): never;
}

function sheetLoader(): LoadedSheets {
  const sheets: Spritesheet[] = [];
  const load = async (url: string, data: SpritesheetData): Promise<Spritesheet> => {
    const texture = await Assets.load<Texture>(url);
    const sheet = new Spritesheet({ texture, data });
    sheets.push(sheet);
    await sheet.parse();
    return sheet;
  };
  const fail = (error: unknown): never => {
    for (const sheet of sheets) sheet.destroy(false);
    throw new SpriteAssetError(error);
  };
  return { sheets, load, fail };
}

const floors: Record<TerrainFloorKind, { url: string; data: SpritesheetData }> = {
  industrial: { url: industrialFloorUrl, data: industrialFloorData },
  crystalline: { url: crystallineFloorUrl, data: crystallineFloorData },
  volcanic: { url: volcanicFloorUrl, data: volcanicFloorData },
  antarctic: { url: antarcticFloorUrl, data: antarcticFloorData },
};

export async function loadHangarSpriteAssets(): Promise<HangarSpriteAssets> {
  const loader = sheetLoader();
  try {
    const core = await loader.load(coreUrl, coreData);
    return new HangarSpriteAssets(core);
  } catch (error) {
    return loader.fail(error);
  }
}

export async function loadSpriteAssets(level: Level): Promise<SpriteAssets> {
  const loader = sheetLoader();
  try {
    const core = await loader.load(coreUrl, coreData);
    const needsTerrainProps = level.terrain.floor !== 'antarctic'
      && level.terrain.props.some(kind => kind !== 'bunker' && kind !== 'platform');
    const terrainProps = needsTerrainProps ? await loader.load(terrainPropsUrl, terrainPropsData) : null;
    const antarcticTerrain = level.terrain.floor === 'antarctic'
      ? await loader.load(antarcticTerrainUrl, antarcticTerrainData) : null;
    const terrainCombat = await loader.load(terrainCombatUrl, terrainCombatData);
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const loadFleetLights = (level.fleet === 'harbor' || level.fleet === 'fortress'
      || level.fleet === 'reactor' || level.fleet === 'antarctic')
      && (memory === undefined || memory >= 4);
    const neonFleet = level.fleet === 'harbor' ? await loader.load(neonFleetUrl, neonFleetData) : null;
    const neonFleetLight = loadFleetLights && level.fleet === 'harbor'
      ? await loader.load(neonFleetLightUrl, neonFleetLightData) : null;
    const crystalFleet = level.fleet === 'fortress' ? await loader.load(crystalFleetUrl, crystalFleetData) : null;
    const crystalFleetLight = loadFleetLights && level.fleet === 'fortress'
      ? await loader.load(crystalFleetLightUrl, crystalFleetLightData) : null;
    const magmaFleet = level.fleet === 'reactor' ? await loader.load(magmaFleetUrl, magmaFleetData) : null;
    const magmaFleetLight = loadFleetLights && level.fleet === 'reactor'
      ? await loader.load(magmaFleetLightUrl, magmaFleetLightData) : null;
    const antarcticFleet = level.fleet === 'antarctic'
      ? await loader.load(antarcticFleetUrl, antarcticFleetData) : null;
    const antarcticFleetLight = loadFleetLights && level.fleet === 'antarctic'
      ? await loader.load(antarcticFleetLightUrl, antarcticFleetLightData) : null;
    const floorDefinition = floors[level.terrain.floor];
    const floor = await loader.load(floorDefinition.url, floorDefinition.data);
    const clouds = level.terrain.decorations === 'clouds' ? await loader.load(cloudUrl, cloudData) : null;
    const shipExplosion = await loader.load(shipExplosionUrl, shipExplosionData);
    const electricExplosion = await loader.load(electricExplosionUrl, electricExplosionData);
    const terrainExplosion = await loader.load(terrainExplosionUrl, terrainExplosionData);
    const cannonWrecks = await loader.load(cannonWreckUrl, cannonWreckData);
    const destroySprites = await loader.load(destroySpriteUrl, destroySpriteData);
    const combatWeapon = level.waves.some(wave => wave.kind === 'bomber')
      ? await loader.load(combatWeaponUrl, combatWeaponData) : null;
    return new SpriteAssets(level, core, {
      terrainProps, terrainCombat, neonFleet, neonFleetLight, crystalFleet, crystalFleetLight,
      magmaFleet, magmaFleetLight, antarcticFleet, antarcticFleetLight, antarcticTerrain,
      floor, clouds, shipExplosion, electricExplosion, terrainExplosion, cannonWrecks,
      destroySprites, combatWeapon,
    });
  } catch (error) {
    return loader.fail(error);
  }
}
