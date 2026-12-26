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

  function setup(fixtures: Record<string, LootTemplate[]>) {
    const queryService = TestBed.inject(MysqlQueryService);
    const selectAllSpy = vi.spyOn(queryService, 'selectAll').mockImplementation((table: string) => of(fixtures[table] ?? []));
    const service = TestBed.inject(ItemLootLookupService);

    return { service, selectAllSpy };
  }

  it('queries every loot table filtered by Item, returning one result per table', async () => {
    const creatureRow = { Entry: 100, Item: 5000 } as LootTemplate;
    const { service, selectAllSpy } = setup({
      [CREATURE_LOOT_TEMPLATE_TABLE]: [creatureRow],
      [GAMEOBJECT_LOOT_TEMPLATE_TABLE]: [{ Entry: 200, Item: 5000 } as LootTemplate],
    });

    const results = await firstValueFrom(service.lookup(5000));

    expect(results.map(({ table, labelKey }) => ({ table, labelKey }))).toEqual(EXPECTED_TABLES);
    expect(selectAllSpy).toHaveBeenCalledTimes(EXPECTED_TABLES.length);
    for (const { table } of EXPECTED_TABLES) {
      expect(selectAllSpy).toHaveBeenCalledWith(table, 'Item', 5000);
    }

    const creatureResult = results.find((result) => result.table === CREATURE_LOOT_TEMPLATE_TABLE);
    expect(creatureResult?.rows).toEqual([creatureRow]);

    const emptyResult = results.find((result) => result.table === ITEM_LOOT_TEMPLATE_TABLE);
    expect(emptyResult?.rows).toEqual([]);
  });
});
