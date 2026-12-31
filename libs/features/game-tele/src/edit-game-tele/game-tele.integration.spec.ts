import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { GameTele } from '@keira/shared/acore-world-model';
import { MysqlQueryService, SqliteQueryService, SqliteService } from '@keira/shared/db-layer';
import { EditorPageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { tickAsync } from 'ngx-page-object-model';
import { ToastrModule } from 'ngx-toastr';
import { of, throwError } from 'rxjs';
import { instance, mock } from 'ts-mockito';
import { GameTeleComponent } from './game-tele.component';
import { GameTeleHandlerService } from '../game-tele-handler.service';

describe('GameTele integration tests', () => {
  class GameTelePage extends EditorPageObject<GameTeleComponent> {
    unmappedMapTitles(): string[] {
      return this.getAllDebugElementsByTestId('unmapped-map-title').map((title) => title.nativeElement.textContent.trim());
    }
    isNoMapDataShown(): boolean {
      return this.getAllDebugElementsByTestId('no-map-data').length > 0;
    }
  }
  // Constants
  const id = 1;

  const expectedFullCreateQuery =
    'DELETE FROM `game_tele` WHERE (`id` = ' +
    id +
    ');\n' +
    'INSERT INTO `game_tele` (`id`, `position_x`, `position_y`, `position_z`, `orientation`, `map`, `name`) VALUES\n' +
    '(' +
    id +
    ", 0, 0, 0, 0, 0, '');\n";

  const originalEntity = new GameTele();
  originalEntity.id = 1;
  originalEntity.name = '';
  originalEntity.position_x = 0;
  originalEntity.position_y = 0;
  originalEntity.position_z = 0;
  originalEntity.orientation = 0;
  originalEntity.map = 0;

  // TestBed Configuration
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastrModule.forRoot(), ModalDirective, TranslateTestingModule],
      declarations: [],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        GameTeleHandlerService,
        {
          provide: SqliteService,
          useValue: instance(mock(SqliteService)),
        },
      ],
    }).compileComponents();
  });

  // Setup Function
  function setup(creatingNew: boolean) {
    const handlerService = TestBed.inject(GameTeleHandlerService);
    (handlerService as any)._selected = `${id}`;
    handlerService.isNew = creatingNew;

    const queryService = TestBed.inject(MysqlQueryService);
    const querySpy = vi.spyOn(queryService, 'query').mockReturnValue(of([]));

    vi.spyOn(queryService, 'selectAll').mockReturnValue(of(creatingNew ? [] : [originalEntity]));
    const sqliteQueryService = TestBed.inject(SqliteQueryService);
    vi.spyOn(sqliteQueryService, 'getAllWorldMapAreas').mockResolvedValue([]);
    vi.spyOn(sqliteQueryService, 'getAllWorldMapOverlays').mockResolvedValue([]);
    vi.spyOn(sqliteQueryService, 'getAllDungeonMapFloors').mockResolvedValue([]);
    vi.spyOn(sqliteQueryService, 'getMapNameById').mockResolvedValue('Mock Map');

    const _fixture = TestBed.createComponent(GameTeleComponent);
    const page = new GameTelePage(_fixture);
    _fixture.autoDetectChanges(true);
    _fixture.detectChanges();
    return { page, querySpy, handlerService };
  }

  // Creating New Tests
  describe('Creating new', () => {
    it('should correctly initialise', () => {
      const { page, querySpy } = setup(true);
      page.expectQuerySwitchToBeHidden();
      page.expectFullQueryToBeShown();
      page.expectFullQueryToContain(expectedFullCreateQuery);
      querySpy.mockClear();
    });

    it('should correctly update the unsaved status', () => {
      const { page, handlerService } = setup(true);
      const field = 'name';
      expect(handlerService.isGameTeleUnsaved()).toBe(false);
      page.setInputValueById(field, 'ABC');
      expect(handlerService.isGameTeleUnsaved()).toBe(true);
      page.setInputValueById(field, '');
      expect(handlerService.isGameTeleUnsaved()).toBe(false);
    });

    it('changing a property and executing the query should correctly work', () => {
      const { page, querySpy } = setup(true);
      const expectedQuery =
        'DELETE FROM `game_tele` WHERE (`id` = 1);\n' +
        'INSERT INTO `game_tele` (`id`, `position_x`, `position_y`, `position_z`, `orientation`, `map`, `name`) VALUES\n' +
        "(1, 0, 0, 0, 0, 0, 'ABC');\n";

      querySpy.mockClear();

      page.setInputValueById('name', 'ABC');
      page.expectFullQueryToContain(expectedQuery);

      page.clickExecuteQuery();

      expect(querySpy).toHaveBeenCalledTimes(1);
      expect(querySpy.mock.calls.at(-1)[0]).toContain(expectedQuery);
    });
  });

  // Editing Existing Tests
  describe('Editing existing', () => {
    it('should correctly initialise', () => {
      const { page } = setup(false);
      page.expectDiffQueryToBeShown();
      page.expectDiffQueryToBeEmpty();
      page.expectFullQueryToContain(expectedFullCreateQuery);
    });

    it('changing all properties and executing the query should correctly work', () => {
      const { page, querySpy } = setup(false);
      const expectedQuery =
        "UPDATE `game_tele` SET `position_x` = 1, `position_y` = 2, `position_z` = 3, `orientation` = 4, `map` = 5, `name` = '6' " +
        'WHERE (`id` = 1);';
      querySpy.mockClear();

      page.setInputValueById('position_x', 1);
      page.setInputValueById('position_y', 2);
      page.setInputValueById('position_z', 3);
      page.setInputValueById('orientation', 4);
      page.setInputValueById('map', 5);
      page.setInputValueById('name', '6');
      page.expectDiffQueryToContain(expectedQuery);

      page.clickExecuteQuery();
      expect(querySpy).toHaveBeenCalledTimes(1);
      expect(querySpy.mock.calls.at(-1)[0]).toContain(expectedQuery);
    });

    it('changing values should correctly update the queries', () => {
      const { page, querySpy } = setup(false);
      page.setInputValueById('name', 'ABCD');
      page.expectDiffQueryToContain("UPDATE `game_tele` SET `name` = 'ABCD' WHERE (`id` = 1);");
      page.expectFullQueryToContain(
        'DELETE FROM `game_tele` WHERE (`id` = 1);\n' +
          'INSERT INTO `game_tele` (`id`, `position_x`, `position_y`, `position_z`, `orientation`, `map`, `name`) VALUES\n' +
          "(1, 0, 0, 0, 0, 0, 'ABCD');\n",
      );

      page.setInputValueById('position_x', 1.234);
      page.expectDiffQueryToContain("UPDATE `game_tele` SET `position_x` = 1.234, `name` = 'ABCD' WHERE (`id` = 1);");
      page.expectDiffQueryToUpdate('game_tele', { id: 1 }, { position_x: 1.234, name: 'ABCD' });
      page.expectFullQueryToContain(
        'DELETE FROM `game_tele` WHERE (`id` = 1);\n' +
          'INSERT INTO `game_tele` (`id`, `position_x`, `position_y`, `position_z`, `orientation`, `map`, `name`) VALUES\n' +
          "(1, 1.234, 0, 0, 0, 0, 'ABCD');\n",
      );

      querySpy.mockClear();
    });

    it('schema sweep: every editable field flows into the diff query', async () => {
      const { page } = setup(false);
      const written = await page.changeAllFieldsAsync(originalEntity);

      for (const field of Object.keys(written)) {
        page.expectDiffQueryToContain('`' + field + '`');
      }
    });

    it('shows an error toast when the save query fails', async () => {
      const { page, querySpy } = setup(false);
      page.setInputValueById('name', 'X');

      querySpy.mockReturnValue(throwError(() => new Error('mock SQL failure')));
      page.clickExecuteQuery();
      await page.whenReady();

      page.expectErrorToastVisible();
    });

    it('changing a value via MapSelector should correctly work', async () => {
      const { page } = setup(false);
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ m_ID: 530, m_MapName_lang1: 'Outland' }]));

      const result = await page.openSelectorAndPickRow('map', 0, { clickSearch: true });

      expect(result).toBe('530');
      page.expectDiffQueryToContain('`map` = 530');
    });

    it('shows the location on map 0', async () => {
      const { page } = setup(false);
      await tickAsync();
      await page.whenReady();

      expect(page.unmappedMapTitles()).toEqual(['Mock Map (0)']);
      expect(page.isNoMapDataShown()).toBe(false);
    });

    it('shows no location while the map field is empty', async () => {
      const { page } = setup(false);
      page.setInputValueById('map', '');
      await tickAsync();
      await page.whenReady();

      expect(page.unmappedMapTitles()).toEqual([]);
      expect(page.isNoMapDataShown()).toBe(true);
    });
  });
});
