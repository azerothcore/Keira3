import { inject, Service } from '@angular/core';
import { SqliteQueryService } from '@keira/shared/db-layer';
import {
  CONTINENT_MAP_IDS,
  DungeonMapFloor,
  getMapImageKey,
  MAP_CONFIG,
  WorldMapArea,
  WorldMapOverlay,
  WOWGAMING_MAP_IMAGES,
} from './map-viewer.model';

@Service()
export class MapViewerService {
  private readonly sqliteQueryService = inject(SqliteQueryService);

  getMapImageUrl(area: WorldMapArea): string {
    const wowgamingFloors = WOWGAMING_MAP_IMAGES[area.AreaID];
    if (!wowgamingFloors) {
      return `${MAP_CONFIG.baseUrl}${getMapImageKey(area)}.${MAP_CONFIG.format}`;
    }
    const key = wowgamingFloors.length === 1 ? `${area.AreaID}` : `${area.AreaID}-${area.Floor}`;
    return `${MAP_CONFIG.wowgamingUrl}${key}.${MAP_CONFIG.format}`;
  }

  /** False only for tiles of a wowgaming zone that have no image (e.g. Karazhan's whole-instance bounds). */
  private hasMapImage(area: WorldMapArea): boolean {
    return WOWGAMING_MAP_IMAGES[area.AreaID]?.includes(area.Floor) ?? true;
  }

  private areasByMapId?: Promise<ReadonlyMap<number, WorldMapArea[]>>;
  private overlaysByArea?: Promise<ReadonlyMap<number, WorldMapOverlay[]>>;

  getAllAreas(): Promise<WorldMapArea[]> {
    return this.sqliteQueryService.getAllWorldMapAreas();
  }

  getAllFloors(): Promise<DungeonMapFloor[]> {
    return this.sqliteQueryService.getAllDungeonMapFloors();
  }

  getAllOverlays(): Promise<WorldMapOverlay[]> {
    return this.sqliteQueryService.getAllWorldMapOverlays();
  }

  /**
   * Drawable map tiles indexed by MapID: each zone (AreaID 0 continent entries excluded) plus, on instance maps,
   * one copy of the zone per DungeonMap floor carrying that floor's bounds. Built once and reused; a failed load is
   * not cached, so the next call retries.
   */
  getAreasByMapId(): Promise<ReadonlyMap<number, WorldMapArea[]>> {
    this.areasByMapId ??= Promise.all([this.getAllAreas(), this.getAllFloors()]).then(([areas, floors]) => {
      const byMap = new Map<number, WorldMapArea[]>();
      const add = (area: WorldMapArea) => {
        if (!this.hasMapImage(area)) return;
        const list = byMap.get(area.MapID);
        if (list) {
          list.push(area);
        } else {
          byMap.set(area.MapID, [area]);
        }
      };

      for (const area of areas) {
        if (area.AreaID === 0) continue;
        add(area);
        if (CONTINENT_MAP_IDS.has(area.MapID)) continue;
        for (const floor of floors) {
          if (floor.MapID === area.MapID) {
            add({ ...area, ...floor });
          }
        }
      }
      return byMap;
    });
    this.areasByMapId.catch(() => (this.areasByMapId = undefined));
    return this.areasByMapId;
  }

  /** Overlay rectangles indexed by parent zone (WorldMapArea.ID). Built once and reused; a failed load is retried. */
  getOverlaysByArea(): Promise<ReadonlyMap<number, WorldMapOverlay[]>> {
    this.overlaysByArea ??= this.getAllOverlays().then((overlays) => {
      const byArea = new Map<number, WorldMapOverlay[]>();
      for (const overlay of overlays) {
        const list = byArea.get(overlay.mapAreaId);
        if (list) {
          list.push(overlay);
        } else {
          byArea.set(overlay.mapAreaId, [overlay]);
        }
      }
      return byArea;
    });
    this.overlaysByArea.catch(() => (this.overlaysByArea = undefined));
    return this.overlaysByArea;
  }

  getMapName(mapId: number): Promise<string> {
    return this.sqliteQueryService.getMapNameById(mapId);
  }
}
