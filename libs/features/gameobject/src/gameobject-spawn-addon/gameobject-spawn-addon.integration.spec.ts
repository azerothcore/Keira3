import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MysqlQueryService, SqliteService } from '@keira/shared/db-layer';
import { MultiRowEditorPageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { GameobjectSpawnAddon } from '@keira/shared/acore-world-model';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { ToastrModule } from 'ngx-toastr';
import { of, throwError } from 'rxjs';
import { GameobjectHandlerService } from '../gameobject-handler.service';
import { SaiGameobjectHandlerService } from '../sai-gameobject-handler.service';
import { GameobjectSpawnAddonComponent } from './gameobject-spawn-addon.component';
import { GameobjectSpawnAddonService } from './gameobject-spawn-addon.service';
import { instance, mock } from 'ts-mockito';

class GameobjectSpawnAddonPage extends MultiRowEditorPageObject<GameobjectSpawnAddonComponent> {}

describe('GameobjectSpawnAddon integration tests', () => {
  const id = 1234;

  const originalRow0 = new GameobjectSpawnAddon();
  const originalRow1 = new GameobjectSpawnAddon();
  const originalRow2 = new GameobjectSpawnAddon();
  originalRow0.guid = 0;
  originalRow1.guid = 1;
  originalRow2.guid = 2;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastrModule.forRoot(), ModalDirective, GameobjectSpawnAddonComponent, TranslateTestingModule],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        GameobjectHandlerService,
        SaiGameobjectHandlerService,
        { provide: SqliteService, useValue: instance(mock(SqliteService)) },
      ],
    }).compileComponents();
  });

  function setup(creatingNew: boolean, rows: GameobjectSpawnAddon[] = [originalRow0, originalRow1, originalRow2]) {
    const handlerService = TestBed.inject(GameobjectHandlerService);
    handlerService['_selected'] = `${id}`;
    handlerService.isNew = creatingNew;

    const queryService = TestBed.inject(MysqlQueryService);
    const querySpy = vi.spyOn(queryService, 'query').mockReturnValue(of([]));

    vi.spyOn(TestBed.inject(GameobjectSpawnAddonService), 'selectQuery').mockReturnValue(of(creatingNew ? [] : rows));

    const fixture = TestBed.createComponent(GameobjectSpawnAddonComponent);
    const component = fixture.componentInstance;
    const page = new GameobjectSpawnAddonPage(fixture);
    fixture.autoDetectChanges(true);
    fixture.detectChanges();

    return { component, fixture, queryService, querySpy, handlerService, page };
  }

  describe('Creating new', () => {
    it('should correctly initialise', () => {
      const { handlerService, page } = setup(true);
      page.expectDiffQueryToBeEmpty();
      page.expectFullQueryToBeEmpty();
      expect(page.formError.hidden).toBe(true);
      expect(page.addNewRowBtn.disabled).toBe(true); // because ADD feature is missing
      expect(page.deleteSelectedRowBtn.disabled).toBe(true);
      expect(page.getInputById('guid').disabled).toBe(true);
      expect(page.getInputById('parent_rotation0').disabled).toBe(true);
      expect(page.getInputById('parent_rotation1').disabled).toBe(true);
      expect(page.getInputById('parent_rotation2').disabled).toBe(true);
      expect(page.getInputById('parent_rotation3').disabled).toBe(true);
      expect(page.getInputById('invisibilityType').disabled).toBe(true);
      expect(page.getInputById('invisibilityValue').disabled).toBe(true);
      expect(page.getEditorTableRowsCount()).toBe(0);
      expect(handlerService.isGameobjectSpawnAddonUnsaved()).toBe(false);
    });

    // it('adding new rows and executing the query should correctly work', () => {
    //  // Missing feature: ADD
    // });

    // it('adding a row and changing its values should correctly update the queries', () => {
    //   // Missing feature: ADD
    // });
  });

  describe('Editing existing', () => {
    it('should correctly initialise', () => {
      const { page } = setup(false);
      expect(page.formError.hidden).toBe(true);
      page.expectDiffQueryToBeShown();
      page.expectDiffQueryToBeEmpty();
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject_addon` WHERE (`guid` IN (0, 1, 2));\n' +
          'INSERT INTO `gameobject_addon` (`guid`, `parent_rotation0`, `parent_rotation1`, `parent_rotation2`, `parent_rotation3`, `invisibilityType`, `invisibilityValue`) VALUES\n' +
          '(0, 0, 0, 0, 1, 0, 0),\n' +
          '(1, 0, 0, 0, 1, 0, 0),\n' +
          '(2, 0, 0, 0, 1, 0, 0);',
      );
      expect(page.getEditorTableRowsCount()).toBe(3);
    });

    it('deleting rows should correctly work', () => {
      const { page } = setup(false);
      page.deleteRow(1);
      expect(page.getEditorTableRowsCount()).toBe(2);
      page.expectDiffQueryToContain('DELETE FROM `gameobject_addon` WHERE (`guid` IN (1));');
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject_addon` WHERE (`guid` IN (0, 2));\n' +
          'INSERT INTO `gameobject_addon` (`guid`, `parent_rotation0`, `parent_rotation1`, `parent_rotation2`, `parent_rotation3`, `invisibilityType`, `invisibilityValue`) VALUES\n' +
          '(0, 0, 0, 0, 1, 0, 0),\n' +
          '(2, 0, 0, 0, 1, 0, 0);',
      );

      page.deleteRow(1);
      expect(page.getEditorTableRowsCount()).toBe(1);
      page.expectDiffQueryToContain('DELETE FROM `gameobject_addon` WHERE (`guid` IN (1, 2));');
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject_addon` WHERE (`guid` IN (0));\n' +
          'INSERT INTO `gameobject_addon` (`guid`, `parent_rotation0`, `parent_rotation1`, `parent_rotation2`, `parent_rotation3`, `invisibilityType`, `invisibilityValue`) VALUES\n' +
          '(0, 0, 0, 0, 1, 0, 0);',
      );

      page.deleteRow(0);
      expect(page.getEditorTableRowsCount()).toBe(0);
      page.expectDiffQueryToContain('DELETE FROM `gameobject_addon` WHERE (`guid` IN (0, 1, 2));');
      page.expectFullQueryToBeEmpty();
    });

    it('editing existing rows should correctly work', () => {
      const { page } = setup(false);
      page.clickRowOfDatatable(1);
      page.setInputValueById('invisibilityType', 1);

      page.clickRowOfDatatable(2);
      page.setInputValueById('invisibilityValue', 2);

      page.expectDiffQueryToContain(
        'DELETE FROM `gameobject_addon` WHERE (`guid` IN (1, 2));\n' +
          'INSERT INTO `gameobject_addon` (`guid`, `parent_rotation0`, `parent_rotation1`, `parent_rotation2`, `parent_rotation3`, `invisibilityType`, `invisibilityValue`) VALUES\n' +
          '(1, 0, 0, 0, 1, 1, 0),\n' +
          '(2, 0, 0, 0, 1, 0, 2);',
      );
      page.expectFullQueryToContain(
        'DELETE FROM `gameobject_addon` WHERE (`guid` IN (0, 1, 2));\n' +
          'INSERT INTO `gameobject_addon` (`guid`, `parent_rotation0`, `parent_rotation1`, `parent_rotation2`, `parent_rotation3`, `invisibilityType`, `invisibilityValue`) VALUES\n' +
          '(0, 0, 0, 0, 1, 0, 0),\n' +
          '(1, 0, 0, 0, 1, 1, 0),\n' +
          '(2, 0, 0, 0, 1, 0, 2);',
      );
    });

    it('editing a field should keep the parent rotation of every row', () => {
      const rotation = { parent_rotation0: 0.1, parent_rotation1: -0.1, parent_rotation2: 0.7, parent_rotation3: -0.7 };
      const { page } = setup(false, [
        { ...originalRow0, ...rotation },
        { ...originalRow1, ...rotation },
      ]);
      page.clickRowOfDatatable(0);
      page.setInputValueById('invisibilityValue', 5);

      page.expectDiffQueryToContain('(0, 0.1, -0.1, 0.7, -0.7, 0, 5);');
      page.expectFullQueryToContain('(0, 0.1, -0.1, 0.7, -0.7, 0, 5),\n' + '(1, 0.1, -0.1, 0.7, -0.7, 0, 0);');
    });

    // it('combining add, edit and delete should correctly work', () => {
    //   // Missing feature: ADD
    // });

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

      const written = await page.changeAllFieldsAsync(originalRow0, ['guid']);

      for (const field of Object.keys(written)) {
        page.expectDiffQueryToContain('`' + field + '`');
      }
    });

    it('shows an error toast when the save query fails', async () => {
      const { querySpy, page } = setup(false);
      page.clickRowOfDatatable(1);
      page.setInputValueById('invisibilityValue', 5);

      querySpy.mockReturnValue(throwError(() => new Error('mock SQL failure')));
      page.clickExecuteQuery();
      await page.whenReady();

      page.expectErrorToastVisible();
    });

    it('changing a value via SingleValueSelector on invisibilityType should correctly work', async () => {
      const { page } = setup(false);
      page.clickRowOfDatatable(0);
      await page.whenReady();

      const result = await page.openSelectorAndPickRow('invisibilityType', 1);

      expect(result).toBeTruthy();
      page.expectDiffQueryToContain('`invisibilityType`');
    });
  });
});
