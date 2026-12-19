import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SqliteService } from '@keira/shared/db-layer';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { instance, mock } from 'ts-mockito';
import { DebugHtmlElement, PageObjectModel, tickAsync } from 'ngx-page-object-model';
import { MapViewerComponent } from './map-viewer.component';
import { MapPoint, WorldMapArea } from './map-viewer.model';
import { MapViewerService } from './map-viewer.service';

const elwynn = {
  ID: 1,
  MapID: 0,
  AreaID: 12,
  AreaName: 'Elwynn',
  LocLeft: 1535.417,
  LocRight: -1935.417,
  LocTop: -7939.583,
  LocBottom: -10254.17,
  DisplayMapID: -1,
} as WorldMapArea;

describe(MapViewerComponent.name, () => {
  class Page extends PageObjectModel<MapViewerComponent> {
    mapTitle(assert = true): DebugHtmlElement<HTMLHeadingElement> {
      return this.getDebugElementByTestId('map-title', assert);
    }
    mapPoints(): DebugHtmlElement<HTMLDivElement>[] {
      return this.getAllDebugElementsByTestId('map-point');
    }
    noMapData(assert = true): DebugHtmlElement<HTMLDivElement> {
      return this.getDebugElementByTestId('no-map-data', assert);
    }
    unmappedMaps(): DebugHtmlElement<HTMLDivElement>[] {
      return this.getAllDebugElementsByTestId('unmapped-map');
    }
    unmappedTitle(group: DebugHtmlElement): string {
      return group.query((el) => el.attributes['data-testid'] === 'unmapped-map-title').nativeElement.textContent.trim();
    }
    unmappedMessage(group: DebugHtmlElement): string {
      return group.query((el) => el.attributes['data-testid'] === 'unmapped-map-message').nativeElement.textContent.trim();
    }
    unmappedPoints(group: DebugHtmlElement): DebugHtmlElement<HTMLLIElement>[] {
      return group.queryAll((el) => el.attributes['data-testid'] === 'unmapped-point');
    }
    unmappedPointName(point: DebugHtmlElement): DebugHtmlElement<HTMLSpanElement> | null {
      return point.query((el) => el.attributes['data-testid'] === 'unmapped-point-name');
    }

    async setPoints(points: MapPoint[]): Promise<void> {
      this.fixture.componentRef.setInput('points', points);
      this.fixture.detectChanges();
      // resolving the maps chains several promises (areas, overlays, map names) outside Angular's tracking
      await tickAsync();
      this.fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MapViewerComponent, TranslateTestingModule],
      providers: [provideZonelessChangeDetection(), { provide: SqliteService, useValue: instance(mock(SqliteService)) }],
    }).compileComponents();
  });

  const setup = async (points: MapPoint[], config: { areasError?: Error; areasPending?: boolean; mapNameError?: Error } = {}) => {
    const service = TestBed.inject(MapViewerService);
    if (config.areasPending) {
      vi.spyOn(service, 'getAllAreas').mockReturnValue(new Promise<WorldMapArea[]>(() => undefined));
    } else if (config.areasError) {
      vi.spyOn(service, 'getAllAreas').mockRejectedValue(config.areasError);
    } else {
      vi.spyOn(service, 'getAllAreas').mockResolvedValue([elwynn]);
    }
    vi.spyOn(service, 'getAllOverlays').mockResolvedValue([]);
    if (config.mapNameError) {
      vi.spyOn(service, 'getMapName').mockRejectedValue(config.mapNameError);
    } else {
      vi.spyOn(service, 'getMapName').mockImplementation((mapId) =>
        Promise.resolve(mapId === 532 ? 'Karazhan' : (undefined as unknown as string)),
      );
    }

    const page = new Page(TestBed.createComponent(MapViewerComponent));
    await page.setPoints(points);
    return { page };
  };

  it('shows the no-data message when there are no points', async () => {
    const { page } = await setup([]);

    expect(page.noMapData().nativeElement.textContent).toContain('MAP_VIEWER.NO_DATA');
    expect(page.mapTitle(false)).toBeFalsy();
    expect(page.unmappedMaps().length).toBe(0);
  });

  it('draws points that fall inside a zone on its map', async () => {
    const { page } = await setup([{ mapId: 0, x: -9000, y: 0, name: 'Hogger' }]);

    expect(page.mapTitle().nativeElement.textContent).toContain('Elwynn');
    expect(page.mapPoints().length).toBe(1);
    expect(page.unmappedMaps().length).toBe(0);
    expect(page.noMapData(false)).toBeFalsy();
  });

  it('lists map name and raw coordinates for points that no map image covers', async () => {
    const { page } = await setup([
      { mapId: 532, x: -10962.2, y: -2018.73, name: 'GUID 135477' },
      { mapId: 532, x: -11000, y: -1900 },
      { mapId: 0, x: 5000, y: 5000, name: 'Out of bounds' },
    ]);

    const [karazhan, outOfBounds] = page.unmappedMaps();
    expect(page.unmappedMaps().length).toBe(2);
    expect(page.unmappedTitle(karazhan)).toBe('Karazhan (532)');
    expect(page.unmappedMessage(karazhan)).toBe('MAP_VIEWER.NO_MAP_IMAGE');

    const [boss, unnamed] = page.unmappedPoints(karazhan);
    expect(page.unmappedPoints(karazhan).length).toBe(2);
    expect(page.unmappedPointName(boss)?.nativeElement.textContent).toBe('GUID 135477');
    expect(boss.nativeElement.textContent).toContain('X: -10962.2, Y: -2018.73');
    expect(page.unmappedPointName(unnamed)).toBeNull();
    expect(unnamed.nativeElement.textContent).toContain('X: -11000, Y: -1900');

    expect(page.unmappedTitle(outOfBounds)).toBe('Map 0 (0)');
    expect(page.unmappedMessage(outOfBounds)).toBe('MAP_VIEWER.NO_MAP_IMAGE');
    expect(page.mapTitle(false)).toBeFalsy();
    expect(page.noMapData(false)).toBeFalsy();
  });

  it('clears the coordinate list when the points are removed', async () => {
    const { page } = await setup([{ mapId: 532, x: 1, y: 1 }]);
    expect(page.unmappedMaps().length).toBe(1);

    await page.setPoints([]);

    expect(page.unmappedMaps().length).toBe(0);
    expect(page.noMapData()).toBeTruthy();
  });

  it('shows the no-data message when the points are removed while the maps are still loading', async () => {
    const { page } = await setup([{ mapId: 532, x: 1, y: 1 }], { areasPending: true });
    expect(page.noMapData(false)).toBeFalsy();

    await page.setPoints([]);

    expect(page.noMapData().nativeElement.textContent).toContain('MAP_VIEWER.NO_DATA');
  });

  it('shows the no-data message when the map data fails to load', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { page } = await setup([{ mapId: 532, x: 1, y: 1 }], { areasError: new Error('db error') });

    expect(page.unmappedMaps().length).toBe(0);
    expect(page.noMapData()).toBeTruthy();
    expect(consoleErrorSpy).toHaveBeenCalledWith('[MapViewer] resolveMaps failed:', expect.any(Error));
  });

  it('keeps the drawn maps and falls back to the map id when the map name lookup fails', async () => {
    const { page } = await setup(
      [
        { mapId: 0, x: -9000, y: 0, name: 'Hogger' },
        { mapId: 532, x: 1, y: 1 },
      ],
      { mapNameError: new Error('db error') },
    );

    expect(page.mapTitle().nativeElement.textContent).toContain('Elwynn');
    expect(page.unmappedTitle(page.unmappedMaps()[0])).toBe('Map 532 (532)');
  });
});
