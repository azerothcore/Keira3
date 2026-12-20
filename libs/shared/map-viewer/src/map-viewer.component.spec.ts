import { outputBinding, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SqliteService } from '@keira/shared/db-layer';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { instance, mock } from 'ts-mockito';
import { DebugHtmlElement, PageObjectModel, tickAsync } from 'ngx-page-object-model';
import { MapViewerComponent } from './map-viewer.component';
import { DungeonMapFloor, MapPoint, WorldMapArea, WorldMapOverlay } from './map-viewer.model';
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
  DefaultDungeonFloor: 0,
  Floor: 0,
} as WorldMapArea;

// Karazhan's wowgaming images are per floor only, so its whole-instance bounds draw nothing.
const karazhan = {
  ID: 799,
  MapID: 532,
  AreaID: 3457,
  AreaName: 'Karazhan',
  LocLeft: -1191.667,
  LocRight: -2950,
  LocTop: -10389.58,
  LocBottom: -11562.5,
  DisplayMapID: -1,
  DefaultDungeonFloor: 0,
  Floor: 0,
} as WorldMapArea;
const karazhanFloor: DungeonMapFloor = {
  MapID: 532,
  Floor: 1,
  LocLeft: -1674.98,
  LocRight: -2225.02,
  LocTop: -10822.9,
  LocBottom: -11189.6,
};

const naxxramas = {
  ID: 535,
  MapID: 533,
  AreaID: 3456,
  AreaName: 'Naxxramas',
  LocLeft: -2520.833,
  LocRight: -4377.083,
  LocTop: 3597.917,
  LocBottom: 2360.417,
  DisplayMapID: -1,
  DefaultDungeonFloor: 0,
  Floor: 0,
} as WorldMapArea;
const naxxramasFloor: DungeonMapFloor = {
  MapID: 533,
  Floor: 6,
  LocLeft: -4866.35,
  LocRight: -5522.29,
  LocTop: 3816.54,
  LocBottom: 3379.25,
};
const naxxramasFloor1: DungeonMapFloor = {
  MapID: 533,
  Floor: 1,
  LocLeft: -2640.27,
  LocRight: -3734.1,
  LocTop: 3615.83,
  LocBottom: 2886.61,
};

// Ulduar's own bounds are a dungeon level (the siege grounds), on par with its floors.
const ulduar = {
  ID: 529,
  MapID: 603,
  AreaID: 4273,
  AreaName: 'Ulduar',
  LocLeft: 1583.333,
  LocRight: -1704.167,
  LocTop: 1168.75,
  LocBottom: -1022.917,
  DisplayMapID: -1,
  DefaultDungeonFloor: -1,
  Floor: 0,
} as WorldMapArea;

// Hellfire Ramparts has a single floor, which AoWoW names after the zone alone.
const hellfireRamparts = {
  ID: 797,
  MapID: 543,
  AreaID: 3562,
  AreaName: 'Hellfire Ramparts',
  LocLeft: 1935.417,
  LocRight: 1277.083,
  LocTop: -1041.667,
  LocBottom: -1479.167,
  DisplayMapID: -1,
  DefaultDungeonFloor: 0,
  Floor: 0,
} as WorldMapArea;
const hellfireRampartsFloor: DungeonMapFloor = {
  MapID: 543,
  Floor: 1,
  LocLeft: 1989.28,
  LocRight: 1294.72,
  LocTop: -1029.44,
  LocBottom: -1492.48,
};

// Square 0..100 bounds on both axes, so the point (50, 50) sits at the centre of the map.
const westfall = {
  ID: 2,
  MapID: 0,
  AreaID: 40,
  AreaName: 'Westfall',
  LocLeft: 100,
  LocRight: 0,
  LocTop: 100,
  LocBottom: 0,
  DisplayMapID: -1,
  DefaultDungeonFloor: 0,
  Floor: 0,
} as WorldMapArea;
// Also covers (50, 50), but off-centre
const stranglethorn = { ...westfall, ID: 3, AreaID: 33, AreaName: 'Stranglethorn', LocLeft: 80, LocRight: -20, LocTop: 80, LocBottom: -20 };
const stormwind = { ...westfall, ID: 4, AreaID: 1519, AreaName: 'Stormwind City', LocLeft: 90, LocRight: 40, LocTop: 90, LocBottom: 40 };
// (50, 50) projects to x 501, y 334 on Westfall's canvas: these overlays each miss it on one side.
const overlaysMissingTheCentre = (mapAreaId: number): WorldMapOverlay[] => [
  { mapAreaId, x: 0, y: 0, w: 10, h: 668 },
  { mapAreaId, x: 900, y: 0, w: 100, h: 668 },
  { mapAreaId, x: 0, y: 0, w: 1002, h: 10 },
  { mapAreaId, x: 0, y: 600, w: 1002, h: 68 },
];

const ZAMIMG = 'https://wow.zamimg.com/images/wow/wrath/maps/enus/original/';
const WOWGAMING = 'https://wowgaming.altervista.org/aowow/static/images/wow/maps/enus/original/';

describe(MapViewerComponent.name, () => {
  class Page extends PageObjectModel<MapViewerComponent> {
    mapTitle(assert = true): DebugHtmlElement<HTMLHeadingElement> {
      return this.getDebugElementByTestId('map-title', assert);
    }
    mapTitles(): string[] {
      return this.getAllDebugElementsByTestId('map-title').map((el) => el.nativeElement.textContent.replace(/\s+/g, ' ').trim());
    }
    mapFloor(assert = true): DebugHtmlElement<HTMLSpanElement> {
      return this.getDebugElementByTestId('map-floor', assert);
    }
    mapToggle(assert = true): DebugHtmlElement<HTMLButtonElement> {
      return this.getDebugElementByTestId('map-toggle', assert);
    }
    mapTile(assert = true): DebugHtmlElement<HTMLDivElement> {
      return this.getDebugElementByTestId('map-tile', assert);
    }
    clickMapToggle(): void {
      this.mapToggle().nativeElement.click();
      this.fixture.detectChanges();
    }
    mapImageSources(): string[] {
      return this.getAllDebugElementsByTestId<HTMLImageElement>('map-image').map((el) => el.nativeElement.getAttribute('src') as string);
    }
    async failMapImage(index: number): Promise<void> {
      this.getAllDebugElementsByTestId<HTMLImageElement>('map-image')[index].nativeElement.dispatchEvent(new Event('error'));
      await tickAsync();
      this.fixture.detectChanges();
    }
    openFullMap(): void {
      this.getDebugElementByTestId<HTMLDivElement>('map-tile').nativeElement.click();
      this.fixture.detectChanges();
    }
    fullMapModal(): DebugHtmlElement<HTMLDivElement> {
      return this.getDebugElementByTestId('full-map-modal');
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
    unmappedPointButton(point: DebugHtmlElement, assert = true): DebugHtmlElement<HTMLButtonElement> {
      const button = point.query((el) => el.attributes['data-testid'] === 'unmapped-point-button');
      if (assert) {
        expect(button).toBeTruthy();
      }
      return button;
    }
    clickUnmappedPoint(point: DebugHtmlElement): void {
      this.unmappedPointButton(point).nativeElement.click();
      this.fixture.detectChanges();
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

  const setup = async (
    points: MapPoint[],
    config: {
      areas?: WorldMapArea[];
      floors?: DungeonMapFloor[];
      overlays?: WorldMapOverlay[];
      areasError?: Error;
      areasPending?: boolean;
      mapNameError?: Error;
      compact?: boolean;
      selectable?: boolean;
    } = {},
  ) => {
    const service = TestBed.inject(MapViewerService);
    if (config.areasPending) {
      vi.spyOn(service, 'getAllAreas').mockReturnValue(new Promise<WorldMapArea[]>(() => undefined));
    } else if (config.areasError) {
      vi.spyOn(service, 'getAllAreas').mockRejectedValue(config.areasError);
    } else {
      vi.spyOn(service, 'getAllAreas').mockResolvedValue(config.areas ?? [elwynn]);
    }
    vi.spyOn(service, 'getAllFloors').mockResolvedValue(config.floors ?? []);
    vi.spyOn(service, 'getAllOverlays').mockResolvedValue(config.overlays ?? []);
    if (config.mapNameError) {
      vi.spyOn(service, 'getMapName').mockRejectedValue(config.mapNameError);
    } else {
      vi.spyOn(service, 'getMapName').mockImplementation((mapId) =>
        Promise.resolve(mapId === 532 ? 'Karazhan' : (undefined as unknown as string)),
      );
    }

    const pinClickSpy = vi.fn<(point: MapPoint) => void>();
    const page = new Page(TestBed.createComponent(MapViewerComponent, { bindings: [outputBinding('pinClick', pinClickSpy)] }));
    page.fixture.componentRef.setInput('compact', config.compact ?? false);
    page.fixture.componentRef.setInput('selectable', config.selectable ?? false);
    await page.setPoints(points);
    return { page, service, pinClickSpy };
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

  it('emits a listed spawn when it is clicked, like its pin would', async () => {
    const boss: MapPoint = { mapId: 532, x: -10962.2, y: -2018.73, name: 'GUID 135477', guid: 135477 };
    const { page, pinClickSpy } = await setup([{ mapId: 532, x: -11000, y: -1900, guid: 1 }, boss], { selectable: true });

    page.clickUnmappedPoint(page.unmappedPoints(page.unmappedMaps()[0])[1]);

    expect(pinClickSpy).toHaveBeenCalledTimes(1);
    expect(pinClickSpy).toHaveBeenCalledWith(boss);
  });

  it('lists each spawn as a button, so it can be focused and pressed from the keyboard', async () => {
    const { page } = await setup([{ mapId: 532, x: 1, y: 1, name: 'GUID 1' }], { selectable: true });
    const button = page.unmappedPointButton(page.unmappedPoints(page.unmappedMaps()[0])[0]).nativeElement;

    button.focus();

    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    expect(document.activeElement).toBe(button);
    expect(button.textContent?.replace(/\s+/g, ' ').trim()).toBe('GUID 1 X: 1, Y: 1');
  });

  it('lists the spawns as plain text when the host does not select them', async () => {
    const { page } = await setup([{ mapId: 532, x: 1, y: 1, name: 'GUID 1' }]);
    const point = page.unmappedPoints(page.unmappedMaps()[0])[0];

    expect(page.unmappedPointButton(point, false)).toBeNull();
    expect(page.unmappedPointName(point)?.nativeElement.textContent).toBe('GUID 1');
    expect(point.nativeElement.textContent).toContain('X: 1, Y: 1');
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

  it('draws instance spawns on the wowgaming image of the floor that covers them', async () => {
    const { page } = await setup(
      [
        { mapId: 532, x: -10962.2, y: -2018.73, name: 'Prince Malchezaar' },
        { mapId: 532, x: -11500, y: -1300, name: 'Outside every floor' },
      ],
      { areas: [karazhan], floors: [naxxramasFloor, karazhanFloor] },
    );

    expect(page.mapTitles()).toEqual(['Karazhan MAP_VIEWER.FLOOR']);
    expect(page.mapImageSources()).toEqual([`${WOWGAMING}3457-1.jpg`]);
    expect(page.mapPoints().length).toBe(1);
    expect(page.unmappedPoints(page.unmappedMaps()[0]).length).toBe(1);
  });

  it("loads the only wowgaming image of a single-floor instance by the zone's id", async () => {
    const { page } = await setup([{ mapId: 543, x: -1300, y: 1600, name: 'Omor the Unscarred' }], {
      areas: [hellfireRamparts],
      floors: [hellfireRampartsFloor],
    });

    expect(page.mapTitles()).toEqual(['Hellfire Ramparts MAP_VIEWER.FLOOR']);
    expect(page.mapImageSources()).toEqual([`${WOWGAMING}3562.jpg`]);
  });

  it('prefers a floor over the whole-instance bounds and loads the other floors from zamimg', async () => {
    const { page } = await setup(
      [
        { mapId: 533, x: 3749.68, y: -5114.06, name: "Kel'Thuzad" },
        { mapId: 533, x: 2400, y: -4300, name: 'Only inside the instance bounds' },
      ],
      { areas: [naxxramas], floors: [naxxramasFloor1, naxxramasFloor] },
    );

    expect(page.mapTitles()).toEqual(['Naxxramas MAP_VIEWER.FLOOR', 'Naxxramas']);
    expect(page.mapImageSources()).toEqual([`${ZAMIMG}3456-6.jpg`, `${ZAMIMG}3456.jpg`]);
    expect(page.unmappedMaps().length).toBe(0);
  });

  it("draws a zone whose own bounds are a dungeon level on the zone's image", async () => {
    const { page } = await setup([{ mapId: 603, x: 420.728, y: -15.3721, name: 'Flame Leviathan' }], { areas: [ulduar] });

    expect(page.mapTitles()).toEqual(['Ulduar']);
    expect(page.mapFloor(false)).toBeFalsy();
    expect(page.mapImageSources()).toEqual([`${ZAMIMG}4273.jpg`]);
  });

  it('ignores floors on continent maps', async () => {
    const { page } = await setup([{ mapId: 0, x: -9000, y: 0, name: 'Hogger' }], {
      floors: [{ MapID: 0, Floor: 1, LocLeft: 1000, LocRight: -1000, LocTop: -8000, LocBottom: -10000 }],
    });

    expect(page.mapTitles()).toEqual(['Elwynn']);
    expect(page.mapImageSources()).toEqual([`${ZAMIMG}12.jpg`]);
  });

  it('hides and shows a map with its toggle button', async () => {
    const { page } = await setup([{ mapId: 0, x: -9000, y: 0, name: 'Hogger' }]);
    expect(page.mapToggle().nativeElement.textContent).toContain('MAP_VIEWER.HIDE');

    page.clickMapToggle();

    expect(page.mapTile(false)).toBeFalsy();
    expect(page.mapToggle().nativeElement.textContent).toContain('MAP_VIEWER.SHOW');

    page.clickMapToggle();

    expect(page.mapTile()).toBeTruthy();
    expect(page.mapToggle().nativeElement.textContent).toContain('MAP_VIEWER.HIDE');
  });

  it('has no toggle button in compact mode', async () => {
    const { page } = await setup([{ mapId: 0, x: -9000, y: 0, name: 'Hogger' }], { compact: true });

    expect(page.mapToggle(false)).toBeFalsy();
    expect(page.mapTile().nativeElement.classList).toContain('compact');
  });

  it('emits the clicked pin without opening the full map', async () => {
    const hogger: MapPoint = { mapId: 0, x: -9000, y: 0, name: 'Hogger', guid: 7 };
    const { page, pinClickSpy } = await setup([hogger]);

    page.mapPoints()[0].nativeElement.click();
    page.fixture.detectChanges();

    expect(pinClickSpy).toHaveBeenCalledTimes(1);
    expect(pinClickSpy).toHaveBeenCalledWith(expect.objectContaining(hogger));
    expect(page.fullMapModal().nativeElement.classList).not.toContain('show');
  });

  it('shows the name and level of a pin in its tooltip', async () => {
    const { page } = await setup([{ mapId: 0, x: -9000, y: 0, name: 'Hogger', level: 11 }]);

    const tooltip = page.mapPoints()[0].nativeElement.querySelector('.map-tooltip');
    expect(tooltip?.textContent).toContain('Hogger');
    expect(tooltip?.textContent).toContain('Lvl 11');
  });

  it('spreads pins on the exact same spot apart and keeps the others in place', async () => {
    const { page } = await setup(
      [
        { mapId: 0, x: 50, y: 50, name: 'Quest giver' },
        { mapId: 0, x: 50, y: 50, name: 'Quest ender' },
        { mapId: 0, x: 30, y: 30, name: 'Elsewhere' },
      ],
      { areas: [westfall] },
    );

    expect(page.mapTitles()).toEqual(['Westfall']);
    expect(page.mapPoints().map((pt) => pt.nativeElement.style.marginLeft)).toEqual(['-7px', '7px', '']);
  });

  it('draws a capital city spawn on the city map rather than on its surrounding zone', async () => {
    const { page } = await setup([{ mapId: 0, x: 50, y: 50 }], { areas: [westfall, stormwind] });

    expect(page.mapTitles()).toEqual(['Stormwind City']);
  });

  it('draws a spawn on the zone whose overlays cover it, even when another zone is more central', async () => {
    const { page } = await setup([{ mapId: 0, x: 50, y: 50 }], {
      areas: [westfall, stranglethorn],
      overlays: [...overlaysMissingTheCentre(westfall.ID), { mapAreaId: stranglethorn.ID, x: 0, y: 0, w: 1002, h: 668 }],
    });

    expect(page.mapTitles()).toEqual(['Stranglethorn']);
  });

  it('draws a spawn on the most central zone when no overlay covers it', async () => {
    const { page } = await setup([{ mapId: 0, x: 50, y: 50 }], {
      areas: [stranglethorn, westfall, { ...stranglethorn, ID: 5, AreaID: 10, AreaName: 'Duskwood' }],
      overlays: overlaysMissingTheCentre(westfall.ID),
    });

    expect(page.mapTitles()).toEqual(['Westfall']);
  });

  it('shows only the latest points when they change while the previous ones are still loading', async () => {
    const { page, service } = await setup([]);
    let resolveKarazhanName!: (name: string) => void;
    vi.spyOn(service, 'getMapName').mockImplementation((mapId) =>
      mapId === 532 ? new Promise<string>((resolve) => (resolveKarazhanName = resolve)) : Promise.resolve(''),
    );
    await page.setPoints([{ mapId: 532, x: 1, y: 1 }]);

    await page.setPoints([{ mapId: 0, x: -9000, y: 0, name: 'Hogger' }]);
    resolveKarazhanName('Karazhan');
    await tickAsync();
    page.fixture.detectChanges();

    expect(page.mapTitles()).toEqual(['Elwynn']);
    expect(page.unmappedMaps().length).toBe(0);
  });

  it('shows the no-data message when the map data fails to load for points that already changed', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { page, service } = await setup([]);
    let rejectAreas!: (reason: unknown) => void;
    vi.spyOn(service, 'getAllAreas').mockReturnValue(new Promise<WorldMapArea[]>((_, reject) => (rejectAreas = reject)));
    await page.setPoints([{ mapId: 532, x: 1, y: 1 }]);
    await page.setPoints([{ mapId: 0, x: -9000, y: 0 }]);

    rejectAreas('db down');
    await tickAsync();
    page.fixture.detectChanges();

    expect(page.noMapData()).toBeTruthy();
    expect(consoleErrorSpy).toHaveBeenCalledTimes(2);
    expect(consoleErrorSpy).toHaveBeenCalledWith('[MapViewer] resolveMaps failed:', 'db down');
  });

  describe('when a map image fails to load', () => {
    const silenceConsoleError = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const malchezaar: MapPoint = { mapId: 532, x: -10962.2, y: -2018.73, name: 'Prince Malchezaar' };
    const hogger: MapPoint = { mapId: 0, x: -9000, y: 0, name: 'Hogger' };

    it("lists the tile's points with the other unmapped points of its map", async () => {
      const consoleErrorSpy = silenceConsoleError();
      const { page } = await setup(
        [{ mapId: 0, x: 5000, y: 5000 }, malchezaar, { mapId: 532, x: -11500, y: -1300, name: 'Outside every floor' }],
        { areas: [karazhan], floors: [karazhanFloor] },
      );
      expect(page.unmappedMaps().length).toBe(2);

      await page.failMapImage(0);

      expect(page.mapTitle(false)).toBeFalsy();
      expect(page.unmappedMaps().length).toBe(2);
      const [otherMap, group] = page.unmappedMaps();
      expect(page.unmappedPoints(otherMap).length).toBe(1);
      expect(page.unmappedTitle(group)).toBe('Karazhan (532)');
      expect(page.unmappedMessage(group)).toBe('MAP_VIEWER.NO_MAP_IMAGE');
      const points = page.unmappedPoints(group);
      expect(points.map((pt) => page.unmappedPointName(pt)?.nativeElement.textContent)).toEqual([
        'Outside every floor',
        'Prince Malchezaar',
      ]);
      expect(points[1].nativeElement.textContent).toContain('X: -10962.2, Y: -2018.73');
      expect(consoleErrorSpy).toHaveBeenCalledWith(`[MapViewer] image failed to load: ${WOWGAMING}3457-1.jpg`);
    });

    it('keeps the other tiles on the map', async () => {
      silenceConsoleError();
      const { page } = await setup(
        [
          { mapId: 533, x: 3749.68, y: -5114.06, name: "Kel'Thuzad" },
          { mapId: 533, x: 2400, y: -4300, name: 'Only inside the instance bounds' },
        ],
        { areas: [naxxramas], floors: [naxxramasFloor1, naxxramasFloor] },
      );

      await page.failMapImage(0);

      expect(page.mapTitles()).toEqual(['Naxxramas']);
      expect(page.mapImageSources()).toEqual([`${ZAMIMG}3456.jpg`]);
      expect(page.mapPoints().length).toBe(1);
      const [group] = page.unmappedMaps();
      expect(page.unmappedTitle(group)).toBe('Map 533 (533)');
      expect(page.unmappedPoints(group).map((pt) => page.unmappedPointName(pt)?.nativeElement.textContent)).toEqual(["Kel'Thuzad"]);
    });

    it('falls back to the map id when the map name lookup fails', async () => {
      silenceConsoleError();
      const { page } = await setup([hogger], { mapNameError: new Error('db error') });

      await page.failMapImage(0);

      expect(page.unmappedTitle(page.unmappedMaps()[0])).toBe('Map 0 (0)');
    });

    it('draws the map again for a new set of points', async () => {
      silenceConsoleError();
      const { page } = await setup([hogger]);
      await page.failMapImage(0);
      expect(page.unmappedMaps().length).toBe(1);

      await page.setPoints([{ ...hogger }]);

      expect(page.mapTitles()).toEqual(['Elwynn']);
      expect(page.mapPoints().length).toBe(1);
      expect(page.unmappedMaps().length).toBe(0);
    });

    it('closes the full map when its image fails to load', async () => {
      silenceConsoleError();
      const { page } = await setup([hogger]);
      page.openFullMap();
      expect(page.fullMapModal().nativeElement.classList).toContain('show');
      expect(page.mapImageSources().length).toBe(2);

      await page.failMapImage(1);

      expect(page.fullMapModal().nativeElement.classList).not.toContain('show');
      expect(page.mapImageSources().length).toBe(0);
      expect(page.unmappedPoints(page.unmappedMaps()[0]).length).toBe(1);
    });

    it('closes the full map when the reloaded tile fails', async () => {
      silenceConsoleError();
      const { page } = await setup([hogger]);
      page.openFullMap();
      await page.setPoints([{ ...hogger }]);
      expect(page.fullMapModal().nativeElement.classList).toContain('show');

      await page.failMapImage(0);

      expect(page.fullMapModal().nativeElement.classList).not.toContain('show');
      expect(page.unmappedPoints(page.unmappedMaps()[0]).length).toBe(1);
    });

    it('closes the full map when its own image fails after a reload', async () => {
      silenceConsoleError();
      const { page } = await setup([hogger]);
      page.openFullMap();
      await page.setPoints([{ ...hogger }]);

      await page.failMapImage(1);

      expect(page.fullMapModal().nativeElement.classList).not.toContain('show');
    });

    it('emits a spawn listed after its image failed, like its pin would', async () => {
      silenceConsoleError();
      const { page, pinClickSpy } = await setup([{ ...hogger, guid: 7 }], { selectable: true });
      await page.failMapImage(0);

      page.clickUnmappedPoint(page.unmappedPoints(page.unmappedMaps()[0])[0]);

      expect(pinClickSpy).toHaveBeenCalledWith(expect.objectContaining({ ...hogger, guid: 7 }));
    });

    it('moves the points only once when the same image fails twice', async () => {
      silenceConsoleError();
      const { page } = await setup([hogger]);
      const image = page.getAllDebugElementsByTestId<HTMLImageElement>('map-image')[0].nativeElement;

      image.dispatchEvent(new Event('error'));
      image.dispatchEvent(new Event('error'));
      page.fixture.detectChanges();

      expect(page.unmappedMaps().length).toBe(1);
      expect(page.unmappedPoints(page.unmappedMaps()[0]).length).toBe(1);
    });
  });
});
