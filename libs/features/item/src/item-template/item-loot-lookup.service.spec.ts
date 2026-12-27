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

  function setup(rowsByTable: Record<string, LootTemplate[]>) {
    const selectAllSpy = vi
      .spyOn(TestBed.inject(MysqlQueryService), 'selectAll')
      .mockImplementation((table: string) => of(rowsByTable[table] ?? []));
    const service = TestBed.inject(ItemLootLookupService);

    return { service, selectAllSpy };
  }

  async function lookupCreatureEntries(rows: LootTemplate[]) {
    const { service } = setup({ [CREATURE_LOOT_TEMPLATE_TABLE]: rows });
    const results = await firstValueFrom(service.lookup(5000));
    return results.find(({ table }) => table === CREATURE_LOOT_TEMPLATE_TABLE)?.entries;
  }

  it('runs a single query per loot table, filtered by Item', async () => {
    const creatureRow = { Entry: 100, Item: 5000, Reference: 0 } as LootTemplate;
    const { service, selectAllSpy } = setup({ [CREATURE_LOOT_TEMPLATE_TABLE]: [creatureRow] });

    const results = await firstValueFrom(service.lookup(5000));

    expect(results).toEqual(
      EXPECTED_TABLES.map((expected) => ({
        ...expected,
        entries: expected.table === CREATURE_LOOT_TEMPLATE_TABLE ? [{ entry: 100, rows: [creatureRow] }] : [],
      })),
    );
    expect(selectAllSpy.mock.calls).toEqual(EXPECTED_TABLES.map(({ table }) => [table, 'Item', 5000]));
  });

  it('groups the rows by entry', async () => {
    const rows = [
      { Entry: 100, Item: 5000, Reference: 0, GroupId: 0 },
      { Entry: 100, Item: 5000, Reference: 0, GroupId: 1 },
      { Entry: 200, Item: 5000, Reference: 0, GroupId: 0 },
    ] as LootTemplate[];

    expect(await lookupCreatureEntries(rows)).toEqual([
      { entry: 100, rows: [rows[0], rows[1]] },
      { entry: 200, rows: [rows[2]] },
    ]);
  });

  it('skips the reference rows that only have the item id as a placeholder', async () => {
    expect(await lookupCreatureEntries([{ Entry: 100, Item: 5000, Reference: 34171 } as LootTemplate])).toEqual([]);
  });

  it('gets all the rows of an entry', async () => {
    const rows = [
      { Entry: 100, Item: 5000 },
      { Entry: 100, Item: 6000 },
    ] as LootTemplate[];
    const { service, selectAllSpy } = setup({ [CREATURE_LOOT_TEMPLATE_TABLE]: rows });

    expect(await firstValueFrom(service.getEntryRows(CREATURE_LOOT_TEMPLATE_TABLE, 100))).toEqual(rows);
    expect(selectAllSpy).toHaveBeenCalledExactlyOnceWith(CREATURE_LOOT_TEMPLATE_TABLE, 'Entry', 100);
  });
});
