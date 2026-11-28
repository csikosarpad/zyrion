import { Assets, Spritesheet, type SpritesheetData, type Texture } from 'pixi.js';
import shipData from '../assets/sprites/ship_02.json';
import fleetData from '../assets/sprites/ships_sprite_01.json';
import terrainData from '../assets/sprites/tereptargyak_effektek.json';
import featureData from '../assets/sprites/terrain-features-sprites.json';
import dockData from '../assets/sprites/terrain-features-sprites-02.json';
import industrialData from '../assets/sprites/tereptargyak_sprite_01.json';
import shipUrl from '../assets/sprites/ship_02.png?url';
import fleetUrl from '../assets/sprites/ships_sprite_01.png?url';
import terrainUrl from '../assets/sprites/tereptargyak_effektek.png?url';
import featureUrl from '../assets/sprites/terrain-features-sprites.png?url';
import dockUrl from '../assets/sprites/terrain-features-sprites-02.png?url';
import industrialUrl from '../assets/sprites/tereptargyak_sprite_01.png?url';
import type { TerrainPropKind, TerrainStructureKind } from '../types/game-state';

export interface TerrainProp { body: Texture; light: Texture }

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
  readonly props: Record<TerrainPropKind, TerrainProp>;
  readonly structures: Record<TerrainStructureKind, TerrainProp>;
  private sheets: Spritesheet[];
  private disposed = false;

  constructor(ships: Spritesheet, fleet: Spritesheet, terrain: Spritesheet, features: Spritesheet, docks: Spritesheet, industrial: Spritesheet) {
    this.sheets = [ships, fleet, terrain, features, docks, industrial];
    this.player = frame(ships, 'player');
    this.paint = frame(ships, 'player_light');
    this.scout = frame(ships, 'scout');
    this.boss = frame(ships, 'boss');
    this.fighter = frame(fleet, 'fighter');
    this.turret = frame(docks, 'platform');
    this.turretHead = frame(docks, 'turret_head');
    this.turretLight = frame(docks, 'platform_light');
    this.shield = frame(terrain, 'shield');
    this.gate = { left: frame(features, 'gate_left'), right: frame(features, 'gate_right'), beam: frame(features, 'gate_beam') };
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
    return new SpriteAssets(ships, fleet, terrain, features, docks, industrial);
  } catch (error) {
    for (const sheet of sheets) sheet.destroy(false);
    throw new SpriteAssetError(error);
  }
}
