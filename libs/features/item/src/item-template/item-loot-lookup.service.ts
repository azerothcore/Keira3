import { inject, Service } from '@angular/core';
import {
  CREATURE_LOOT_TEMPLATE_TABLE,
  DISENCHANT_LOOT_TEMPLATE_TABLE,
  FISHING_LOOT_TEMPLATE_TABLE,
  GAMEOBJECT_LOOT_TEMPLATE_TABLE,
  ITEM_LOOT_TEMPLATE_TABLE,
  LOOT_TEMPLATE_ID,
  LOOT_TEMPLATE_ID_2,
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
import { forkJoin, map, Observable } from 'rxjs';

export interface ItemLootLookupEntry {
  entry: number;
  /** Only the rows of the looked up item. */
  rows: LootTemplate[];
}

export interface ItemLootLookupResult {
  table: string;
  labelKey: string;
  entries: ItemLootLookupEntry[];
}

const LOOT_TABLES: { table: string; labelKey: string }[] = [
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

// A row pointing to a reference_loot_template group (via `Reference`) is not followed, since that group
// can be shared by many unrelated loot tables and resolving it is a bigger feature on its own.
@Service()
export class ItemLootLookupService {
  private readonly queryService = inject(MysqlQueryService);

  lookup(itemId: number): Observable<ItemLootLookupResult[]> {
    return forkJoin(LOOT_TABLES.map(({ table, labelKey }) => this.lookupTable(table, labelKey, itemId)));
  }

  /** All the rows of one entry of a loot table, whatever their item is. */
  getEntryRows(table: string, entry: number): Observable<LootTemplate[]> {
    return this.queryService.selectAll<LootTemplate>(table, LOOT_TEMPLATE_ID, entry);
  }

  private lookupTable(table: string, labelKey: string, itemId: number): Observable<ItemLootLookupResult> {
    return this.queryService.selectAll<LootTemplate>(table, LOOT_TEMPLATE_ID_2, itemId).pipe(
      map((rows) => {
        const entries = new Map<number, LootTemplate[]>();
        // The core never drops the Item of a reference row, it is often just a placeholder that is also the id of an unrelated item
        for (const row of rows.filter(({ Reference }) => Reference === 0)) {
          entries.set(row.Entry, [...(entries.get(row.Entry) ?? []), row]);
        }
        return { table, labelKey, entries: [...entries].map(([entry, entryRows]) => ({ entry, rows: entryRows })) };
      }),
    );
  }
}
