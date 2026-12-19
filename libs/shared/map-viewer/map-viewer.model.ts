import { TableRow } from '@keira/shared/constants';

export const MAP_CONFIG = {
  baseUrl: 'https://wow.zamimg.com/images/wow/wrath/maps/enus/original/',
  format: 'jpg' as const,
  wowgamingUrl: 'https://wowgaming.altervista.org/aowow/static/images/wow/maps/enus/original/',
};

/**
 * Zones the wowhead (zamimg) wrath set has no map for, the classic and TBC instances, loaded from the wowgaming AoWoW
 * instead. AreaID -> floors with an image (0 = the zone's own bounds); tiles of these zones without one aren't drawn.
 * AoWoW names a zone's only image `<AreaID>.jpg` whatever its floor, and the others `<AreaID>-<Floor>.jpg`.
 */
export const WOWGAMING_MAP_IMAGES: Readonly<Record<number, readonly number[]>> = {
  209: [1, 2, 3, 4, 5, 6, 7], // Shadowfang Keep
  491: [1], // Razorfen Kraul
  717: [1], // The Stockade
  718: [1], // Wailing Caverns
  719: [1, 2, 3], // Blackfathom Deeps
  721: [1, 2, 3, 4], // Gnomeregan
  722: [1], // Razorfen Downs
  796: [1, 2, 3, 4], // Scarlet Monastery
  1176: [0], // Zul'Farrak
  1337: [1, 2], // Uldaman
  1477: [1], // The Temple of Atal'Hakkar
  1581: [1, 2], // The Deadmines
  1583: [1, 2, 3, 4, 5, 6, 7], // Blackrock Spire
  1584: [1, 2], // Blackrock Depths
  1977: [0], // Zul'Gurub (Cataclysm art)
  2017: [1, 2], // Stratholme
  2057: [1, 2, 3, 4], // Scholomance
  2100: [1, 2], // Maraudon
  2159: [1], // Onyxia's Lair
  2366: [0], // The Black Morass
  2367: [0], // Old Hillsbrad Foothills
  2437: [1], // Ragefire
  2557: [1, 2, 3, 4, 5, 6], // Dire Maul
  2677: [1, 2, 3, 4], // Blackwing Lair
  2717: [1], // Molten Core
  3428: [1, 2, 3], // Temple of Ahn'Qiraj
  3429: [0], // Ruins of Ahn'Qiraj
  3457: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17], // Karazhan
  3562: [1], // Hellfire Ramparts
  3606: [0], // Hyjal Summit
  3607: [1], // Serpentshrine Cavern
  3713: [1], // The Blood Furnace
  3714: [1], // The Shattered Halls
  3715: [1, 2], // The Steamvault
  3716: [1], // The Underbog
  3717: [1], // The Slave Pens
  3789: [1], // Shadow Labyrinth
  3790: [1, 2], // Auchenai Crypts
  3791: [1, 2], // Sethekk Halls
  3792: [1], // Mana Tombs
  3805: [0], // Zul'Aman (Cataclysm art)
  3836: [1], // Magtheridon's Lair
  3845: [1], // Tempest Keep (The Eye)
  3847: [1], // The Botanica
  3848: [1, 2, 3], // The Arcatraz
  3849: [1, 2], // The Mechanar
  3923: [1], // Gruul's Lair
  3959: [0, 1, 2, 3, 4, 5, 6, 7], // Black Temple
  4075: [0, 1], // Sunwell Plateau
  4131: [1, 2], // Magisters' Terrace
};

// DungeonMap floors of these continents are city levels (Dalaran) the zone maps already cover, so they're ignored.
export const CONTINENT_MAP_IDS: ReadonlySet<number> = new Set([0, 1, 530, 571]);

/**
 * WoW server coordinate axes (position_x / position_y in creature/gameobject tables):
 *
 *   x  →  North/South axis  (compared against LocTop / LocBottom)
 *   y  →  East/West  axis   (compared against LocLeft / LocRight)
 *   z  →  Height — not used for 2-D map projection
 *
 * WorldMapArea.dbc bounds (source: wowdev.wiki/DB/WorldMapArea):
 *   LocLeft   — Y upper bound  (LocLeft  > LocRight,  western  edge of tile)
 *   LocRight  — Y lower bound  (eastern  edge of tile)
 *   LocTop    — X upper bound  (LocTop   > LocBottom, northern edge of tile)
 *   LocBottom — X lower bound  (southern edge of tile)
 *
 * Projection:
 *   left% = (LocLeft − y) / (LocLeft − LocRight)
 *   top%  = (LocTop  − x) / (LocTop  − LocBottom)
 */

export interface MapPoint {
  mapId: number;
  x: number;
  y: number;
  orientation?: number;
  name?: string;
  level?: number;
  [key: string]: unknown;
}

export interface WorldMapArea extends TableRow {
  ID: number;
  MapID: number;
  AreaID: number;
  AreaName: string;
  LocLeft: number /** Y upper bound (western edge). Always > LocRight. */;
  LocRight: number /** Y lower bound (eastern edge). */;
  LocTop: number /** X upper bound (northern edge). Always > LocBottom. */;
  LocBottom: number /** X lower bound (southern edge). */;
  DisplayMapID: number;
  DefaultDungeonFloor: number /** Negative when the zone's own bounds are one of its dungeon levels (Ulduar). */;
  /** DungeonMap floor index, with LocLeft..LocBottom replaced by that floor's bounds. 0 for the zone itself. */
  Floor: number;
}

/** A DungeonMap.dbc instance floor, with its bounds named as in WorldMapArea. */
export interface DungeonMapFloor extends TableRow {
  MapID: number;
  Floor: number;
  LocLeft: number;
  LocRight: number;
  LocTop: number;
  LocBottom: number;
}

export function getMapImageKey(area: WorldMapArea): string {
  return area.Floor ? `${area.AreaID}-${area.Floor}` : `${area.AreaID}`;
}

export interface RenderedPoint extends MapPoint {
  left: string;
  top: string;
  icon?: string;
  // Horizontal pixel nudge so multiple pins sharing the exact same coordinate don't fully overlap.
  offsetX?: number;
}

/**
 * A WorldMapOverlay sub-area highlight, used to approximate a zone's real (irregular) footprint:
 * its placement rectangle on the parent zone's map covers actual land, not the empty "bleed" corners
 * of the rectangular map tile. Coordinates are pixels on the fixed MAP_CANVAS_W x MAP_CANVAS_H canvas.
 */
export interface WorldMapOverlay extends TableRow {
  mapAreaId: number; // -> WorldMapArea.ID (the parent zone map this overlay sits on)
  x: number;
  y: number;
  w: number;
  h: number;
}

// Fixed pixel size of a WoW zone-map canvas that WorldMapOverlay placement coords are relative to.
export const MAP_CANVAS_W = 1002;
export const MAP_CANVAS_H = 668;

// Capital-city AreaIDs. A capital takes precedence over its surrounding zone when matching spawns.
export enum CapitalCity {
  Undercity = 1497,
  Orgrimmar = 1637,
  ThunderBluff = 1638,
  SilvermoonCity = 3487,
  StormwindCity = 1519,
  Ironforge = 1537,
  Darnassus = 1657,
  TheExodar = 3557,
  ShattrathCity = 3703,
  Dalaran = 4395,
}

export const CAPITAL_AREA_IDS = new Set<number>([
  CapitalCity.Undercity,
  CapitalCity.Orgrimmar,
  CapitalCity.ThunderBluff,
  CapitalCity.SilvermoonCity,
  CapitalCity.StormwindCity,
  CapitalCity.Ironforge,
  CapitalCity.Darnassus,
  CapitalCity.TheExodar,
  CapitalCity.ShattrathCity,
  CapitalCity.Dalaran,
]);

export interface MapDisplayData {
  uid: string;
  mapId: number;
  imageUrl: string;
  area: WorldMapArea;
  /** Name of the instance/continent (Map.dbc), '' when unknown. */
  mapName: string;
  points: RenderedPoint[];
}

/**
 * Points that can't be drawn on any map image: their map has no WorldMapArea rows (transports, arenas,
 * Deeprun Tram), they fall outside every zone's and floor's bounds, or their tile's image failed to load.
 * Shown as raw coordinates instead.
 */
export interface UnmappedPoints {
  mapId: number;
  mapName: string;
  points: MapPoint[];
}

/**
 * Projects (x, y) world coordinates onto a map tile image.
 * Returns fractions in [0, 1] for CSS left/top, or null if the point is
 * outside this area's bounds.
 *
 * @param x  position_x — North/South (mapped via LocTop / LocBottom)
 * @param y  position_y — East/West   (mapped via LocLeft / LocRight)
 */
export function worldToMapPercent(x: number, y: number, area: WorldMapArea): { left: number; top: number } | null {
  const left = (area.LocLeft - y) / (area.LocLeft - area.LocRight);
  const top = (area.LocTop - x) / (area.LocTop - area.LocBottom);

  // Small margin (aowow uses 0.1/99.9 on a 0-100 scale): points essentially on a shared box edge are
  // ambiguous between adjacent zones, so don't count them as in-bounds.
  const EPS = 0.001;
  if (left < EPS || left > 1 - EPS || top < EPS || top > 1 - EPS) return null;

  return { left, top };
}
