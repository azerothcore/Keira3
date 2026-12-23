import { TestBed } from '@angular/core/testing';
import { SqliteQueryService, SqliteService } from '@keira/shared/db-layer';
import { instance, mock } from 'ts-mockito';
import { MapViewerService } from './map-viewer.service';

describe(MapViewerService.name, () => {
  const setup = () => {
    TestBed.configureTestingModule({
      providers: [{ provide: SqliteService, useValue: instance(mock(SqliteService)) }],
    });
    return { service: TestBed.inject(MapViewerService), sqliteQueryService: TestBed.inject(SqliteQueryService) };
  };

  it('getAllFloors() reads the instance floors from the sqlite dungeonmap table', async () => {
    const { service, sqliteQueryService } = setup();
    const floors = [{ MapID: 532, Floor: 1, LocLeft: 2, LocRight: 1, LocTop: 2, LocBottom: 1 }];
    vi.spyOn(sqliteQueryService, 'getAllDungeonMapFloors').mockResolvedValue(floors);

    expect(await service.getAllFloors()).toBe(floors);
  });

  it('getAreasByMapId() retries a failed load instead of caching the failure, then keeps the result', async () => {
    const { service, sqliteQueryService } = setup();
    const area = {
      ID: 1,
      MapID: 0,
      AreaID: 12,
      AreaName: 'Elwynn',
      LocLeft: 1,
      LocRight: 0,
      LocTop: 1,
      LocBottom: 0,
      DisplayMapID: 0,
      DefaultDungeonFloor: 0,
      Floor: 0,
    };
    vi.spyOn(sqliteQueryService, 'getAllWorldMapAreas').mockResolvedValue([area]);
    const getAllDungeonMapFloorsSpy = vi
      .spyOn(sqliteQueryService, 'getAllDungeonMapFloors')
      .mockRejectedValueOnce(new Error('db error'))
      .mockResolvedValue([]);

    await expect(service.getAreasByMapId()).rejects.toThrow('db error');
    const areasByMapId = await service.getAreasByMapId();
    expect(areasByMapId.get(0)).toEqual([area]);
    expect(await service.getAreasByMapId()).toBe(areasByMapId);
    expect(getAllDungeonMapFloorsSpy).toHaveBeenCalledTimes(2);
  });

  it('getAreasByMapId() skips the continent-wide entries (AreaID 0)', async () => {
    const { service, sqliteQueryService } = setup();
    const zone = {
      ID: 1,
      MapID: 0,
      AreaID: 12,
      AreaName: 'Elwynn',
      LocLeft: 1,
      LocRight: 0,
      LocTop: 1,
      LocBottom: 0,
      DisplayMapID: 0,
      DefaultDungeonFloor: 0,
      Floor: 0,
    };
    vi.spyOn(sqliteQueryService, 'getAllWorldMapAreas').mockResolvedValue([{ ...zone, ID: 2, AreaID: 0, AreaName: 'Azeroth' }, zone]);
    vi.spyOn(sqliteQueryService, 'getAllDungeonMapFloors').mockResolvedValue([]);

    expect((await service.getAreasByMapId()).get(0)).toEqual([zone]);
  });

  it('getOverlaysByArea() groups the overlays of the same zone', async () => {
    const { service, sqliteQueryService } = setup();
    const overlays = [
      { mapAreaId: 1, x: 0, y: 0, w: 10, h: 10 },
      { mapAreaId: 1, x: 20, y: 20, w: 10, h: 10 },
    ];
    vi.spyOn(sqliteQueryService, 'getAllWorldMapOverlays').mockResolvedValue(overlays);

    expect((await service.getOverlaysByArea()).get(1)).toEqual(overlays);
  });

  it('getOverlaysByArea() retries a failed load instead of caching the failure, then keeps the result', async () => {
    const { service, sqliteQueryService } = setup();
    const overlay = { mapAreaId: 1, x: 0, y: 0, w: 10, h: 10 };
    const getAllWorldMapOverlaysSpy = vi
      .spyOn(sqliteQueryService, 'getAllWorldMapOverlays')
      .mockRejectedValueOnce(new Error('db error'))
      .mockResolvedValue([overlay]);

    await expect(service.getOverlaysByArea()).rejects.toThrow('db error');
    const overlaysByArea = await service.getOverlaysByArea();
    expect(overlaysByArea.get(1)).toEqual([overlay]);
    expect(await service.getOverlaysByArea()).toBe(overlaysByArea);
    expect(getAllWorldMapOverlaysSpy).toHaveBeenCalledTimes(2);
  });

  it('getMapName() reads the map name from the sqlite maps table', async () => {
    const { service, sqliteQueryService } = setup();
    const getMapNameByIdSpy = vi.spyOn(sqliteQueryService, 'getMapNameById').mockResolvedValue('Karazhan');

    expect(await service.getMapName(532)).toBe('Karazhan');
    expect(getMapNameByIdSpy).toHaveBeenCalledWith(532);
  });
});
