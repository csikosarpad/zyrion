import { Assets, Spritesheet, type SpritesheetData, type Texture } from 'pixi.js';
import shipData from '../assets/sprites/ship_02.json';
import fleetData from '../assets/sprites/ships_sprite_01.json';
import terrainData from '../assets/sprites/tereptargyak_effektek.json';
import featureData from '../assets/sprites/terrain-features-sprites.json';
import dockData from '../assets/sprites/terrain-features-sprites-02.json';
import industrialData from '../assets/sprites/tereptargyak_sprite_01.json';
import assaultData from '../assets/sprites/ship_03.json';
import ringData from '../assets/sprites/ship_04.json';
import redData from '../assets/sprites/ship_05.json';
import greenData from '../assets/sprites/ship_06.json';
import reactorData from '../assets/sprites/ship_07.json';
import reinforcementData from '../assets/sprites/ship_08.json';
import industrialFloorData from '../assets/sprites/terrain-bg-05.json';
import iceFloorData from '../assets/sprites/terrain-bg-04.json';
import lavaFloorData from '../assets/sprites/terrain-bg-03.json';
import cloudData from '../assets/sprites/terrain-clouds-sprites-01.json';
import shipExplosionData from '../assets/sprites/ship_explosion_sprite_01.json';
import electricExplosionData from '../assets/sprites/ship_explosion_sprite_02.json';
import plasmaExplosionData from '../assets/sprites/ship_explosion_sprite_03.json';
import terrainExplosionData from '../assets/sprites/terrain_explosion_sprite_01.json';
import cannonWreckData from '../assets/sprites/destroyed_cannon_01.json';
import shipUrl from '../assets/sprites/ship_02.png?url';
import fleetUrl from '../assets/sprites/ships_sprite_01.png?url';
import terrainUrl from '../assets/sprites/tereptargyak_effektek.png?url';
import featureUrl from '../assets/sprites/terrain-features-sprites.png?url';
import dockUrl from '../assets/sprites/terrain-features-sprites-02.png?url';
import industrialUrl from '../assets/sprites/tereptargyak_sprite_01.png?url';
import assaultUrl from '../assets/sprites/ship_03.png?url';
import ringUrl from '../assets/sprites/ship_04.png?url';
import redUrl from '../assets/sprites/ship_05.png?url';
import greenUrl from '../assets/sprites/ship_06.png?url';
import reactorUrl from '../assets/sprites/ship_07.png?url';
import reinforcementUrl from '../assets/sprites/ship_08.png?url';
import industrialFloorUrl from '../assets/sprites/terrain-bg-05.png?url';
import iceFloorUrl from '../assets/sprites/terrain-bg-04.png?url';
import lavaFloorUrl from '../assets/sprites/terrain-bg-03.png?url';
import cloudUrl from '../assets/sprites/terrain-clouds-sprites-01.png?url';
import shipExplosionUrl from '../assets/sprites/ship_explosion_sprite_01.png?url';
import electricExplosionUrl from '../assets/sprites/ship_explosion_sprite_02.png?url';
import plasmaExplosionUrl from '../assets/sprites/ship_explosion_sprite_03.png?url';
import terrainExplosionUrl from '../assets/sprites/terrain_explosion_sprite_01.png?url';
import cannonWreckUrl from '../assets/sprites/destroyed_cannon_01.png?url';
import type { ExplosionKind, TerrainFloorKind, TerrainPropKind, TerrainStructureKind } from '../types/game-state';
import type { EnemyFleet, EnemyVariant } from '../types/enemy';

export interface TerrainProp { body: Texture; light: Texture }
interface FleetSprites {
  scout: Texture;
  fighter: Texture;
  boss: Texture;
  turret: Texture;
  turretHead: Texture;
  turretLight: Texture;
  turretMuzzle: number;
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

function prop(sheet: Spritesheet, name: string): TerrainProp {
  return { body: frame(sheet, name), light: frame(sheet, `${name}_light`) };
}

function explosionFrames(sheet: Spritesheet): readonly Texture[] {
  const frames = sheet.animations.explosion;
  if (frames?.length !== 16) throw new Error('Missing explosion animation frames.');
  return frames;
}

export class SpriteAssets {
  readonly player: Texture;
  readonly paint: Texture;
  readonly scout: Texture;
  readonly fighter: Texture;
  readonly boss: Texture;
  readonly turret: Texture;
  readonly turretHead: Texture;
  readonly turretLight: Texture;
  readonly shield: Texture;
  readonly gate: { left: Texture; right: Texture; beam: Texture };
  readonly wrecks: { gateLeft: Texture; gateRight: Texture; cannon: Texture; cannonRed: Texture };
  readonly props: Record<TerrainPropKind, TerrainProp>;
  readonly structures: Record<TerrainStructureKind, TerrainProp>;
  readonly fleets: Record<EnemyFleet, FleetSprites>;
  readonly reactorVariants: Record<EnemyVariant, Texture>;
  readonly floors: Record<TerrainFloorKind, Texture>;
  readonly clouds: { low: readonly Texture[]; high: readonly Texture[] };
  readonly explosions: Record<ExplosionKind, readonly Texture[]>;
  private sheets: Spritesheet[];
  private disposed = false;

  constructor(ships: Spritesheet, fleet: Spritesheet, terrain: Spritesheet, features: Spritesheet, docks: Spritesheet, industrial: Spritesheet,
    enemies: { assault: Spritesheet; ring: Spritesheet; red: Spritesheet; green: Spritesheet; reactor: Spritesheet; reinforcements: Spritesheet },
    floors: Record<TerrainFloorKind, Spritesheet>, clouds: Spritesheet, explosions: Record<ExplosionKind, Spritesheet>,
    cannonWrecks: Spritesheet) {
    this.sheets = [ships, fleet, terrain, features, docks, industrial, ...Object.values(enemies), ...Object.values(floors), clouds,
      ...Object.values(explosions), cannonWrecks];
    this.explosions = { ship: explosionFrames(explosions.ship), electric: explosionFrames(explosions.electric),
      plasma: explosionFrames(explosions.plasma), terrain: explosionFrames(explosions.terrain) };
    this.clouds = { low: [frame(clouds, 'fog_dense'), frame(clouds, 'fog_curl')],
      high: [frame(clouds, 'cloud_wisp'), frame(clouds, 'cloud_small')] };
    this.floors = { industrial: frame(floors.industrial, 'floor'), ice: frame(floors.ice, 'floor'), lava: frame(floors.lava, 'floor') };
    this.player = frame(ships, 'player');
    this.paint = frame(ships, 'player_light');
    this.scout = frame(ships, 'scout');
    this.boss = frame(ships, 'boss');
    this.fighter = frame(fleet, 'fighter');
    this.turret = frame(docks, 'platform');
    this.turretHead = frame(docks, 'turret_head');
    this.turretLight = frame(docks, 'platform_light');
    this.shield = frame(terrain, 'shield');
    this.reactorVariants = {
      dart: frame(enemies.reinforcements, 'dart'), winged: frame(enemies.reinforcements, 'winged'),
      gunship: frame(enemies.reinforcements, 'gunship'),
    };
    this.fleets = {
      harbor: {
        scout: frame(enemies.assault, 'scout'), fighter: frame(enemies.assault, 'fighter'),
        boss: frame(enemies.assault, 'sentinel'), turret: this.turret,
        turretHead: this.turretHead, turretLight: this.turretLight, turretMuzzle: 32,
      },
      fortress: {
        scout: frame(enemies.red, 'scout'), fighter: frame(enemies.red, 'fighter'),
        boss: frame(enemies.ring, 'sentinel'), turret: this.turret,
        turretHead: frame(enemies.red, 'turret_head'), turretLight: this.turretLight, turretMuzzle: 52,
      },
      reactor: {
        scout: frame(enemies.green, 'green_ship'), fighter: frame(enemies.green, 'green_ship'),
        boss: frame(enemies.reactor, 'sentinel'), turret: this.turret,
        turretHead: frame(enemies.green, 'turret_head'), turretLight: this.turretLight, turretMuzzle: 52,
      },
    };
    this.gate = { left: frame(features, 'gate_left'), right: frame(features, 'gate_right'), beam: frame(features, 'gate_beam') };
    this.wrecks = { gateLeft: frame(features, 'gate_wreck_left'), gateRight: frame(features, 'gate_wreck_right'),
      cannon: frame(cannonWrecks, 'cannon_wreck'), cannonRed: frame(cannonWrecks, 'cannon_wreck_red') };
    this.props = {
      crate_small: prop(terrain, 'crate_small'), crate_medium: prop(terrain, 'crate_medium'),
      crate_stack: prop(terrain, 'crate_stack'), crate_large: prop(terrain, 'crate_large'),
      generator: prop(terrain, 'generator'), radar_left: prop(terrain, 'radar_left'),
      bunker: prop(docks, 'bunker'), platform: prop(docks, 'platform'),
      cargo_crate: prop(industrial, 'cargo_crate'), cooling_tower: prop(industrial, 'cooling_tower'),
      tank_cluster: prop(industrial, 'tank_cluster'), solar_array: prop(industrial, 'solar_array'),
      pipe_platform: prop(industrial, 'pipe_platform'),
    };
    this.structures = {
      platform: prop(docks, 'platform'), ventRound: prop(docks, 'vent_round'),
      ventSquare: prop(features, 'vent_square'), panel: prop(docks, 'dock_panel'),
      arrows: prop(features, 'arrow_cyan'),
    };
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    // Atlas sources stay in Assets' shared cache; only this run's frame views are owned here.
    for (const sheet of this.sheets) sheet.destroy(false);
  }
}

export async function loadSpriteAssets(): Promise<SpriteAssets> {
  const sheets: Spritesheet[] = [];
  const load = async (url: string, data: SpritesheetData): Promise<Spritesheet> => {
    const texture = await Assets.load<Texture>(url);
    const sheet = new Spritesheet({ texture, data });
    sheets.push(sheet);
    await sheet.parse();
    return sheet;
  };
  try {
    const ships = await load(shipUrl, shipData);
    const fleet = await load(fleetUrl, fleetData);
    const terrain = await load(terrainUrl, terrainData);
    const features = await load(featureUrl, featureData);
    const docks = await load(dockUrl, dockData);
    const industrial = await load(industrialUrl, industrialData);
    const assault = await load(assaultUrl, assaultData);
    const ring = await load(ringUrl, ringData);
    const red = await load(redUrl, redData);
    const green = await load(greenUrl, greenData);
    const reactor = await load(reactorUrl, reactorData);
    const reinforcements = await load(reinforcementUrl, reinforcementData);
    const industrialFloor = await load(industrialFloorUrl, industrialFloorData);
    const iceFloor = await load(iceFloorUrl, iceFloorData);
    const lavaFloor = await load(lavaFloorUrl, lavaFloorData);
    const clouds = await load(cloudUrl, cloudData);
    const shipExplosion = await load(shipExplosionUrl, shipExplosionData);
    const electricExplosion = await load(electricExplosionUrl, electricExplosionData);
    const plasmaExplosion = await load(plasmaExplosionUrl, plasmaExplosionData);
    const terrainExplosion = await load(terrainExplosionUrl, terrainExplosionData);
    const cannonWrecks = await load(cannonWreckUrl, cannonWreckData);
    return new SpriteAssets(ships, fleet, terrain, features, docks, industrial, { assault, ring, red, green, reactor, reinforcements },
      { industrial: industrialFloor, ice: iceFloor, lava: lavaFloor }, clouds,
      { ship: shipExplosion, electric: electricExplosion, plasma: plasmaExplosion, terrain: terrainExplosion }, cannonWrecks);
  } catch (error) {
    for (const sheet of sheets) sheet.destroy(false);
    throw new SpriteAssetError(error);
  }
}
