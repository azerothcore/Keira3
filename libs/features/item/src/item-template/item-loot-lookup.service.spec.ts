import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import {
  CREATURE_LOOT_TEMPLATE_TABLE,
  GAMEOBJECT_LOOT_TEMPLATE_TABLE,
  ITEM_LOOT_TEMPLATE_TABLE,
  LootTemplate,
} from '@keira/shared/acore-world-model';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { firstValueFrom, of } from 'rxjs';
import { vi } from 'vitest';
import { ItemLootLookupService } from './item-loot-lookup.service';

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

    expect(results).toHaveLength(12);
    expect(selectAllSpy).toHaveBeenCalledWith(CREATURE_LOOT_TEMPLATE_TABLE, 'Item', 5000);
    expect(selectAllSpy).toHaveBeenCalledWith(ITEM_LOOT_TEMPLATE_TABLE, 'Item', 5000);

    const creatureResult = results.find((result) => result.table === CREATURE_LOOT_TEMPLATE_TABLE);
    expect(creatureResult).toEqual({
      table: CREATURE_LOOT_TEMPLATE_TABLE,
      labelKey: 'ITEM.LOOT_LOOKUP.TABLES.CREATURE',
      rows: [creatureRow],
    });

    const emptyResult = results.find((result) => result.table === ITEM_LOOT_TEMPLATE_TABLE);
    expect(emptyResult?.rows).toEqual([]);
  });
});
