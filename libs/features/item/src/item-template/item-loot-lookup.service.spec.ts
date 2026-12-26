import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import {
  CREATURE_LOOT_TEMPLATE_TABLE,
  DISENCHANT_LOOT_TEMPLATE_TABLE,
  FISHING_LOOT_TEMPLATE_TABLE,
  GAMEOBJECT_LOOT_TEMPLATE_TABLE,
  ITEM_LOOT_TEMPLATE_TABLE,
  LootTemplate,
  MAIL_LOOT_TEMPLATE_TABLE,
  MILLING_LOOT_TEMPLATE_TABLE,
  PICKPOCKETING_LOOT_TEMPLATE_TABLE,
  PROSPECTING_LOOT_TEMPLATE_TABLE,
  REFERENCE_LOOT_TEMPLATE_TABLE,
  SKINNING_LOOT_TEMPLATE_TABLE,
  SPELL_LOOT_TEMPLATE_TABLE,
} from '@keira/shared/acore-world-model';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { firstValueFrom, of } from 'rxjs';
import { vi } from 'vitest';
import { ItemLootLookupService } from './item-loot-lookup.service';

const EXPECTED_TABLES: { table: string; labelKey: string }[] = [
  { table: CREATURE_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.CREATURE' },
  { table: PICKPOCKETING_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.PICKPOCKETING' },
  { table: SKINNING_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.SKINNING' },
  { table: GAMEOBJECT_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.GAMEOBJECT' },
  { table: ITEM_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.ITEM' },
  { table: DISENCHANT_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.DISENCHANT' },
  { table: MILLING_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.MILLING' },
  { table: PROSPECTING_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.PROSPECTING' },
  { table: FISHING_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.FISHING' },
  { table: MAIL_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.MAIL' },
  { table: SPELL_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.SPELL' },
  { table: REFERENCE_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.REFERENCE' },
];

describe('ItemLootLookupService', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideNoopAnimations()],
    }),
  );

  type TableFixture = { matches: LootTemplate[]; fullTable?: Record<number, LootTemplate[]> };

  function setup(fixtures: Record<string, TableFixture>) {
    const queryService = TestBed.inject(MysqlQueryService);
    const selectAllSpy = vi
      .spyOn(queryService, 'selectAll')
      .mockImplementation((table: string, idField: string, idValue: string | number) => {
        const fixture = fixtures[table];
        if (!fixture) {
          return of([]);
        }
        return of(idField === 'Item' ? fixture.matches : (fixture.fullTable?.[idValue as number] ?? []));
      });
    const service = TestBed.inject(ItemLootLookupService);

    return { service, selectAllSpy };
  }

  it('queries every loot table filtered by Item, then the full loot table for each matching Entry', async () => {
    const creatureMatch = { Entry: 100, Item: 5000 } as LootTemplate;
    const creatureSibling = { Entry: 100, Item: 6000 } as LootTemplate;
    const gameobjectMatch = { Entry: 200, Item: 5000 } as LootTemplate;
    const { service, selectAllSpy } = setup({
      [CREATURE_LOOT_TEMPLATE_TABLE]: { matches: [creatureMatch], fullTable: { 100: [creatureMatch, creatureSibling] } },
      [GAMEOBJECT_LOOT_TEMPLATE_TABLE]: { matches: [gameobjectMatch], fullTable: { 200: [gameobjectMatch] } },
    });

    const results = await firstValueFrom(service.lookup(5000));

    expect(results.map(({ table, labelKey }) => ({ table, labelKey }))).toEqual(EXPECTED_TABLES);
    expect(selectAllSpy).toHaveBeenCalledTimes(EXPECTED_TABLES.length + 2);
    for (const { table } of EXPECTED_TABLES) {
      expect(selectAllSpy).toHaveBeenCalledWith(table, 'Item', 5000);
    }
    expect(selectAllSpy).toHaveBeenCalledWith(CREATURE_LOOT_TEMPLATE_TABLE, 'Entry', 100);
    expect(selectAllSpy).toHaveBeenCalledWith(GAMEOBJECT_LOOT_TEMPLATE_TABLE, 'Entry', 200);

    const creatureResult = results.find((result) => result.table === CREATURE_LOOT_TEMPLATE_TABLE);
    expect(creatureResult?.rows).toEqual([creatureMatch, creatureSibling]);

    const emptyResult = results.find((result) => result.table === ITEM_LOOT_TEMPLATE_TABLE);
    expect(emptyResult?.rows).toEqual([]);
  });

  it('queries the full loot table for each distinct Entry when several sources drop the item', async () => {
    const firstSourceMatch = { Entry: 100, Item: 5000 } as LootTemplate;
    const secondSourceMatch = { Entry: 200, Item: 5000 } as LootTemplate;
    const { service, selectAllSpy } = setup({
      [CREATURE_LOOT_TEMPLATE_TABLE]: {
        matches: [firstSourceMatch, secondSourceMatch],
        fullTable: { 100: [firstSourceMatch], 200: [secondSourceMatch] },
      },
    });

    const results = await firstValueFrom(service.lookup(5000));
    const creatureResult = results.find((result) => result.table === CREATURE_LOOT_TEMPLATE_TABLE);

    expect(creatureResult?.rows).toEqual([firstSourceMatch, secondSourceMatch]);
    expect(selectAllSpy).toHaveBeenCalledWith(CREATURE_LOOT_TEMPLATE_TABLE, 'Entry', 100);
    expect(selectAllSpy).toHaveBeenCalledWith(CREATURE_LOOT_TEMPLATE_TABLE, 'Entry', 200);
  });

  it('queries each matching Entry only once, even when several matching rows share it', async () => {
    const firstGroupRow = { Entry: 100, Item: 5000, GroupId: 0 } as LootTemplate;
    const secondGroupRow = { Entry: 100, Item: 5000, GroupId: 1 } as LootTemplate;
    const { service, selectAllSpy } = setup({
      [CREATURE_LOOT_TEMPLATE_TABLE]: {
        matches: [firstGroupRow, secondGroupRow],
        fullTable: { 100: [firstGroupRow, secondGroupRow] },
      },
    });

    const results = await firstValueFrom(service.lookup(5000));
    const creatureResult = results.find((result) => result.table === CREATURE_LOOT_TEMPLATE_TABLE);

    expect(creatureResult?.rows).toEqual([firstGroupRow, secondGroupRow]);
    expect(selectAllSpy).toHaveBeenCalledTimes(EXPECTED_TABLES.length + 1);
  });
});
