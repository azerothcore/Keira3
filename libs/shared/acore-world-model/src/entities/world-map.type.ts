import { TableRow } from '@keira/shared/constants';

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
