import { vi } from 'vitest';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { SqliteQueryService } from './sqlite-query.service';

import { instance, mock } from 'ts-mockito';
import { SqliteService } from '../sqlite.service';

describe('SqliteQueryService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: SqliteService, useValue: instance(mock(SqliteService)) },
      ],
    });
  });

  function setup() {
    const service = TestBed.inject(SqliteQueryService);
    return { service };
  }

  describe('getSearchQuery()', () => {
    it('should double the quotes of the searched text, the way SQLite escapes them', () => {
      const { service } = setup();

      expect(service.getSearchQuery('spells', { fields: { spellName: "Mage's Ward" } })).toEqual(
        "SELECT * FROM `spells` WHERE (`spellName` LIKE '%Mage''s Ward%')",
      );
    });

    it('should leave a backslash as it is, since SQLite does not read it as an escape', () => {
      const { service } = setup();

      expect(service.getSearchQuery('spells', { fields: { spellName: 'C:\\' } })).toEqual(
        "SELECT * FROM `spells` WHERE (`spellName` LIKE '%C:\\%')",
      );
    });

    it('should keep a question mark as part of the text', () => {
      const { service } = setup();

      expect(service.getSearchQuery('spells', { fields: { spellName: 'Who?' } })).toEqual(
        "SELECT * FROM `spells` WHERE (`spellName` LIKE '%Who?%')",
      );
    });
  });

  describe('queryValue()', () => {
    it('should correctly work', () => {
      const { service } = setup();
      const value = 'mock result value';
      vi.spyOn(service, 'query').mockReturnValue(of([{ v: value }]));
      const query = 'SELECT something AS v FROM my_table WHERE index = 123';

      service.queryValue(query).subscribe((result) => {
        expect(result).toEqual(value);
      });
      expect(service.query).toHaveBeenCalledExactlyOnceWith(query);
    });

    it('should be safe in case of no results', () => {
      const { service } = setup();
      vi.spyOn(service, 'query').mockReturnValue(of(null as any));
      const query = 'SELECT something AS v FROM my_table WHERE index = 123';

      service.queryValue(query).subscribe((result) => {
        expect(result).toEqual(null);
      });
      expect(service.query).toHaveBeenCalledExactlyOnceWith(query);
    });
  });

  describe('get helpers', () => {
    const mockResult = 'mock result';
    const id = '123';

    function setupHelpers() {
      const { service } = setup();
      vi.spyOn(service, 'queryValue').mockReturnValue(of(mockResult));
      vi.spyOn(service, 'queryValueToPromise').mockReturnValue(Promise.resolve(mockResult));
      return { service };
    }

    it('getItemDisplayIdIcon', () => {
      const { service } = setupHelpers();
      service.getIconByItemDisplayId(id).subscribe((res) => {
        expect(res).toEqual(mockResult);
      });
      service.getIconByItemDisplayId(id).subscribe((res) => {
        expect(res).toEqual(mockResult);
      });
      expect(service.queryValue).toHaveBeenCalledTimes(1);
      expect(service.queryValue).toHaveBeenCalledWith(`SELECT icon AS v FROM display_icons WHERE displayId = ${id}`);
    });

    it('getSpellDisplayIcon', () => {
      const { service } = setupHelpers();
      service.getIconBySpellDisplayId(id).subscribe((res) => {
        expect(res).toEqual(mockResult);
      });
      service.getIconBySpellDisplayId(id).subscribe((res) => {
        expect(res).toEqual(mockResult);
      });
      expect(service.queryValue).toHaveBeenCalledTimes(1);
      expect(service.queryValue).toHaveBeenCalledWith(`SELECT icon AS v FROM spells_icon WHERE ID = ${id}`);
    });

    it('getDisplayIdBySpellId (case non-null)', () => {
      const { service } = setupHelpers();
      service.getDisplayIdBySpellId(id).subscribe((res) => {
        expect(res).toEqual(mockResult);
      });
      expect(service.queryValue).toHaveBeenCalledWith(`SELECT spellIconID AS v FROM spells WHERE ID = ${id}`);
      expect(service['cache'].size).toBe(1);
    });

    it('getDisplayIdBySpellId (case null)', () => {
      const { service } = setupHelpers();
      service.getDisplayIdBySpellId(undefined).subscribe((res) => {
        expect(res).toEqual(undefined);
      });
      expect(service.queryValue).toHaveBeenCalledTimes(0);
    });

    const cases: { name: keyof SqliteQueryService; query: string }[] = [
      { name: 'getSpellNameById', query: `SELECT spellName AS v FROM spells WHERE id = ${id}` },
      { name: 'getSkillNameById', query: `SELECT name AS v FROM skills WHERE id = ${id}` },
      { name: 'getFactionNameById', query: `SELECT m_name_lang_1 AS v FROM factions WHERE m_ID = ${id}` },
      { name: 'getFactionNameByNameId', query: `SELECT m_name_lang_1 AS v FROM factions WHERE faction_name_id = ${id}` },
      { name: 'getMapNameById', query: `SELECT m_MapName_lang1 AS v FROM maps WHERE m_ID = ${id}` },
      { name: 'getAreaNameById', query: `SELECT m_AreaName_lang AS v FROM areas_and_zones WHERE m_ID = ${id}` },
      { name: 'getEventNameByHolidayId', query: `SELECT name AS v FROM holiday WHERE id = ${id}` },
      { name: 'getSocketBonusById', query: `SELECT name AS v FROM item_enchantment WHERE id = ${id}` },
      { name: 'getSpellDescriptionById', query: `SELECT Description AS v FROM spells WHERE id = ${id}` },
      { name: 'getCreatureEntryByItemSpellId', query: `SELECT EffectMiscValue_0 AS v FROM spells_effects WHERE SpellID=${id}` },
    ];
    for (const test of cases) {
      it(test.name, async () => {
        const { service } = setupHelpers();
        expect(await (service[test.name] as (arg: any) => Promise<string>)(id)).toEqual(mockResult);
        expect(await (service[test.name] as (arg: any) => Promise<string>)(id)).toEqual(mockResult); // check cache
        expect(service.queryValue).toHaveBeenCalledTimes(1); // check cache
        expect(service.queryValue).toHaveBeenCalledWith(test.query);
        expect(service['cache'].size).toBe(1);
      });
    }

    it('getLockById', async () => {
      const { service } = setupHelpers();
      vi.spyOn(service, 'query').mockReturnValue(of([]));
      expect(await service.getLockById(id)).toEqual([]);
      expect(await service.getLockById(id)).toEqual([]); // check cache
      expect(service.query).toHaveBeenCalledTimes(1); // check cache
      expect(service.query).toHaveBeenCalledWith(`SELECT * FROM lock WHERE id = ${id}`);
    });

    it('getRewardXP', async () => {
      const { service } = setupHelpers();
      expect(await service.getRewardXP(id, 2)).toEqual(mockResult);
      expect(await service.getRewardXP(id, 2)).toEqual(mockResult); // check cache
      expect(service.queryValue).toHaveBeenCalledTimes(1); // check cache
      expect(service.queryValue).toHaveBeenCalledWith(`SELECT field${Number(id) + 1} AS v FROM questxp WHERE id = 2`);
      expect(service['cache'].size).toBe(1);
    });

    it('getItemExtendedCost', async () => {
      const { service } = setupHelpers();
      vi.spyOn(service, 'query').mockReturnValue(of([]));
      expect(await service.getItemExtendedCost([])).toEqual([]);
      expect(await service.getItemExtendedCost([])).toEqual([]); // check cache
      expect(service.query).toHaveBeenCalledTimes(1); // check cache
      expect(service.query).toHaveBeenCalledWith(`SELECT * FROM item_extended_cost WHERE id IN ()`);
    });

    it('getAllWorldMapAreas', async () => {
      const { service } = setupHelpers();
      vi.spyOn(service, 'query').mockReturnValue(of([]));
      expect(await service.getAllWorldMapAreas()).toEqual([]);
      expect(await service.getAllWorldMapAreas()).toEqual([]); // check cache
      expect(service.query).toHaveBeenCalledTimes(1); // check cache
      expect(service.query).toHaveBeenCalledWith(`SELECT *, 0 AS Floor FROM worldmaparea_dbc`);
    });

    it('getAllWorldMapOverlays', async () => {
      const { service } = setupHelpers();
      vi.spyOn(service, 'query').mockReturnValue(of([]));
      expect(await service.getAllWorldMapOverlays()).toEqual([]);
      expect(await service.getAllWorldMapOverlays()).toEqual([]); // check cache
      expect(service.query).toHaveBeenCalledTimes(1); // check cache
      expect(service.query).toHaveBeenCalledWith(
        `SELECT MapAreaID AS mapAreaId, OffsetX AS x, OffsetY AS y, TextureWidth AS w, TextureHeight AS h FROM worldmapoverlay_dbc`,
      );
    });

    it('getAllDungeonMapFloors', async () => {
      const { service } = setupHelpers();
      vi.spyOn(service, 'query').mockReturnValue(of([]));
      expect(await service.getAllDungeonMapFloors()).toEqual([]);
      expect(await service.getAllDungeonMapFloors()).toEqual([]); // check cache
      expect(service.query).toHaveBeenCalledTimes(1); // check cache
      expect(service.query).toHaveBeenCalledWith(
        `SELECT MapID, FloorIndex AS Floor, MaxX AS LocLeft, MinX AS LocRight, MaxY AS LocTop, MinY AS LocBottom FROM dungeonmap_dbc`,
      );
    });

    it('getItemDisplayInfoByItemId', async () => {
      const { service } = setupHelpers();
      vi.spyOn(service, 'query').mockReturnValue(of([]));
      expect(await service.getItemDisplayInfoByItemId(id)).toEqual([]);
      expect(await service.getItemDisplayInfoByItemId(id)).toEqual([]); // check cache
      expect(service.query).toHaveBeenCalledTimes(1); // check cache
      expect(service.query).toHaveBeenCalledWith(
        `SELECT ItemDisplayInfoID, DisplayType FROM item_appearance WHERE ID = (SELECT ItemAppearanceID FROM item_modified_appearance WHERE ItemID = ${id})`,
      );
    });
  });
});
