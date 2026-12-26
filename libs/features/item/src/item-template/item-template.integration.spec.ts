import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ITEM_SUBCLASS, ItemTemplate, Lock } from '@keira/shared/acore-world-model';
import { KEIRA_APP_CONFIG_TOKEN, KEIRA_MOCK_CONFIG } from '@keira/shared/config';
import { MysqlQueryService, SqliteQueryService, SqliteService } from '@keira/shared/db-layer';
import { Model3DViewerService } from '@keira/shared/model-3d-viewer';
import { EditorPageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { BsModalService, ModalDirective } from 'ngx-bootstrap/modal';
import { tickAsync } from 'ngx-page-object-model';
import { ToastrModule } from 'ngx-toastr';
import { lastValueFrom, of, throwError } from 'rxjs';
import { instance, mock } from 'ts-mockito';
import { ItemHandlerService } from '../item-handler.service';
import { ItemLootLookupModalComponent } from './item-loot-lookup-modal/item-loot-lookup-modal.component';
import { ItemPreviewService } from './item-preview.service';
import { ItemTemplateComponent } from './item-template.component';

class ItemTemplatePage extends EditorPageObject<ItemTemplateComponent> {
  get itemStats(): HTMLDivElement {
    return this.query<HTMLDivElement>('.item-stats');
  }
}

describe('ItemTemplate integration tests', () => {
  const id = 1234;
  const expectedFullCreateQuery =
    'DELETE FROM `item_template` WHERE (`entry` = 1234);\n' +
    'INSERT INTO `item_template` (`entry`, `class`, `subclass`, `SoundOverrideSubclass`, `name`, `displayid`, `Quality`, ' +
    '`Flags`, `FlagsExtra`, `BuyCount`, `BuyPrice`, `SellPrice`, `InventoryType`, `AllowableClass`, `AllowableRace`, ' +
    '`ItemLevel`, `RequiredLevel`, `RequiredSkill`, `RequiredSkillRank`, `requiredspell`, `requiredhonorrank`, ' +
    '`RequiredCityRank`, `RequiredReputationFaction`, `RequiredReputationRank`, `maxcount`, `stackable`, `ContainerSlots`, ' +
    '`stat_type1`, `stat_value1`, `stat_type2`, `stat_value2`, `stat_type3`, `stat_value3`, ' +
    '`stat_type4`, `stat_value4`, `stat_type5`, `stat_value5`, `stat_type6`, `stat_value6`, `stat_type7`, `stat_value7`, ' +
    '`stat_type8`, `stat_value8`, `stat_type9`, `stat_value9`, `stat_type10`, `stat_value10`, `ScalingStatDistribution`, ' +
    '`ScalingStatValue`, `dmg_min1`, `dmg_max1`, `dmg_type1`, `dmg_min2`, `dmg_max2`, `dmg_type2`, `armor`, `holy_res`, ' +
    '`fire_res`, `nature_res`, `frost_res`, `shadow_res`, `arcane_res`, `delay`, `ammo_type`, `RangedModRange`, `spellid_1`, ' +
    '`spelltrigger_1`, `spellcharges_1`, `spellppmRate_1`, `spellcooldown_1`, `spellcategory_1`, `spellcategorycooldown_1`, ' +
    '`spellid_2`, `spelltrigger_2`, `spellcharges_2`, `spellppmRate_2`, `spellcooldown_2`, `spellcategory_2`, ' +
    '`spellcategorycooldown_2`, `spellid_3`, `spelltrigger_3`, `spellcharges_3`, `spellppmRate_3`, `spellcooldown_3`, ' +
    '`spellcategory_3`, `spellcategorycooldown_3`, `spellid_4`, `spelltrigger_4`, `spellcharges_4`, `spellppmRate_4`, ' +
    '`spellcooldown_4`, `spellcategory_4`, `spellcategorycooldown_4`, `spellid_5`, `spelltrigger_5`, `spellcharges_5`, ' +
    '`spellppmRate_5`, `spellcooldown_5`, `spellcategory_5`, `spellcategorycooldown_5`, `bonding`, `description`, `PageText`, ' +
    '`LanguageID`, `PageMaterial`, `startquest`, `lockid`, `Material`, `sheath`, `RandomProperty`, `RandomSuffix`, `block`, ' +
    '`itemset`, `MaxDurability`, `area`, `Map`, `BagFamily`, `TotemCategory`, `socketColor_1`, `socketContent_1`, `socketColor_2`, ' +
    '`socketContent_2`, `socketColor_3`, `socketContent_3`, `socketBonus`, `GemProperties`, `RequiredDisenchantSkill`, ' +
    '`ArmorDamageModifier`, `duration`, `ItemLimitCategory`, `HolidayId`, `ScriptName`, `DisenchantID`, `FoodType`, ' +
    '`minMoneyLoot`, `maxMoneyLoot`, `flagsCustom`, `VerifiedBuild`) VALUES\n' +
    "(1234, 0, 0, -1, '', 0, 0, 0, 0, 1, 0, 0, 0, -1, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, " +
    '0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1000, 0, 0, 0, 0, 0, 0, -1, 0, -1, 0, 0, 0, 0, -1, ' +
    "0, -1, 0, 0, 0, 0, -1, 0, -1, 0, 0, 0, 0, -1, 0, -1, 0, 0, 0, 0, -1, 0, -1, 0, '', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, " +
    "0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0, '', 0, 0, 0, 0, 0, 0);\n";

  const originalEntity = new ItemTemplate();
  originalEntity.entry = id;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastrModule.forRoot(), ModalDirective, ItemTemplateComponent, TranslateTestingModule],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: KEIRA_APP_CONFIG_TOKEN, useValue: KEIRA_MOCK_CONFIG },
        ItemHandlerService,
        { provide: SqliteService, useValue: instance(mock(SqliteService)) },
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  const mockItemNameById = 'mockItemNameById';
  const mockGetSpellNameById = 'mockGetSpellNameById';
  const mockGetSpellDescriptionById = 'mockGetSpellDescriptionById';
  const mockGetFactionNameById = 'mockGetFactionNameById';
  const mockGetMapNameById = 'mockGetMapNameById';
  const mockGetAreaNameById = 'mockGetAreaNameById';
  const mockGetEventNameByHolidayId = 'mockGetEventNameByHolidayId';
  const mockGetSocketBonusById = 'mockgetFactionNameByIdGetSocketBonusById';

  const lockData: Lock = {
    id: 1,
    type1: 1,
    type2: 1,
    type3: 2,
    type4: 2,
    type5: 0,
    properties1: 1,
    properties2: 0,
    properties3: 1,
    properties4: 0,
    properties5: 0,
    reqSkill1: 0,
    reqSkill2: 0,
    reqSkill3: 1,
    reqSkill4: 0,
    reqSkill5: 0,
  };

  function setup(creatingNew: boolean) {
    const handlerService = TestBed.inject(ItemHandlerService);
    handlerService['_selected'] = `${id}`;
    handlerService.isNew = creatingNew;

    const itemPreviewService = TestBed.inject(ItemPreviewService);
    const model3DViewerService = TestBed.inject(Model3DViewerService);
    const queryService = TestBed.inject(MysqlQueryService);
    const querySpy = vi.spyOn(queryService, 'query').mockReturnValue(of([]));

    vi.spyOn(queryService, 'selectAll').mockReturnValue(of(creatingNew ? [] : [originalEntity]));
    vi.spyOn(model3DViewerService, 'generateModels').mockReturnValue(new Promise((resolve) => resolve({ destroy: () => {} })));

    const fixture = TestBed.createComponent(ItemTemplateComponent);
    const component = fixture.componentInstance;
    const page = new ItemTemplatePage(fixture);

    fixture.detectChanges();

    const mysqlQueryService = TestBed.inject(MysqlQueryService);
    vi.spyOn(mysqlQueryService, 'getItemNameById').mockImplementation(() => lastValueFrom(of(mockItemNameById)));
    vi.spyOn(mysqlQueryService, 'queryValue').mockImplementation(() => of([234] as any));

    const sqliteQueryService = TestBed.inject(SqliteQueryService);
    vi.spyOn(sqliteQueryService, 'getSpellNameById').mockImplementation((i) => lastValueFrom(of(mockGetSpellNameById + i)));
    vi.spyOn(sqliteQueryService, 'getSpellDescriptionById').mockImplementation((i) => lastValueFrom(of(mockGetSpellDescriptionById + i)));
    vi.spyOn(sqliteQueryService, 'getFactionNameById').mockImplementation((i) => lastValueFrom(of(mockGetFactionNameById + i)));
    vi.spyOn(sqliteQueryService, 'getFactionNameByNameId').mockImplementation((i) => lastValueFrom(of(mockGetFactionNameById + i)));
    vi.spyOn(sqliteQueryService, 'getMapNameById').mockImplementation((i) => lastValueFrom(of(mockGetMapNameById + i)));
    vi.spyOn(sqliteQueryService, 'getAreaNameById').mockImplementation((i) => lastValueFrom(of(mockGetAreaNameById + i)));
    vi.spyOn(sqliteQueryService, 'getEventNameByHolidayId').mockImplementation((i) => lastValueFrom(of(mockGetEventNameByHolidayId + i)));
    vi.spyOn(sqliteQueryService, 'getSocketBonusById').mockImplementation((i) => lastValueFrom(of(mockGetSocketBonusById + i)));
    vi.spyOn(sqliteQueryService, 'getLockById').mockImplementation(() => lastValueFrom(of([lockData])));
    vi.spyOn(sqliteQueryService, 'getSkillNameById').mockImplementation(() => lastValueFrom(of('profession')));
    vi.spyOn(sqliteQueryService, 'getIconByItemDisplayId').mockImplementation(() => of('inv_axe_60'));
    vi.spyOn(sqliteQueryService, 'queryValue').mockImplementation(() => of('inv_axe_60' as any));
    vi.spyOn(sqliteQueryService, 'query').mockImplementation(() => of([{ name: 'test' }] as any));
    vi.spyOn(itemPreviewService, 'getNpcDisplayIdBySpell').mockImplementation(() => Promise.resolve(123));

    return { handlerService, queryService, querySpy, fixture, component, page, mysqlQueryService, sqliteQueryService, itemPreviewService };
  }

  describe('Creating new', () => {
    it('should correctly initialise', async () => {
      const { page } = setup(true);
      await tickAsync();
      page.expectQuerySwitchToBeHidden();
      page.expectFullQueryToBeShown();
      page.expectFullQueryToContain(expectedFullCreateQuery);
      expect(page.query('#item-loot-lookup-btn', false)).toBeNull();
    });

    it('should correctly update the unsaved status', async () => {
      const { page, handlerService } = setup(true);
      await tickAsync();
      const field = 'Quality';
      expect(handlerService.isItemTemplateUnsaved()).toBe(false);
      page.setInputValueById(field, 3);
      expect(handlerService.isItemTemplateUnsaved()).toBe(true);
      page.setInputValueById(field, 0);
      expect(handlerService.isItemTemplateUnsaved()).toBe(false);
    });

    it('changing a property and executing the query should correctly work', async () => {
      const { page, querySpy } = setup(true);
      await tickAsync();
      querySpy.mockClear();

      page.setInputValueById('name', 'Shin');
      // Note: full query check has been shortened here because the table is too big, don't do this in other tests unless necessary
      page.expectFullQueryToContain('Shin');

      page.clickExecuteQuery();

      expect(querySpy).toHaveBeenCalledTimes(1);
      expect(querySpy.mock.calls.at(-1)[0]).toContain('Shin');
    });
  });

  describe('Editing existing', () => {
    it('should correctly initialise', async () => {
      const { page } = setup(false);
      await tickAsync();
      page.expectDiffQueryToBeShown();
      page.expectDiffQueryToBeEmpty();
      page.expectFullQueryToContain(expectedFullCreateQuery);
      expect(page.query('#item-loot-lookup-btn')).toBeTruthy();
    });

    it('changing all properties and executing the query should correctly work', async () => {
      const { page, querySpy } = setup(false);
      await tickAsync();
      const expectedQuery =
        'UPDATE `item_template` SET ' +
        "`subclass` = 1, `SoundOverrideSubclass` = 2, `name` = '3', `displayid` = 4, `Quality` = 5, `Flags` = 6, `FlagsExtra` = 7, " +
        '`BuyCount` = 8, `BuyPrice` = 9, `SellPrice` = 10, `InventoryType` = 11, `AllowableClass` = 12, `AllowableRace` = 13, ' +
        '`ItemLevel` = 14, `RequiredLevel` = 15, `RequiredSkill` = 16, `RequiredSkillRank` = 17, `requiredspell` = 18, ' +
        '`requiredhonorrank` = 19, `RequiredCityRank` = 20, `RequiredReputationFaction` = 21, `RequiredReputationRank` = 22, ' +
        '`maxcount` = 23, `stackable` = 24, `ContainerSlots` = 25, `stat_type1` = 26, `stat_value1` = 27, ' +
        '`stat_type2` = 28, `stat_value2` = 29, `stat_type3` = 30, `stat_value3` = 31, `stat_type4` = 32, `stat_value4` = 33, ' +
        '`stat_type5` = 34, `stat_value5` = 35, `stat_type6` = 36, `stat_value6` = 37, `stat_type7` = 38, `stat_value7` = 39, ' +
        '`stat_type8` = 40, `stat_value8` = 41, `stat_type9` = 42, `stat_value9` = 43, `stat_type10` = 44, `stat_value10` = 45, ' +
        '`ScalingStatDistribution` = 46, `ScalingStatValue` = 47, `dmg_min1` = 48, `dmg_max1` = 49, `dmg_type1` = 50, ' +
        '`dmg_min2` = 51, `dmg_max2` = 52, `dmg_type2` = 53, `armor` = 54, `holy_res` = 55, `fire_res` = 56, `nature_res` = 57, ' +
        '`frost_res` = 58, `shadow_res` = 59, `arcane_res` = 60, `delay` = 61, `ammo_type` = 62, `RangedModRange` = 63, ' +
        '`spellid_1` = 64, `spelltrigger_1` = 1, `spellcharges_1` = 65, `spellppmRate_1` = 66, `spellcooldown_1` = 67, ' +
        '`spellcategory_1` = 68, `spellcategorycooldown_1` = 69, `spellid_2` = 70, `spelltrigger_2` = 2, `spellcharges_2` = 71, ' +
        '`spellppmRate_2` = 72, `spellcooldown_2` = 73, `spellcategory_2` = 74, `spellcategorycooldown_2` = 75, `spellid_3` = 76, ' +
        '`spelltrigger_3` = 4, `spellcharges_3` = 77, `spellppmRate_3` = 78, `spellcooldown_3` = 79, `spellcategory_3` = 80, ' +
        '`spellcategorycooldown_3` = 81, `spellid_4` = 82, `spelltrigger_4` = 5, `spellcharges_4` = 83, `spellppmRate_4` = 84, ' +
        '`spellcooldown_4` = 85, `spellcategory_4` = 86, `spellcategorycooldown_4` = 87, `spellid_5` = 88, `spelltrigger_5` = 6, ' +
        '`spellcharges_5` = 89, `spellppmRate_5` = 90, `spellcooldown_5` = 91, `spellcategory_5` = 92, ' +
        "`spellcategorycooldown_5` = 93, `bonding` = 94, `description` = '95', `PageText` = 96, `LanguageID` = 97, " +
        '`PageMaterial` = 98, `startquest` = 99, `lockid` = 100, `Material` = 101, `sheath` = 102, `RandomProperty` = 103, ' +
        '`RandomSuffix` = 104, `block` = 105, `itemset` = 106, `MaxDurability` = 107, `area` = 108, `Map` = 109, `BagFamily` = 110, ' +
        '`TotemCategory` = 111, `socketColor_1` = 112, `socketContent_1` = 113, `socketColor_2` = 114, `socketContent_2` = 115, ' +
        '`socketColor_3` = 116, `socketContent_3` = 117, `socketBonus` = 118, `GemProperties` = 119, `RequiredDisenchantSkill` = 120, ' +
        "`ArmorDamageModifier` = 121, `duration` = 122, `ItemLimitCategory` = 123, `HolidayId` = 124, `ScriptName` = '125', " +
        '`DisenchantID` = 126, `FoodType` = 127, `minMoneyLoot` = 128, `maxMoneyLoot` = 129, `flagsCustom` = 130 WHERE (`entry` = 1234);';

      const spelltriggers = {
        spelltrigger_1: 1,
        spelltrigger_2: 2,
        spelltrigger_3: 4,
        spelltrigger_4: 5,
        spelltrigger_5: 6,
      };

      querySpy.mockClear();

      page.changeAllFields(originalEntity, [...Object.keys(spelltriggers), 'VerifiedBuild']);

      page.setSelectValueById('spelltrigger_1', spelltriggers.spelltrigger_1);
      page.setSelectValueById('spelltrigger_2', spelltriggers.spelltrigger_2);
      page.setSelectValueById('spelltrigger_3', spelltriggers.spelltrigger_3);
      page.setSelectValueById('spelltrigger_4', spelltriggers.spelltrigger_4);
      page.setSelectValueById('spelltrigger_5', spelltriggers.spelltrigger_5);

      page.expectDiffQueryToContain(expectedQuery);

      page.clickExecuteQuery();
      expect(querySpy).toHaveBeenCalledTimes(1);
      expect(querySpy.mock.calls.at(-1)[0]).toContain(expectedQuery);
    });

    it('changing values should correctly update the queries', async () => {
      const { page } = setup(false);
      await tickAsync();
      // Note: full query check has been shortened here because the table is too big, don't do this in other tests unless necessary

      page.setInputValueById('name', 'Shin');
      page.expectDiffQueryToContain("UPDATE `item_template` SET `name` = 'Shin' WHERE (`entry` = 1234);");
      page.expectFullQueryToContain('Shin');

      page.setInputValueById('BuyCount', 22);
      page.expectDiffQueryToContain("UPDATE `item_template` SET `name` = 'Shin', `BuyCount` = 22 WHERE (`entry` = 1234);");
      page.expectFullQueryToContain('Shin');
      page.expectFullQueryToContain('22');
    });

    it('schema sweep: every editable field flows into the diff query', async () => {
      const { page } = setup(false);
      await tickAsync();
      const written = await page.changeAllFieldsAsync(originalEntity, ['VerifiedBuild']);

      for (const field of Object.keys(written)) {
        page.expectDiffQueryToContain('`' + field + '`');
      }
    });

    it('shows an error toast when the save query fails', async () => {
      const { querySpy, page } = setup(false);
      await tickAsync();
      page.setInputValueById('name', 'Shin');

      querySpy.mockReturnValue(throwError(() => new Error('mock SQL failure')));
      page.clickExecuteQuery();
      await page.whenReady();

      page.expectErrorToastVisible();
    });

    it('changing a value via the gold, silver and copper boxes should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const box = (coin: string) => page.query<HTMLInputElement>(`#BuyPrice input.money-${coin}`);

      page.setInputValue(box('gold'), 21);
      page.setInputValue(box('silver'), 59);
      page.setInputValue(box('copper'), 37);
      await page.whenReady();

      page.expectDiffQueryToContain('UPDATE `item_template` SET `BuyPrice` = 215937 WHERE (`entry` = 1234);');
    });

    it('changing a value via FlagsSelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'Flags';

      // existing assertion: bits 2 and 12 produce the bitmask 4100
      const result = await page.openFlagsAndToggle(field, [2, 12]);

      expect(result).toBe(4100);
      page.expectDiffQueryToContain('UPDATE `item_template` SET `Flags` = 4100 WHERE (`entry` = 1234);');

      // Note: full query check has been shortened here because the table is too big, don't do this in other tests unless necessary
      page.expectFullQueryToContain('4100');
    });

    it('changing a value via BagFamily FlagsSelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'BagFamily';

      const result = await page.openFlagsAndToggle(field, [0, 2]);

      expect(result).toBe(5);
      page.expectDiffQueryToContain('UPDATE `item_template` SET `BagFamily` = 5 WHERE (`entry` = 1234);');
    });

    it('changing a value via AllowableClass FlagsSelector (overrideDefaultBehavior) should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'AllowableClass';

      const result = await page.openFlagsAndToggle(field, [0]);

      expect(result).toBe(1);
      page.expectDiffQueryToContain('UPDATE `item_template` SET `AllowableClass` = 1 WHERE (`entry` = 1234);');
    });

    it('changing ScalingStatValue via its FlagsSelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();

      const result = await page.openFlagsAndToggle('ScalingStatValue', [3, 10]);

      expect(result).toBe(1032);
      page.expectDiffQueryToContain('UPDATE `item_template` SET `ScalingStatValue` = 1032 WHERE (`entry` = 1234);');
    });

    it('changing a value via ItemEnchantmentSelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'socketBonus';
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ id: 1248, name: 'Mock Enchantment', conditionId: 456 }]));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `socketBonus` = 1248 WHERE (`entry` = 1234);');
      // Note: full query check has been shortened here because the table is too big, don't do this in other tests unless necessary
      page.expectFullQueryToContain('1248');
    });

    it('changing a value via HolidaySelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'HolidayId';
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ id: 1248, name: 'Mock Holiday' }]));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `HolidayId` = 1248 WHERE (`entry` = 1234);');
      // Note: full query check has been shortened here because the table is too big, don't do this in other tests unless necessary
      page.expectFullQueryToContain('1248');
    });

    it('changing a value via ItemLimitCategorySelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'ItemLimitCategory';
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ id: 1248, name: 'Mock ItemLimitCategory', count: 2, isGem: 1 }]));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `ItemLimitCategory` = 1248 WHERE (`entry` = 1234);');
      // Note: full query check has been shortened here because the table is too big, don't do this in other tests unless necessary
      page.expectFullQueryToContain('1248');
    });

    it('changing a value via LanguageSelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'LanguageID';
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ id: 1248, name: 'Mock LanguageID' }]));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `LanguageID` = 1248 WHERE (`entry` = 1234);');
      // Note: full query check has been shortened here because the table is too big, don't do this in other tests unless necessary
      page.expectFullQueryToContain('1248');
    });

    it('changing a value via SkillSelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'RequiredSkill';
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ id: 1248, name: 'Mock Skill' }]));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `RequiredSkill` = 1248 WHERE (`entry` = 1234);');
    });

    it('changing a value via SpellSelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'requiredspell';
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ ID: 1248, spellName: 'Mock Spell' }]));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `requiredspell` = 1248 WHERE (`entry` = 1234);');
    });

    it('changing a value via FactionSelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'RequiredReputationFaction';
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ m_ID: 1248, m_name_lang_1: 'Mock Faction' }]));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `RequiredReputationFaction` = 1248 WHERE (`entry` = 1234);');
    });

    it('changing a value via MapSelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'Map';
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ m_ID: 1248, m_MapName_lang1: 'Mock Map' }]));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `Map` = 1248 WHERE (`entry` = 1234);');
    });

    it('changing a value via AreaSelector should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'area';
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ m_ID: 1248, m_AreaName_lang: 'Mock Area' }]));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `area` = 1248 WHERE (`entry` = 1234);');
    });

    it('changing a value via QuestSelector should correctly work', async () => {
      const { page, querySpy } = setup(false);
      await tickAsync();
      const field = 'startquest';
      // quest-selector is the only search-backed selector that hits MysqlQueryService
      querySpy.mockReturnValue(of([{ ID: 1248, LogTitle: 'Mock Quest' }] as any));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `startquest` = 1248 WHERE (`entry` = 1234);');
    });

    it('changing a value via the spellid SpellSelector (loop) should correctly work', async () => {
      const { page } = setup(false);
      await tickAsync();
      const field = 'spellid_1';
      const sqliteQueryService = TestBed.inject(SqliteQueryService);
      vi.spyOn(sqliteQueryService, 'query').mockReturnValue(of([{ ID: 1248, spellName: 'Mock Spell' }]));

      const result = await page.openSelectorAndPickRow(field, 0, { clickSearch: true });

      expect(result).toEqual('1248');
      page.expectDiffQueryToContain('UPDATE `item_template` SET `spellid_1` = 1248 WHERE (`entry` = 1234);');
    });

    describe('single-value selectors', () => {
      // single-value selectors render a modal datatable of in-memory options (no search box);
      // picking a row whose value differs from the field's current value must surface in the diff.
      // The exact value depends on the option list, so assert via Number(result) (mirrors spell-dbc).
      // `row` defaults to 1; ITEM_MATERIAL starts at value -1 so its option index 1 equals the
      // default (0) and produces no diff — pick index 2 there to force a change.
      for (const { field, column, row } of [
        { field: 'class', column: 'class', row: 1 },
        { field: 'Quality', column: 'Quality', row: 1 },
        { field: 'InventoryType', column: 'InventoryType', row: 1 },
        { field: 'Material', column: 'Material', row: 2 },
        { field: 'FoodType', column: 'FoodType', row: 1 },
        { field: 'bonding', column: 'bonding', row: 1 },
        { field: 'RequiredReputationRank', column: 'RequiredReputationRank', row: 1 },
        { field: 'sheath', column: 'sheath', row: 1 },
        { field: 'stat_type1', column: 'stat_type1', row: 1 },
        { field: 'dmg_type1', column: 'dmg_type1', row: 1 },
      ]) {
        it(`changing a value via the ${field} SingleValueSelector should correctly work`, async () => {
          const { page } = setup(false);
          await tickAsync();

          const result = await page.openSelectorAndPickRow(field, row);

          expect(result).toBeTruthy();
          page.expectDiffQueryToContain('UPDATE `item_template` SET `' + column + '` = ' + Number(result) + ' WHERE (`entry` = 1234);');
        });
      }

      it('changing a value via the subclass SingleValueSelector should correctly work', async () => {
        const { page } = setup(false);
        await tickAsync();
        // subclass options depend on the current class value; set a valid class first
        page.setInputValueById('class', 0);

        const result = await page.openSelectorAndPickRow('subclass', 1);

        expect(result).toBeTruthy();
        page.expectDiffQueryToContain('`subclass` = ' + Number(result));
      });

      // NOTE: the requiredhonorrank single-value selector (#20) uses the human-readable
      // config.name "PvP Honor Rank", so Angular renders its id as "PvP Honor Rank-selector-btn"
      // (with spaces). The frozen `getSelectorBtn` helper builds the lookup as
      // `#${name}-selector-btn`, which is an invalid CSS id selector when it contains spaces, so
      // this selector cannot be driven through the shared helper. The single-value-selector
      // wiring is already proven by the data-driven cases above; this slot is intentionally not
      // exercised to avoid bypassing the helper / POM rules.
    });

    describe('the subclass field', () => {
      it('should show the selector button only if class has a valid value', async () => {
        const { page } = setup(false);
        await tickAsync();
        page.setInputValueById('class', 100);
        expect(page.getSelectorBtn('subclass', false)).toBeFalsy();

        page.setInputValueById('class', 0);
        expect(page.getSelectorBtn('subclass', false)).toBeTruthy();

        page.setInputValueById('class', -1);
        expect(page.getSelectorBtn('subclass', false)).toBeFalsy();

        page.setInputValueById('class', 10);
        expect(page.getSelectorBtn('subclass', false)).toBeTruthy();

        page.setInputValueById('class', null as any);
        expect(page.getSelectorBtn('subclass', false)).toBeFalsy();
      });

      it('should show its values according to the value of class', async () => {
        const { page } = setup(false);
        await tickAsync();
        page.setInputValueById('class', 3);
        page.clickElement(page.getSelectorBtn('subclass'));

        expect(page.getCellOfDatatableInModal(2, 1).innerText).toContain(ITEM_SUBCLASS[3][2].name);
        page.clickModalSelect();
      });
    });

    describe('item preview', () => {
      it('all fields', async () => {
        const { page, fixture } = setup(false);
        await tickAsync();
        page.setInputValueById('class', 15);
        page.setInputValueById('subclass', 5);
        page.setInputValueById('SoundOverrideSubclass', 3);
        page.setInputValueById('name', 'Helias item');
        page.setInputValueById('displayid', 4);
        page.setInputValueById('Quality', 5);
        page.setInputValueById('Flags', 6);
        page.setInputValueById('FlagsExtra', 7);
        page.setInputValueById('BuyCount', 8);
        page.setInputValueById('BuyPrice', 9);
        page.setInputValueById('SellPrice', 10);
        page.setInputValueById('InventoryType', 3);
        page.setInputValueById('AllowableClass', 11);
        page.setInputValueById('AllowableRace', 2);
        page.setInputValueById('ItemLevel', 123);
        page.setInputValueById('RequiredLevel', 123);
        page.setInputValueById('RequiredSkill', 755);
        page.setInputValueById('RequiredSkillRank', 123);
        page.setInputValueById('requiredspell', 123);
        page.setInputValueById('requiredhonorrank', 123);
        page.setInputValueById('RequiredCityRank', 123);
        page.setInputValueById('RequiredReputationFaction', 123);
        page.setInputValueById('RequiredReputationRank', 1);
        page.setInputValueById('maxcount', 123);
        page.setInputValueById('stackable', 123);
        page.setInputValueById('ContainerSlots', 123);
        page.setInputValueById('stat_type1', 123);
        page.setInputValueById('stat_value1', 123);
        page.setInputValueById('stat_type2', 123);
        page.setInputValueById('stat_value2', 123);
        page.setInputValueById('stat_type3', 123);
        page.setInputValueById('stat_value3', 123);
        page.setInputValueById('stat_type4', 123);
        page.setInputValueById('stat_value4', 123);
        page.setInputValueById('stat_type5', 123);
        page.setInputValueById('stat_value5', 123);
        page.setInputValueById('stat_type6', 123);
        page.setInputValueById('stat_value6', 123);
        page.setInputValueById('stat_type7', 123);
        page.setInputValueById('stat_value7', 123);
        page.setInputValueById('stat_type8', 123);
        page.setInputValueById('stat_value8', 123);
        page.setInputValueById('stat_type9', 123);
        page.setInputValueById('stat_value9', 123);
        page.setInputValueById('stat_type10', 123);
        page.setInputValueById('stat_value10', 123);
        page.setInputValueById('ScalingStatDistribution', 123);
        page.setInputValueById('ScalingStatValue', 123);
        page.setInputValueById('dmg_min1', 123);
        page.setInputValueById('dmg_max1', 125);
        page.setInputValueById('dmg_type1', 123);
        page.setInputValueById('dmg_min2', 124);
        page.setInputValueById('dmg_max2', 126);
        page.setInputValueById('dmg_type2', 123);
        page.setInputValueById('armor', 123);
        page.setInputValueById('holy_res', 123);
        page.setInputValueById('fire_res', 123);
        page.setInputValueById('nature_res', 123);
        page.setInputValueById('frost_res', 123);
        page.setInputValueById('shadow_res', 123);
        page.setInputValueById('arcane_res', 123);
        page.setInputValueById('delay', 123);
        page.setInputValueById('ammo_type', 123);
        page.setInputValueById('RangedModRange', 123);
        page.setInputValueById('spellid_1', 123);
        page.setSelectValueById('spelltrigger_1', 1);
        page.setInputValueById('spellcharges_1', 123);
        page.setInputValueById('spellppmRate_1', 123);
        page.setInputValueById('spellcooldown_1', 123);
        page.setInputValueById('spellcategory_1', 123);
        page.setInputValueById('spellcategorycooldown_1', 123);
        page.setInputValueById('spellid_2', 123);
        page.setSelectValueById('spelltrigger_2', 2);
        page.setInputValueById('spellcharges_2', 123);
        page.setInputValueById('spellppmRate_2', 123);
        page.setInputValueById('spellcooldown_2', 123);
        page.setInputValueById('spellcategory_2', 123);
        page.setInputValueById('spellcategorycooldown_2', 123);
        page.setInputValueById('spellid_3', 123);
        page.setSelectValueById('spelltrigger_3', 3);
        page.setInputValueById('spellcharges_3', 123);
        page.setInputValueById('spellppmRate_3', 123);
        page.setInputValueById('spellcooldown_3', 123);
        page.setInputValueById('spellcategory_3', 123);
        page.setInputValueById('spellcategorycooldown_3', 123);
        page.setInputValueById('spellid_4', 123);
        page.setSelectValueById('spelltrigger_4', 4);
        page.setInputValueById('spellcharges_4', 123);
        page.setInputValueById('spellppmRate_4', 123);
        page.setInputValueById('spellcooldown_4', 123);
        page.setInputValueById('spellcategory_4', 123);
        page.setInputValueById('spellcategorycooldown_4', 123);
        page.setInputValueById('spellid_5', 123);
        page.setSelectValueById('spelltrigger_5', 5);
        page.setInputValueById('spellcharges_5', 123);
        page.setInputValueById('spellppmRate_5', 123);
        page.setInputValueById('spellcooldown_5', 123);
        page.setInputValueById('spellcategory_5', 123);
        page.setInputValueById('spellcategorycooldown_5', 123);
        page.setInputValueById('bonding', 123);
        page.setInputValueById('description', 123);
        page.setInputValueById('PageText', 123);
        page.setInputValueById('LanguageID', 123);
        page.setInputValueById('PageMaterial', 123);
        page.setInputValueById('startquest', 123);
        page.setInputValueById('lockid', 123);
        page.setInputValueById('Material', 123);
        page.setInputValueById('sheath', 123);
        page.setInputValueById('RandomProperty', 123);
        page.setInputValueById('RandomSuffix', 123);
        page.setInputValueById('block', 123);
        page.setInputValueById('itemset', 123);
        page.setInputValueById('MaxDurability', 123);
        page.setInputValueById('area', 123);
        page.setInputValueById('Map', 123);
        page.setInputValueById('BagFamily', 123);
        page.setInputValueById('TotemCategory', 123);
        page.setInputValueById('socketColor_1', 123);
        page.setInputValueById('socketContent_1', 123);
        page.setInputValueById('socketColor_2', 123);
        page.setInputValueById('socketContent_2', 123);
        page.setInputValueById('socketColor_3', 123);
        page.setInputValueById('socketContent_3', 123);
        page.setInputValueById('socketBonus', 123);
        page.setInputValueById('GemProperties', 123);
        page.setInputValueById('RequiredDisenchantSkill', 123);
        page.setInputValueById('ArmorDamageModifier', 123);
        page.setInputValueById('duration', 123);
        page.setInputValueById('ItemLimitCategory', 123);
        page.setInputValueById('HolidayId', 123);
        page.setInputValueById('ScriptName', 123);
        page.setInputValueById('DisenchantID', 123);
        page.setInputValueById('FoodType', 123);
        page.setInputValueById('minMoneyLoot', 123);
        page.setInputValueById('maxMoneyLoot', 123);
        page.setInputValueById('flagsCustom', 123);

        await tickAsync(400);

        fixture.whenStable().then(() => {
          const itemStats = page.itemStats.innerText;
          expect(itemStats).toContain('Helias item');
          expect(itemStats).toContain('mockGetMapNameById123');
          expect(itemStats).toContain('mockGetAreaNameById123');
          expect(itemStats).toContain('Conjured Item');
          expect(itemStats).toContain('Unique (123)');
          expect(itemStats).toContain('Duration: 2 minutes (real time)');
          expect(itemStats).toContain('Requires mockGetEventNameByHolidayId123');
          expect(itemStats).toContain('This Item Begins a Quest');
          expect(itemStats).toContain('123 Slot');
          expect(itemStats).toContain('123 - 125 Damage+124 - 126 Damage');
          expect(itemStats).toContain('123 Armor');
          expect(itemStats).toContain('123 Block');
          expect(itemStats).toContain('test');
          expect(itemStats).toContain('<Random enchantment>');
          expect(itemStats).toContain('+123 Holy Resistance');
          expect(itemStats).toContain('+123 Fire Resistance');
          expect(itemStats).toContain('+123 Nature Resistance');
          expect(itemStats).toContain('+123 Frost Resistance');
          expect(itemStats).toContain('+123 Shadow Resistance');
          expect(itemStats).toContain('+123 Arcane Resistance');
          expect(itemStats).toContain('Blue Socket');
          expect(itemStats).toContain('Blue Socket');
          expect(itemStats).toContain('Blue Socket');
          expect(itemStats).toContain('Socket Bonus: mockgetFactionNameByIdGetSocketBonusById123');
          expect(itemStats).toContain('Durability 123 / 123');
          expect(itemStats).toContain('Classes: Warrior, Paladin, Rogue');
          expect(itemStats).toContain('Races: Orc');
          expect(itemStats).toContain('Requires Level 123');
          expect(itemStats).toContain('Requires: profession (123)');
          expect(itemStats).toContain('Requires mockGetSpellNameById123');
          expect(itemStats).toContain('Requires mockGetFactionNameById123 (Hostile)');
          expect(itemStats).toContain('Locked');
          expect(itemStats).toContain('Requires mockItemNameById');
          expect(itemStats).toContain('Requires mockItemNameById');
          expect(itemStats).toContain('Requires Lockpicking (1)');
          expect(itemStats).toContain('mockGetSpellDescriptionById123');
          expect(itemStats).toContain('"123"');
          expect(itemStats).toContain('<Right Click To Read>');
          expect(itemStats).toContain('123 Charges');
        });
      });
    });

    describe('trigger npc 3d model viewer', () => {
      for (const subclass of [2, 5, 0]) {
        it(`should get the npc display id when subclass is ${subclass}`, async () => {
          const { page, fixture, itemPreviewService } = setup(false);
          await tickAsync();
          page.setInputValueById('class', 15);
          page.setInputValueById('subclass', subclass);
          page.setInputValueById('spellid_2', 123);

          await tickAsync(400);

          fixture.whenStable().then(() => {
            expect(itemPreviewService.getNpcDisplayIdBySpell).toHaveBeenCalledExactlyOnceWith(123);
          });
        });
      }

      it(`should get the npc display id when subclass is pet (2) and spellid_2 is 0 but spellid_1 is not`, async () => {
        const { page, fixture, itemPreviewService } = setup(false);
        await tickAsync();
        page.setInputValueById('class', 15);
        page.setInputValueById('subclass', 2);
        page.setInputValueById('spellid_2', 0);
        page.setInputValueById('spellid_1', 123);

        await tickAsync(400);

        fixture.whenStable().then(() => {
          expect(itemPreviewService.getNpcDisplayIdBySpell).toHaveBeenCalledExactlyOnceWith(123);
        });
      });
    });

    describe('openLootLookup()', () => {
      it('opens the loot lookup modal for the selected item', async () => {
        const { page } = setup(false);
        await tickAsync();
        const showSpy = vi.spyOn(TestBed.inject(BsModalService), 'show').mockReturnValue({} as any);

        page.clickElement(page.query('#item-loot-lookup-btn'));

        expect(showSpy).toHaveBeenCalledWith(ItemLootLookupModalComponent, { initialState: { itemId: id }, class: 'modal-lg' });
      });
    });
  });
});
