import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MysqlQueryService, SqliteQueryService, SqliteService } from '@keira/shared/db-layer';
import { MultiRowEditorPageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { GameobjectSpawn } from '@keira/shared/acore-world-model';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { tickAsync } from 'ngx-page-object-model';
import { ToastrModule } from 'ngx-toastr';
import { of, throwError } from 'rxjs';
import { GameobjectHandlerService } from '../gameobject-handler.service';
import { SaiGameobjectHandlerService } from '../sai-gameobject-handler.service';
import { GameobjectSpawnComponent } from './gameobject-spawn.component';
import { instance, mock } from 'ts-mockito';

class GameobjectSpawnPage extends MultiRowEditorPageObject<GameobjectSpawnComponent> {
  unmappedPointButtons(): HTMLButtonElement[] {
    return this.getAllDebugElementsByTestId<HTMLButtonElement>('unmapped-point-button').map((btn) => btn.nativeElement);
  }
}

describe('GameobjectSpawn integration tests', () => {
  const id = 1234;

  const originalRow0 = new GameobjectSpawn();
  const originalRow1 = new GameobjectSpawn();
  const originalRow2 = new GameobjectSpawn();
  originalRow0.id = originalRow1.id = originalRow2.id = id;
  originalRow0.guid = 0;
  originalRow1.guid = 1;
  originalRow2.guid = 2;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastrModule.forRoot(), ModalDirective, GameobjectSpawnComponent, TranslateTestingModule],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        GameobjectHandlerService,
        SaiGameobjectHandlerService,
        TranslateTestingModule,
        { provide: SqliteService, useValue: instance(mock(SqliteService)) },
      ],
    }).compileComponents();
  });

  function setup(creatingNew: boolean) {
    const handlerService = TestBed.inject(GameobjectHandlerService);
    handlerService['_selected'] = `${id}`;
    handlerService.isNew = creatingNew;

    const queryService = TestBed.inject(MysqlQueryService);
    const querySpy = vi.spyOn(queryService, 'query').mockReturnValue(of([]));

    vi.spyOn(queryService, 'selectAll').mockReturnValue(of(creatingNew ? [] : [originalRow0, originalRow1, originalRow2]));
    const sqliteQueryService = TestBed.inject(SqliteQueryService);
    vi.spyOn(sqliteQueryService, 'getAllWorldMapAreas').mockResolvedValue([]);
    vi.spyOn(sqliteQueryService, 'getAllWorldMapOverlays').mockResolvedValue([]);
    vi.spyOn(sqliteQueryService, 'getAllDungeonMapFloors').mockResolvedValue([]);
    vi.spyOn(sqliteQueryService, 'getMapNameById').mockResolvedValue('Mock Map');

    const fixture = TestBed.createComponent(GameobjectSpawnComponent);
    const page = new GameobjectSpawnPage(fixture);
    fixture.autoDetectChanges(true);
    fixture.detectChanges();
    return { fixture, queryService, querySpy, handlerService, page };
  }

  describe('Creating new', () => {
    it('should correctly initialise', () => {
      const { page } = setup(true);
      page.expectDiffQueryToBeEmpty();
      page.expectFullQueryToBeEmpty();
      expect(page.formError.hidden).toBe(true);
      expect(page.addNewRowBtn.disabled).toBe(false);
      expect(page.deleteSelectedRowBtn.disabled).toBe(true);
      expect(page.getInputById('guid').disabled).toBe(true);
      expect(page.getInputById('map').disabled).toBe(true);
      expect(page.getInputById('zoneId').disabled).toBe(true);
      expect(page.getInputById('areaId').disabled).toBe(true);
      expect(page.getInputById('spawnMask').disabled).toBe(true);
      expect(page.getInputById('phaseMask').disabled).toBe(true);
      expect(page.getInputById('position_x').disabled).toBe(true);
      expect(page.getInputById('position_y').disabled).toBe(true);
      expect(page.getInputById('position_z').disabled).toBe(true);
      expect(page.getInputById('orientation').disabled).toBe(true);
      expect(page.getInputById('rotation0').disabled).toBe(true);
      expect(page.getInputById('rotation1').disabled).toBe(true);
      expect(page.getInputById('rotation2').disabled).toBe(true);
      expect(page.getInputById('rotation3').disabled).toBe(true);
      expect(page.getInputById('spawntimesecs').disabled).toBe(true);
      expect(page.getInputById('animprogress').disabled).toBe(true);
      expect(page.getInputById('state').disabled).toBe(true);
      expect(page.getInputById('ScriptName').disabled).toBe(true);
      expect(page.getEditorTableRowsCount()).toBe(0);
    });

    it('should correctly update the unsaved status', () => {
      const { handlerService, page } = setup(true);
      expect(handlerService.isGameobjectSpawnUnsaved()).toBe(false);
      page.addNewRow();
      expect(handlerService.isGameobjectSpawnUnsaved()).toBe(true);
      page.deleteRow();
      expect(handlerService.isGameobjectSpawnUnsaved()).toBe(false);
    });

    it('adding new rows and executing the query should correctly work', () => {
      const { querySpy, page } = setup(true);
      const expectedQuery =
        'DELETE FROM `gameobject` WHERE (`id` = ' +
        id +
        ') AND (`guid` IN (0, 1, 2));\n' +
        'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
        '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
        '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
        '(0, ' +
        id +
        ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
        '(1, ' +
        id +
        ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
        '(2, ' +
        id +
        ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n";

      querySpy.mockClear();

      page.addNewRow();
      expect(page.getEditorTableRowsCount()).toBe(1);
      page.addNewRow();
      expect(page.getEditorTableRowsCount()).toBe(2);
      page.addNewRow();
      expect(page.getEditorTableRowsCount()).toBe(3);
      page.expectDiffQueryToContain(expectedQuery);

      page.clickExecuteQuery();
      expect(querySpy).toHaveBeenCalledTimes(1);
      expect(querySpy.mock.calls.at(-1)[0]).toContain(expectedQuery);
    });

    it('adding a row and changing its values should correctly update the queries', () => {
      const { page } = setup(true);
      page.addNewRow();
      page.expectDiffQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ') AND (`guid` IN (0));\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );

      page.expectFullQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ');\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );

      page.setInputValueById('map', '1');
      page.expectDiffQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ') AND (`guid` IN (0));\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ');\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );

      page.setInputValueById('zoneId', '2');
      page.expectDiffQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ') AND (`guid` IN (0));\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 1, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ');\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 1, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );

      page.setInputValueById('guid', '123');
      page.expectDiffQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ') AND (`guid` IN (123));\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(123, ' +
          id +
          ", 1, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ');\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(123, ' +
          id +
          ", 1, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
    });

    it('adding a row changing its values and duplicate it should correctly update the queries', () => {
      const { page } = setup(true);
      page.addNewRow();
      page.setInputValueById('map', '1');
      page.setInputValueById('zoneId', '2');
      page.setInputValueById('guid', '123');
      page.duplicateSelectedRow();

      page.expectDiffQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ') AND (`guid` IN (123, 0));\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(123, ' +
          id +
          ", 1, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(0, ' +
          id +
          ", 1, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ');\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(123, ' +
          id +
          ", 1, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(0, ' +
          id +
          ", 1, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
    });
  });

  describe('Editing existing', () => {
    it('should correctly initialise', () => {
      const { page } = setup(false);
      expect(page.formError.hidden).toBe(true);
      page.expectDiffQueryToBeShown();
      page.expectDiffQueryToBeEmpty();
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ');\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(1, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(2, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
      expect(page.getEditorTableRowsCount()).toBe(3);
    });

    it('deleting rows should correctly work', () => {
      const { page } = setup(false);
      page.deleteRow(1);
      expect(page.getEditorTableRowsCount()).toBe(2);
      page.expectDiffQueryToContain('DELETE FROM `gameobject` WHERE (`id` = ' + id + ') AND (`guid` IN (1));');
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ');\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(2, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );

      page.deleteRow(1);
      expect(page.getEditorTableRowsCount()).toBe(1);
      page.expectDiffQueryToContain('DELETE FROM `gameobject` WHERE (`id` = ' + id + ') AND (`guid` IN (1, 2));\n');
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ');\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );

      page.deleteRow(0);
      expect(page.getEditorTableRowsCount()).toBe(0);
      page.expectDiffQueryToContain('DELETE FROM `gameobject` WHERE `id` = ' + id + ';');
      page.expectFullQueryToBeEmpty();
    });

    it('editing existing rows should correctly work', () => {
      const { page } = setup(false);
      page.clickRowOfDatatable(1);
      page.setInputValueById('map', 1);

      page.clickRowOfDatatable(2);
      page.setInputValueById('zoneId', 2);

      page.expectDiffQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ') AND (`guid` IN (1, 2));\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(1, ' +
          id +
          ", 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(2, ' +
          id +
          ", 0, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ');\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(1, ' +
          id +
          ", 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(2, ' +
          id +
          ", 0, 2, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
    });

    it('combining add, edit and delete should correctly work', () => {
      const { page } = setup(false);
      page.addNewRow();
      expect(page.getEditorTableRowsCount()).toBe(4);

      page.clickRowOfDatatable(1);
      page.setInputValueById('zoneId', 10);
      expect(page.getEditorTableRowsCount()).toBe(4);

      page.deleteRow(2);
      expect(page.getEditorTableRowsCount()).toBe(3);

      page.expectDiffQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ') AND (`guid` IN (1, 2, 3));\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(1, ' +
          id +
          ", 0, 10, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(3, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject` WHERE (`id` = ' +
          id +
          ');\n' +
          'INSERT INTO `gameobject` (`guid`, `id`, `map`, `zoneId`, `areaId`, `spawnMask`, `phaseMask`, ' +
          '`position_x`, `position_y`, `position_z`, `orientation`, `rotation0`, `rotation1`, `rotation2`, `rotation3`, ' +
          '`spawntimesecs`, `animprogress`, `state`, `ScriptName`, `VerifiedBuild`, `Comment`) VALUES\n' +
          '(0, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(1, ' +
          id +
          ", 0, 10, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, ''),\n" +
          '(3, ' +
          id +
          ", 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 0, '');\n",
      );
    });

    it('using the same row id for multiple rows should correctly show an error', () => {
      const { page } = setup(false);
      page.clickRowOfDatatable(2);
      page.setInputValueById('guid', 0);

      page.expectUniqueError();
    });

    it('schema sweep: every editable field flows into the diff query', async () => {
      const { page } = setup(false);
      page.clickRowOfDatatable(0);
      await page.whenReady();

      const written = await page.changeAllFieldsAsync(originalRow0, ['VerifiedBuild', 'id', 'guid']);

      for (const field of Object.keys(written)) {
        page.expectDiffQueryToContain('`' + field + '`');
      }
    });

    it('shows an error toast when the save query fails', async () => {
      const { querySpy, page } = setup(false);
      page.clickRowOfDatatable(1);
      page.setInputValueById('map', 1);

      querySpy.mockReturnValue(throwError(() => new Error('mock SQL failure')));
      page.clickExecuteQuery();
      await page.whenReady();

      page.expectErrorToastVisible();
    });

    it('changing a value via MapSelector should correctly work', async () => {
      const { page } = setup(false);
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ m_ID: 5, m_MapName_lang: 'Mock Map' }]));

      page.clickRowOfDatatable(0);
      await page.whenReady();

      const result = await page.openSelectorAndPickRow('map', 0, { clickSearch: true });

      expect(result).toBe('5');
      page.expectDiffQueryToContain('`map`');
    });

    it('changing a value via AreaSelector should correctly work', async () => {
      const { page } = setup(false);
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ m_ID: 123, m_ParentAreaID: 456, m_AreaName_lang: 'Mock Area' }]));

      page.clickRowOfDatatable(0);
      await page.whenReady();

      const result = await page.openSelectorAndPickRow('areaId', 0, { clickSearch: true });

      expect(result).toBe('123');
      page.expectDiffQueryToContain('`areaId`');
    });

    it('changing a value via FlagsSelector on spawnMask should correctly work', async () => {
      const { page } = setup(false);
      page.clickRowOfDatatable(0);
      await page.whenReady();

      const result = await page.openFlagsAndToggle('spawnMask', [1]);

      // spawnMask defaults to 1; toggling bit 1 should produce 3.
      expect(result).toBe(3);
      page.expectDiffQueryToContain('`spawnMask`');
    });

    it('changing a value via FlagsSelector on phaseMask should correctly work', async () => {
      const { page } = setup(false);
      page.clickRowOfDatatable(0);
      await page.whenReady();

      const result = await page.openFlagsAndToggle('phaseMask', [1]);

      // phaseMask defaults to 1; toggling bit 1 should produce 3.
      expect(result).toBe(3);
      page.expectDiffQueryToContain('`phaseMask`');
    });

    it('clicking a map pin should select the matching spawn row', () => {
      const { fixture } = setup(false);
      const component = fixture.componentInstance;
      const selectSpy = vi.spyOn(component['editorService'], 'onRowSelection');

      component.onMapPinClick({ mapId: 0, x: 0, y: 0, guid: 2 });
      expect(selectSpy).toHaveBeenCalledTimes(1);
      expect(component['editorService'].selectedRowId).toBe(2);

      selectSpy.mockClear();
      component.onMapPinClick({ mapId: 0, x: 0, y: 0, guid: 999 });
      expect(selectSpy).not.toHaveBeenCalled();
    });

    it('clicking a spawn in the coordinate list should select its row', async () => {
      // no map area is mocked, so every spawn is listed by its coordinates instead of drawn as a pin
      const { page } = setup(false);
      await tickAsync();
      await page.whenReady();
      const buttons = page.unmappedPointButtons();
      expect(buttons.map((btn) => btn.textContent?.trim())).toEqual(['GUID 0 X: 0, Y: 0', 'GUID 1 X: 0, Y: 0', 'GUID 2 X: 0, Y: 0']);

      page.clickElement(buttons[2]);
      await page.whenReady();

      expect(page.getInputById('guid').value).toBe('2');
      expect(page.deleteSelectedRowBtn.disabled).toBe(false);
    });
  });
});
