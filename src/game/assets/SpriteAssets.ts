import { Assets, Spritesheet, type SpritesheetData, type Texture } from 'pixi.js';
import coreData from '@/assets/sprites/player-core.json';
import mainFleetData from '@/assets/sprites/main-fleet.json';
import mainGroundData from '@/assets/sprites/main-ground.json';
import terrainCombatData from '@/assets/sprites/terrain-combat.json';
import terrainPropsData from '@/assets/sprites/terrain-props.json';
import bossFleet01Data from '@/assets/sprites/boss-fleet-01.json';
import bossFleet02Data from '@/assets/sprites/boss-fleet-02.json';
import industrialFloorData from '@/assets/sprites/neon-forge-floor.json';
import crystallineFloorData from '@/assets/sprites/crystal-rift-floor.json';
import volcanicFloorData from '@/assets/sprites/magma-core-floor.json';
import antarcticFloorData from '@/assets/sprites/antarctic-floor.json';
import antarcticTerrainData from '@/assets/sprites/antarctic-terrain.json';
import cloudData from '@/assets/sprites/terrain-clouds-sprites-01.json';
import shipExplosionData from '@/assets/sprites/ship_explosion_sprite_01.json';
import electricExplosionData from '@/assets/sprites/ship_explosion_sprite_02.json';
import terrainExplosionData from '@/assets/sprites/terrain_explosion_sprite_01.json';
import combatWeaponData from '@/assets/sprites/combat-weapon.json';
import packagesData from '@/assets/sprites/packages.json';
import specialFleetData from '@/assets/sprites/raider-special-fleet.json';
import coreUrl from '@/assets/sprites/player-core.png?url';
import mainFleetUrl from '@/assets/sprites/main-fleet.png?url';
import mainGroundUrl from '@/assets/sprites/main-ground.png?url';
import terrainCombatUrl from '@/assets/sprites/terrain-combat.png?url';
import terrainPropsUrl from '@/assets/sprites/terrain-props.png?url';
import bossFleet01Url from '@/assets/sprites/boss-fleet-01.png?url';
import bossFleet02Url from '@/assets/sprites/boss-fleet-02.png?url';
import industrialFloorUrl from '@/assets/sprites/neon-forge-floor.png?url';
import crystallineFloorUrl from '@/assets/sprites/crystal-rift-floor.png?url';
import volcanicFloorUrl from '@/assets/sprites/magma-core-floor.png?url';
import antarcticFloorUrl from '@/assets/sprites/antarctic-floor.png?url';
import antarcticTerrainUrl from '@/assets/sprites/antarctic-terrain.png?url';
import cloudUrl from '@/assets/sprites/terrain-clouds-sprites-01.png?url';
import shipExplosionUrl from '@/assets/sprites/ship_explosion_sprite_01.png?url';
import electricExplosionUrl from '@/assets/sprites/ship_explosion_sprite_02.png?url';
import terrainExplosionUrl from '@/assets/sprites/terrain_explosion_sprite_01.png?url';
import combatWeaponUrl from '@/assets/sprites/combat-weapon.png?url';
import packagesUrl from '@/assets/sprites/packages.png?url';
import specialFleetUrl from '@/assets/sprites/raider-special-fleet.png?url';
import type {
  ExplosionKind, Level, PickupKind, TerrainFloorKind, TerrainPropKind, TerrainStructureKind,
} from '@/types/game-state';
import type { PrimaryWeaponKind } from '@/types/weapon';
import { isSpecialEnemyKind, type EnemyFleet } from '@/types/enemy';
import { SharedSheetOwner } from '@/game/assets/AssetLifecycle';

export interface TerrainProp { body: Texture; light: Texture }
export interface PaintedSprite { body: Texture; mask: Texture }

const bossAtlases: Record<EnemyFleet, { url: string; data: SpritesheetData; name: string }> = {
  harbor: { url: bossFleet01Url, data: bossFleet01Data, name: 'neon_forge_boss' },
  fortress: { url: bossFleet01Url, data: bossFleet01Data, name: 'crystal_rift_boss' },
  reactor: { url: bossFleet02Url, data: bossFleet02Data, name: 'magma_core_boss' },
  antarctic: { url: bossFleet02Url, data: bossFleet02Data, name: 'antarctic_boss' },
};

interface FleetSprites {
  scout: Texture;
  fighter: Texture;
  heavy: Texture;
  bomber: Texture;
  boss: Texture;
  turret: Texture;
  turretHead: Texture;
  turretHeadMask: Texture;
  masks: Record<'scout' | 'fighter' | 'heavy' | 'bomber' | 'turret', Texture>;
  bossLight: Texture | undefined;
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

function painted(sheet: Spritesheet, name: string): PaintedSprite {
  return { body: frame(sheet, name), mask: frame(sheet, `${name}_mask`) };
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

export class HangarSpriteAssets extends SharedSheetOwner<Spritesheet> {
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

export class SpriteAssets extends SharedSheetOwner<Spritesheet> {
  readonly player: Texture;
  readonly paint: Texture;
  readonly noseCannons: Record<PrimaryWeaponKind, Texture>;
  readonly wingCannons: Record<PrimaryWeaponKind, { left: Texture; right: Texture }>;
  readonly gate: { left: PaintedSprite; right: PaintedSprite; beam: Texture };
  readonly wrecks: {
    gateLeft: PaintedSprite;
    gateRight: PaintedSprite;
    cannon: PaintedSprite;
  };
  readonly props: Partial<Record<TerrainPropKind, TerrainProp>>;
  readonly structures: Partial<Record<TerrainStructureKind, TerrainProp>>;
  readonly fleet: FleetSprites;
  readonly specialFleet: Record<'raider' | 'backstabber' | 'hook', Texture> | null;
  readonly floor: Texture;
  readonly clouds: { low: readonly Texture[]; high: readonly Texture[] } | null;
  readonly explosions: Partial<Record<ExplosionKind, readonly Texture[]>>;
  readonly bomberBomb: Texture | null;
  readonly pickups: Record<PickupKind, Texture>;

  constructor(
    level: Level,
    core: Spritesheet,
    assets: {
      terrainProps: Spritesheet | null;
      terrainCombat: Spritesheet;
      mainFleet: Spritesheet;
      mainGround: Spritesheet;
      bossFleet: Spritesheet;
      bossLightEnabled: boolean;
      antarcticTerrain: Spritesheet | null;
      floor: Spritesheet;
      clouds: Spritesheet | null;
      shipExplosion: Spritesheet;
      electricExplosion: Spritesheet;
      terrainExplosion: Spritesheet;
      combatWeapon: Spritesheet | null;
      packages: Spritesheet;
      specialFleet: Spritesheet | null;
    },
  ) {
    super([
      core, assets.terrainCombat, assets.mainFleet, assets.mainGround, assets.bossFleet, assets.floor, assets.shipExplosion, assets.electricExplosion,
      assets.terrainExplosion,
      ...([assets.terrainProps, assets.antarcticTerrain, assets.clouds, assets.combatWeapon, assets.specialFleet]
        .filter((sheet): sheet is Spritesheet => sheet !== null)),
      assets.packages,
    ]);
    this.player = frame(core, 'player');
    this.paint = frame(core, 'player_light');
    this.noseCannons = noseCannons(core);
    this.wingCannons = wingCannons(core);
    this.floor = frame(assets.floor, 'floor');
    this.bomberBomb = assets.combatWeapon
      ? frame(assets.combatWeapon, level.fleet === 'reactor' ? 'magma_bomb' : 'bomber_bomb')
      : null;
    this.pickups = {
      energy: frame(assets.packages, 'energy'),
      shield: frame(assets.packages, 'shield'),
    };
    this.gate = {
      left: painted(assets.mainGround, 'gate_left'),
      right: painted(assets.mainGround, 'gate_right'),
      beam: frame(assets.terrainCombat, 'gate_beam'),
    };
    this.wrecks = {
      gateLeft: painted(assets.mainGround, 'gate_wreck_left'),
      gateRight: painted(assets.mainGround, 'gate_wreck_right'),
      cannon: painted(assets.mainGround, 'cannon_wreck'),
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
    const bossName = bossAtlases[level.fleet].name;
    this.fleet = {
      scout: frame(assets.mainFleet, 'scout'),
      fighter: frame(assets.mainFleet, 'fighter'),
      heavy: frame(assets.mainFleet, 'heavy'),
      bomber: frame(assets.mainFleet, 'bomber'),
      boss: frame(assets.bossFleet, bossName),
      turret: frame(assets.mainGround, 'platform'),
      turretHead: frame(assets.mainFleet, 'turret_head'),
      turretHeadMask: frame(assets.mainFleet, 'turret_head_mask'),
      masks: {
        scout: frame(assets.mainFleet, 'scout_mask'),
        fighter: frame(assets.mainFleet, 'fighter_mask'),
        heavy: frame(assets.mainFleet, 'heavy_mask'),
        bomber: frame(assets.mainFleet, 'bomber_mask'),
        turret: frame(assets.mainGround, 'platform_mask'),
      },
      bossLight: assets.bossLightEnabled ? frame(assets.bossFleet, `${bossName}_light`) : undefined,
    };
    this.specialFleet = assets.specialFleet ? {
      raider: frame(assets.specialFleet, 'raider'),
      backstabber: frame(assets.specialFleet, 'backstabber'),
      hook: frame(assets.specialFleet, 'hook'),
    } : null;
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
    const mainFleet = await loader.load(mainFleetUrl, mainFleetData);
    const mainGround = await loader.load(mainGroundUrl, mainGroundData);
    const needsTerrainProps = level.terrain.floor !== 'antarctic'
      && level.terrain.props.some(kind => kind !== 'bunker' && kind !== 'platform');
    const terrainProps = needsTerrainProps ? await loader.load(terrainPropsUrl, terrainPropsData) : null;
    const antarcticTerrain = level.terrain.floor === 'antarctic'
      ? await loader.load(antarcticTerrainUrl, antarcticTerrainData) : null;
    const terrainCombat = await loader.load(terrainCombatUrl, terrainCombatData);
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const bossLightEnabled = memory === undefined || memory >= 4;
    const bossDefinition = bossAtlases[level.fleet];
    const bossFleet = await loader.load(bossDefinition.url, bossDefinition.data);
    const floorDefinition = floors[level.terrain.floor];
    const floor = await loader.load(floorDefinition.url, floorDefinition.data);
    const clouds = level.terrain.decorations === 'clouds' ? await loader.load(cloudUrl, cloudData) : null;
    const shipExplosion = await loader.load(shipExplosionUrl, shipExplosionData);
    const electricExplosion = await loader.load(electricExplosionUrl, electricExplosionData);
    const terrainExplosion = await loader.load(terrainExplosionUrl, terrainExplosionData);
    const packages = await loader.load(packagesUrl, packagesData);
    const combatWeapon = level.waves.some(wave => wave.kind === 'bomber')
      ? await loader.load(combatWeaponUrl, combatWeaponData) : null;
    const specialFleet = level.waves.some(wave => isSpecialEnemyKind(wave.kind))
      ? await loader.load(specialFleetUrl, specialFleetData) : null;
    return new SpriteAssets(level, core, {
      terrainProps, terrainCombat, mainFleet, mainGround, bossFleet, bossLightEnabled, antarcticTerrain,
      floor, clouds, shipExplosion, electricExplosion, terrainExplosion, combatWeapon, packages, specialFleet,
    });
  } catch (error) {
    return loader.fail(error);
  }
}
