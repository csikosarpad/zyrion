import { Assets, Spritesheet, type SpritesheetData, type Texture } from 'pixi.js';
import shipData from '../assets/sprites/ship_02.json';
import fleetData from '../assets/sprites/ships_sprite_01.json';
import terrainData from '../assets/sprites/tereptargyak_effektek.json';
import shipUrl from '../assets/sprites/ship_02.png?url';
import fleetUrl from '../assets/sprites/ships_sprite_01.png?url';
import terrainUrl from '../assets/sprites/tereptargyak_effektek.png?url';

interface TerrainProp { body: Texture; light: Texture }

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

export class SpriteAssets {
  readonly player: Texture;
  readonly paint: Texture;
  readonly scout: Texture;
  readonly fighter: Texture;
  readonly boss: Texture;
  readonly turret: Texture;
  readonly shield: Texture;
  readonly props: TerrainProp[];
  private sheets: Spritesheet[];
  private disposed = false;

  constructor(ships: Spritesheet, fleet: Spritesheet, terrain: Spritesheet) {
    this.sheets = [ships, fleet, terrain];
    this.player = frame(ships, 'player');
    this.paint = frame(ships, 'player_light');
    this.scout = frame(ships, 'scout');
    this.boss = frame(ships, 'boss');
    this.fighter = frame(fleet, 'fighter');
    this.turret = frame(fleet, 'turret');
    this.shield = frame(terrain, 'shield');
    this.props = ['crate_small', 'crate_medium', 'crate_stack', 'crate_large', 'generator', 'radar_left'].map(name => ({
      body: frame(terrain, name), light: frame(terrain, `${name}_light`),
    }));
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
    return new SpriteAssets(ships, fleet, terrain);
  } catch (error) {
    for (const sheet of sheets) sheet.destroy(false);
    throw new SpriteAssetError(error);
  }
}
