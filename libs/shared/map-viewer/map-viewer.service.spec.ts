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

  it('getMapName() reads the map name from the sqlite maps table', async () => {
    const { service, sqliteQueryService } = setup();
    const getMapNameByIdSpy = vi.spyOn(sqliteQueryService, 'getMapNameById').mockResolvedValue('Karazhan');

    expect(await service.getMapName(532)).toBe('Karazhan');
    expect(getMapNameByIdSpy).toHaveBeenCalledWith(532);
  });
});
