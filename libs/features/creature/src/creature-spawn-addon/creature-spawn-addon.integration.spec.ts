import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { CreatureSpawnAddon } from '@keira/shared/acore-world-model';
import { MysqlQueryService, SqliteService } from '@keira/shared/db-layer';
import { MultiRowEditorPageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { ToastrModule } from 'ngx-toastr';
import { of } from 'rxjs';
import { instance, mock } from 'ts-mockito';
import { CreatureHandlerService } from '../creature-handler.service';
import { SaiCreatureHandlerService } from '../sai-creature-handler.service';
import { CreatureSpawnAddonComponent } from './creature-spawn-addon.component';
import { CreatureSpawnAddonService } from './creature-spawn-addon.service';

class CreatureSpawnAddonPage extends MultiRowEditorPageObject<CreatureSpawnAddonComponent> {}

describe('CreatureSpawnAddon integration tests', () => {
  const id = 1234;

  const originalRow0 = new CreatureSpawnAddon();
  const originalRow1 = new CreatureSpawnAddon();
  const originalRow2 = new CreatureSpawnAddon();
  originalRow0.guid = 0;
  originalRow1.guid = 1;
  originalRow2.guid = 2;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastrModule.forRoot(), ModalDirective, CreatureSpawnAddonComponent, TranslateTestingModule],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        CreatureHandlerService,
        SaiCreatureHandlerService,
        { provide: SqliteService, useValue: instance(mock(SqliteService)) },
      ],
    }).compileComponents();
  });

  function setup(creatingNew: boolean) {
    const handlerService = TestBed.inject(CreatureHandlerService);
    handlerService['_selected'] = `${id}`;
    handlerService.isNew = creatingNew;

    const queryService = TestBed.inject(MysqlQueryService);
    vi.spyOn(queryService, 'query').mockReturnValue(of([]));

    vi.spyOn(TestBed.inject(CreatureSpawnAddonService), 'selectQuery').mockReturnValue(
      of(creatingNew ? [] : [originalRow0, originalRow1, originalRow2]),
    );

    const fixture = TestBed.createComponent(CreatureSpawnAddonComponent);
    // component = fixture.componentInstance;
    const page = new CreatureSpawnAddonPage(fixture);
    fixture.autoDetectChanges(true);
    fixture.detectChanges();
    return { fixture, queryService, handlerService, page };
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
      expect(page.getInputById('path_id').disabled).toBe(true);
      expect(page.getInputById('mount').disabled).toBe(true);
      expect(page.getDebugElementByCss<HTMLSelectElement>('#bytes1 select').nativeElement.disabled).toBe(true);
      expect(page.getDebugElementByCss<HTMLSelectElement>('#bytes2 select').nativeElement.disabled).toBe(true);
      expect(page.getDebugElementByCss<HTMLSelectElement>('#emote select').nativeElement.disabled).toBe(true);
      expect(page.getInputById('visibilityDistanceType').disabled).toBe(true);
      expect(page.getInputById('auras').disabled).toBe(true);
      expect(page.getEditorTableRowsCount()).toBe(0);
      expect(handlerService.isCreatureSpawnAddonUnsaved()).toBe(false);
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
        'DELETE FROM `creature_addon` WHERE (`guid` IN (0, 1, 2));\n' +
          'INSERT INTO `creature_addon` (`guid`, `path_id`, `mount`, `bytes1`, `bytes2`, `emote`, `visibilityDistanceType`, `auras`) VALUES\n' +
          "(0, 0, 0, 0, 0, 0, 0, ''),\n" +
          "(1, 0, 0, 0, 0, 0, 0, ''),\n" +
          "(2, 0, 0, 0, 0, 0, 0, '');",
      );
      expect(page.getEditorTableRowsCount()).toBe(3);
    });

    it('should preview the emote of the selected row', () => {
      const { page } = setup(false);
      expect(page.query<HTMLElement>('.emote-preview-emote').textContent?.trim()).toBe('ONESHOT_NONE');
    });

    it('deleting rows should correctly work', () => {
      const { page } = setup(false);
      page.deleteRow(1);
      expect(page.getEditorTableRowsCount()).toBe(2);
      page.expectDiffQueryToContain('DELETE FROM `creature_addon` WHERE (`guid` IN (1));');
      page.expectFullQueryToContain(
        'DELETE FROM `creature_addon` WHERE (`guid` IN (0, 2));\n' +
          'INSERT INTO `creature_addon` (`guid`, `path_id`, `mount`, `bytes1`, `bytes2`, `emote`, `visibilityDistanceType`, `auras`) VALUES\n' +
          "(0, 0, 0, 0, 0, 0, 0, ''),\n" +
          "(2, 0, 0, 0, 0, 0, 0, '');",
      );

      page.deleteRow(1);
      expect(page.getEditorTableRowsCount()).toBe(1);
      page.expectDiffQueryToContain('DELETE FROM `creature_addon` WHERE (`guid` IN (1, 2));');
      page.expectFullQueryToContain(
        'DELETE FROM `creature_addon` WHERE (`guid` IN (0));\n' +
          'INSERT INTO `creature_addon` (`guid`, `path_id`, `mount`, `bytes1`, `bytes2`, `emote`, `visibilityDistanceType`, `auras`) VALUES\n' +
          "(0, 0, 0, 0, 0, 0, 0, '');",
      );

      page.deleteRow(0);
      expect(page.getEditorTableRowsCount()).toBe(0);
      page.expectDiffQueryToContain('DELETE FROM `creature_addon` WHERE (`guid` IN (0, 1, 2));');
      page.expectFullQueryToBeEmpty();
    });

    it('editing existing rows should correctly work', () => {
      const { page } = setup(false);
      page.clickRowOfDatatable(1);
      page.setInputValueById('path_id', 1);

      page.clickRowOfDatatable(2);
      page.setInputValueById('mount', 2);

      page.expectDiffQueryToContain(
        'DELETE FROM `creature_addon` WHERE (`guid` IN (1, 2));\n' +
          'INSERT INTO `creature_addon` (`guid`, `path_id`, `mount`, `bytes1`, `bytes2`, `emote`, `visibilityDistanceType`, `auras`) VALUES\n' +
          "(1, 1, 0, 0, 0, 0, 0, ''),\n" +
          "(2, 0, 2, 0, 0, 0, 0, '');",
      );
      page.expectFullQueryToContain(
        'DELETE FROM `creature_addon` WHERE (`guid` IN (0, 1, 2));\n' +
          'INSERT INTO `creature_addon` (`guid`, `path_id`, `mount`, `bytes1`, `bytes2`, `emote`, `visibilityDistanceType`, `auras`) VALUES\n' +
          "(0, 0, 0, 0, 0, 0, 0, ''),\n" +
          "(1, 1, 0, 0, 0, 0, 0, ''),\n" +
          "(2, 0, 2, 0, 0, 0, 0, '');",
      );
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
  });
});
