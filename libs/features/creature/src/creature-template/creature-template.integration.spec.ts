import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { CreatureTemplate } from '@keira/shared/acore-world-model';
import { KEIRA_APP_CONFIG_TOKEN, KEIRA_MOCK_CONFIG } from '@keira/shared/config';
import { MysqlQueryService, SqliteQueryService, SqliteService } from '@keira/shared/db-layer';
import { EditorPageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { ClipboardService } from 'ngx-clipboard';
import { ToastrModule } from 'ngx-toastr';
import { of, throwError } from 'rxjs';
import { instance, mock } from 'ts-mockito';
import { CreatureHandlerService } from '../creature-handler.service';
import { SaiCreatureHandlerService } from '../sai-creature-handler.service';
import { CreatureExportService } from './creature-export.service';
import { CreatureTemplateComponent } from './creature-template.component';

class CreatureTemplatePage extends EditorPageObject<CreatureTemplateComponent> {}

describe('CreatureTemplate integration tests', () => {
  const id = 1234;
  const expectedFullCreateQuery =
    'DELETE FROM `creature_template` WHERE (`entry` = 1234);\n' +
    'INSERT INTO `creature_template` (`entry`, `difficulty_entry_1`, `difficulty_entry_2`, `difficulty_entry_3`, ' +
    '`KillCredit1`, `KillCredit2`, `name`, `subname`, ' +
    '`IconName`, `gossip_menu_id`, `minlevel`, `maxlevel`, `exp`, `faction`, `npcflag`, `speed_walk`, `speed_run`, `speed_swim`, `speed_flight`, `detection_range`, ' +
    '`rank`, `dmgschool`, `DamageModifier`, `BaseAttackTime`, `RangeAttackTime`, `BaseVariance`, `RangeVariance`, ' +
    '`unit_class`, `unit_flags`, `unit_flags2`, `dynamicflags`, `family`, ' +
    '`type`, `type_flags`, `lootid`, `pickpocketloot`, `skinloot`, `PetSpellDataId`, `VehicleId`, `mingold`, ' +
    '`maxgold`, `AIName`, `MovementType`, `HoverHeight`, `HealthModifier`, `ManaModifier`, `ArmorModifier`, `ExperienceModifier`, ' +
    '`RacialLeader`, `movementId`, `RegenHealth`, `CreatureImmunitiesId`, ' +
    '`flags_extra`, `ScriptName`, `VerifiedBuild`) VALUES\n' +
    "(1234, 0, 0, 0, 0, 0, '', '', '', 0, 1, 1, 0, 0, 0, 1, 1.14286, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, " +
    "0, 0, 0, 0, 0, 0, 0, 0, '', 0, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0, '', 0);\n";

  const originalEntity = new CreatureTemplate();
  originalEntity.entry = id;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastrModule.forRoot(), ModalDirective, CreatureTemplateComponent, TranslateTestingModule],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: KEIRA_APP_CONFIG_TOKEN, useValue: KEIRA_MOCK_CONFIG },
        CreatureHandlerService,
        SaiCreatureHandlerService,
        { provide: SqliteService, useValue: instance(mock(SqliteService)) },
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  function setup(creatingNew: boolean) {
    const handlerService = TestBed.inject(CreatureHandlerService);
    handlerService['_selected'] = `${id}`;
    handlerService.isNew = creatingNew;

    const queryService = TestBed.inject(MysqlQueryService);
    const querySpy = vi.spyOn(queryService, 'query').mockReturnValue(of([]));

    vi.spyOn(queryService, 'selectAll').mockReturnValue(of(creatingNew ? [] : [originalEntity]));

    const sqliteQueryService = TestBed.inject(SqliteQueryService);
    const getFactionNameByIdSpy = vi
      .spyOn(sqliteQueryService, 'getFactionNameById')
      .mockImplementation((factionId) => Promise.resolve(`Mock Faction ${factionId}`));

    const fixture = TestBed.createComponent(CreatureTemplateComponent);
    const page = new CreatureTemplatePage(fixture);
    fixture.autoDetectChanges(true);
    fixture.detectChanges();
    return { fixture, queryService, querySpy, handlerService, page, getFactionNameByIdSpy };
  }

  describe('Creating new', () => {
    it('should correctly initialise', () => {
      const { page } = setup(true);
      page.expectQuerySwitchToBeHidden();
      page.expectFullQueryToBeShown();
      page.expectFullQueryToContain(expectedFullCreateQuery);
      expect(page.query('#export-creature-sql-btn', false)).toBeNull();
    });

    it('changing a property and executing the query should correctly work', () => {
      const { querySpy, page } = setup(true);
      const expectedQuery =
        'DELETE FROM `creature_template` WHERE (`entry` = 1234);\n' +
        'INSERT INTO `creature_template` (`entry`, `difficulty_entry_1`, `difficulty_entry_2`, `difficulty_entry_3`, ' +
        '`KillCredit1`, `KillCredit2`, `name`, `subname`, `IconName`, ' +
        '`gossip_menu_id`, `minlevel`, `maxlevel`, `exp`, `faction`, `npcflag`, `speed_walk`, `speed_run`, `speed_swim`, `speed_flight`, `detection_range`, ' +
        '`rank`, `dmgschool`, `DamageModifier`, `BaseAttackTime`, `RangeAttackTime`, `BaseVariance`, ' +
        '`RangeVariance`, `unit_class`, `unit_flags`, `unit_flags2`, `dynamicflags`, `family`, ' +
        '`type`, `type_flags`, ' +
        '`lootid`, `pickpocketloot`, `skinloot`, `PetSpellDataId`, `VehicleId`, `mingold`, `maxgold`, ' +
        '`AIName`, `MovementType`, `HoverHeight`, `HealthModifier`, `ManaModifier`, `ArmorModifier`, `ExperienceModifier`, `RacialLeader`, ' +
        '`movementId`, `RegenHealth`, `CreatureImmunitiesId`, `flags_extra`, `ScriptName`, `VerifiedBuild`) VALUES\n' +
        "(1234, 0, 0, 0, 0, 0, 'Shin', '', '', 0, 1, 1, 0, 0, 0, 1, 1.14286, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0," +
        " 0, 0, 0, 0, 0, 0, 0, 0, '', 0, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0, '', 0);";

      querySpy.mockClear();

      page.setInputValueById('name', 'Shin');
      page.expectFullQueryToContain(expectedQuery);

      page.clickExecuteQuery();

      expect(querySpy).toHaveBeenCalledTimes(1);
      expect(querySpy.mock.calls.at(-1)[0]).toContain(expectedQuery);
    });

    it('should correctly update the unsaved status', () => {
      const { handlerService, page } = setup(true);
      const field = 'difficulty_entry_1';
      expect(handlerService.isCreatureTemplateUnsaved()).toBe(false);
      page.setInputValueById(field, 3);
      expect(handlerService.isCreatureTemplateUnsaved()).toBe(true);
      page.setInputValueById(field, 0);
      expect(handlerService.isCreatureTemplateUnsaved()).toBe(false);
    });
  });

  describe('Editing existing', () => {
    it('should correctly initialise', () => {
      const { page } = setup(false);
      page.expectDiffQueryToBeShown();
      page.expectDiffQueryToBeEmpty();
      page.expectFullQueryToContain(expectedFullCreateQuery);
      expect(page.query('#export-creature-sql-btn')).toBeTruthy();
    });

    it('changing all properties and executing the query should correctly work', async () => {
      const { querySpy, page } = setup(false);
      const expectedQuery =
        'UPDATE `creature_template` SET ' +
        '`difficulty_entry_1` = 1, `difficulty_entry_2` = 1, `difficulty_entry_3` = 2, `KillCredit1` = 3, `KillCredit2` = 4, ' +
        "`name` = '5', `subname` = '6', `IconName` = 'Directions', `gossip_menu_id` = 8, `minlevel` = 9, `maxlevel` = 10, " +
        '`exp` = 1, `faction` = 12, `npcflag` = 13, `speed_walk` = 14, `speed_run` = 15, `speed_swim` = 16, ' +
        '`speed_flight` = 17, `detection_range` = 18, `rank` = 1, `dmgschool` = 1, `DamageModifier` = 21, ' +
        '`BaseAttackTime` = 22, `RangeAttackTime` = 23, `BaseVariance` = 24, `RangeVariance` = 25, `unit_class` = 2, ' +
        '`unit_flags` = 27, `unit_flags2` = 28, `dynamicflags` = 29, `family` = 1, `type` = 1, ' +
        '`type_flags` = 32, `lootid` = 33, `pickpocketloot` = 34, `skinloot` = 35, ' +
        "`PetSpellDataId` = 36, `VehicleId` = 37, `mingold` = 38, `maxgold` = 39, `AIName` = '40', " +
        '`MovementType` = 1, `HoverHeight` = 42, `HealthModifier` = 43, `ManaModifier` = 44, `ArmorModifier` = 45, ' +
        '`ExperienceModifier` = 46, `RacialLeader` = 1, `movementId` = 48, `RegenHealth` = 0, `CreatureImmunitiesId` = 50, ' +
        "`flags_extra` = 51, `ScriptName` = '52' WHERE (`entry` = 1234);";

      querySpy.mockClear();

      await page.changeAllFieldsAsync(originalEntity, ['VerifiedBuild']);
      page.expectDiffQueryToContain(expectedQuery);

      page.clickExecuteQuery();
      expect(querySpy).toHaveBeenCalledTimes(1);
      expect(querySpy.mock.calls.at(-1)[0]).toContain(expectedQuery);
    });

    it('shows the name of the faction template next to the faction field', async () => {
      const { page, getFactionNameByIdSpy } = setup(false);
      await page.whenReady();
      expect(page.query('#factionName', false)).toBeNull();

      page.setInputValueById('faction', 17);

      await vi.waitFor(() => expect(page.query('#factionName').textContent).toContain('Mock Faction 17'));
      expect(getFactionNameByIdSpy).toHaveBeenCalledWith(17);
    });

    it('changing values should correctly update the queries', () => {
      const { page } = setup(false);
      // Note: full query check has been shortened here because the table is too big, don't do this in other tests unless necessary

      page.setInputValueById('name', 'Shin');
      page.expectDiffQueryToContain("UPDATE `creature_template` SET `name` = 'Shin' WHERE (`entry` = 1234);");
      page.expectFullQueryToContain('Shin');

      page.setInputValueById('subname', 'AC Developer');
      page.expectDiffQueryToContain("UPDATE `creature_template` SET `name` = 'Shin', `subname` = 'AC Developer' WHERE (`entry` = 1234);");
      page.expectFullQueryToContain('Shin');
      page.expectFullQueryToContain('AC Developer');
    });

    it('schema sweep: every editable field flows into the diff query', async () => {
      const { page } = setup(false);
      const written = await page.changeAllFieldsAsync(originalEntity, ['VerifiedBuild']);

      for (const field of Object.keys(written)) {
        page.expectDiffQueryToContain('`' + field + '`');
      }
    });

    it('shows an error toast when the save query fails', async () => {
      const { querySpy, page } = setup(false);
      page.setInputValueById('name', 'Shin');

      querySpy.mockReturnValue(throwError(() => new Error('mock SQL failure')));
      page.clickExecuteQuery();
      await page.whenReady();

      page.expectErrorToastVisible();
    });

    it('changing a value via FlagsSelector should correctly work', async () => {
      const { page } = setup(false);
      const field = 'unit_flags';

      const result = await page.openFlagsAndToggle(field, [2, 12]);

      expect(result).toBe(4100);
      page.expectDiffQueryToContain('UPDATE `creature_template` SET `unit_flags` = 4100 WHERE (`entry` = 1234);');

      // Note: full query check has been shortened here because the table is too big, don't do this in other tests unless necessary
      page.expectFullQueryToContain('4100');
    });

    describe('exportCreatureSql()', () => {
      const query = 'DELETE FROM `creature_template` WHERE (`entry` = 1234);\n';

      afterEach(() => vi.unstubAllGlobals());

      function setupExport(copied: boolean) {
        const { page } = setup(false);
        const exportSpy = vi.spyOn(TestBed.inject(CreatureExportService), 'export').mockReturnValue(of(query));
        const copySpy = vi.spyOn(TestBed.inject(ClipboardService), 'copyFromContent').mockReturnValue(copied);
        const createObjectURL = vi.fn((_blob: Blob) => 'blob:creature-export');
        const revokeObjectURL = vi.fn();
        vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        return { page, exportSpy, copySpy, createObjectURL, click };
      }

      it('downloads the generated SQL as a file named after the creature entry and copies it to the clipboard', async () => {
        const { page, exportSpy, copySpy, createObjectURL, click } = setupExport(true);

        page.clickElement(page.query('#export-creature-sql-btn'));
        await page.whenReady();

        expect(exportSpy).toHaveBeenCalledWith(id);
        expect(createObjectURL).toHaveBeenCalledTimes(1);
        const blob = createObjectURL.mock.calls[0][0];
        expect(blob.type).toBe('application/sql');
        await expect(blob.text()).resolves.toBe(query);
        expect(click).toHaveBeenCalledTimes(1);
        expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(`creature_${id}.sql`);
        expect(copySpy).toHaveBeenCalledExactlyOnceWith(query);
        page.expectSuccessToastVisible();
      });

      it('still downloads the file and shows a warning toast when the copy fails', async () => {
        const { page, click } = setupExport(false);

        page.clickElement(page.query('#export-creature-sql-btn'));
        await page.whenReady();

        expect(click).toHaveBeenCalledTimes(1);
        expect(document.querySelector('.ngx-toastr.toast-warning')).toBeTruthy();
        expect(document.querySelector('.ngx-toastr.toast-success')).toBeNull();
      });

      it('shows an info toast instead of downloading when there is nothing to export', async () => {
        const { page } = setup(false);
        vi.spyOn(TestBed.inject(CreatureExportService), 'export').mockReturnValue(of(''));
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        page.clickElement(page.query('#export-creature-sql-btn'));
        await page.whenReady();

        expect(click).not.toHaveBeenCalled();
        expect(document.querySelector('.ngx-toastr.toast-info')).toBeTruthy();
      });

      it('shows an error toast when the export query fails', async () => {
        const { page } = setup(false);
        vi.spyOn(TestBed.inject(CreatureExportService), 'export').mockReturnValue(throwError(() => new Error('connection lost')));

        page.clickElement(page.query('#export-creature-sql-btn'));
        await page.whenReady();

        page.expectErrorToastVisible();
      });
    });
  });
});
