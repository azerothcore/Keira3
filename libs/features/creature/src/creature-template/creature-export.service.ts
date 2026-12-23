import { inject, Service } from '@angular/core';
import {
  CREATURE_DEFAULT_TRAINER_ID,
  CREATURE_DEFAULT_TRAINER_TABLE,
  CREATURE_EQUIP_TEMPLATE_ID,
  CREATURE_EQUIP_TEMPLATE_TABLE,
  CREATURE_ID,
  CREATURE_LOOT_TEMPLATE_TABLE,
  CREATURE_ONKLL_REPUTATION_ID,
  CREATURE_ONKLL_REPUTATION_TABLE,
  CREATURE_QUESTENDER_ID_2,
  CREATURE_QUESTENDER_TABLE,
  CREATURE_QUESTITEM_ID,
  CREATURE_QUESTITEM_TABLE,
  CREATURE_QUESTSTARTER_ID_2,
  CREATURE_QUESTSTARTER_TABLE,
  CREATURE_SPAWN_ADDON_ID_2,
  CREATURE_SPAWN_ADDON_TABLE,
  CREATURE_SPAWN_ID,
  CREATURE_SPAWN_ID_2,
  CREATURE_SPAWN_TABLE,
  CREATURE_TEMPLATE_ADDON_ID,
  CREATURE_TEMPLATE_ADDON_TABLE,
  CREATURE_TEMPLATE_ID,
  CREATURE_TEMPLATE_LOOT_ID,
  CREATURE_TEMPLATE_MODEL_ID,
  CREATURE_TEMPLATE_MODEL_TABLE,
  CREATURE_TEMPLATE_MOVEMENT_ID,
  CREATURE_TEMPLATE_MOVEMENT_TABLE,
  CREATURE_TEMPLATE_PICKPOCKETING_LOOT_ID,
  CREATURE_TEMPLATE_RESISTANCE_ID,
  CREATURE_TEMPLATE_RESISTANCE_TABLE,
  CREATURE_TEMPLATE_SKINNING_LOOT_ID,
  CREATURE_TEMPLATE_SPELL_ID,
  CREATURE_TEMPLATE_SPELL_TABLE,
  CREATURE_TEMPLATE_TABLE,
  CREATURE_TEXT_TABLE,
  CreatureDefaultTrainer,
  CreatureEquipTemplate,
  CreatureLootTemplate,
  CreatureOnkillReputation,
  CreatureQuestender,
  CreatureQuestitem,
  CreatureQueststarter,
  CreatureSpawn,
  CreatureSpawnAddon,
  CreatureTemplate,
  CreatureTemplateAddon,
  CreatureTemplateModel,
  CreatureTemplateMovement,
  CreatureTemplateResistance,
  CreatureTemplateSpell,
  CreatureText,
  LOOT_TEMPLATE_ID,
  NPC_VENDOR_ID,
  NPC_VENDOR_TABLE,
  NpcVendor,
  PICKPOCKETING_LOOT_TEMPLATE_TABLE,
  PickpocketingLootTemplate,
  SAI_ID_FIELDS,
  SAI_TABLE,
  SAI_TYPES,
  SKINNING_LOOT_TEMPLATE_TABLE,
  SkinningLootTemplate,
  SmartScripts,
} from '@keira/shared/acore-world-model';
import { TableRow } from '@keira/shared/constants';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { SAI_ACTIONS } from '@keira/shared/sai-editor';
import { forkJoin, map, Observable, of, switchMap } from 'rxjs';

interface CreatureExportRows {
  creatureTemplate: CreatureTemplate[];
  creatureTemplateModel: CreatureTemplateModel[];
  creatureTemplateAddon: CreatureTemplateAddon[];
  creatureTemplateResistance: CreatureTemplateResistance[];
  creatureTemplateSpell: CreatureTemplateSpell[];
  creatureTemplateMovement: CreatureTemplateMovement[];
  creatureOnkillReputation: CreatureOnkillReputation[];
  creatureEquipTemplate: CreatureEquipTemplate[];
  npcVendor: NpcVendor[];
  creatureDefaultTrainer: CreatureDefaultTrainer[];
  creatureQuestitem: CreatureQuestitem[];
  creatureQueststarter: CreatureQueststarter[];
  creatureQuestender: CreatureQuestender[];
  creatureText: CreatureText[];
  smartScripts: SmartScripts[];
  creatureSpawn: CreatureSpawn[];
  creatureLootTemplate: CreatureLootTemplate[];
  pickpocketingLootTemplate: PickpocketingLootTemplate[];
  skinningLootTemplate: SkinningLootTemplate[];
}

// Exports a creature_template entry, the tables directly keyed by it, the loot templates it links
// and the timed actionlists its scripts start as one DELETE + INSERT SQL script. Tables without rows
// to insert back still emit their DELETE, so importing the script also clears the stale rows the
// destination has for this creature. Left alone: the loot tables whose loot id is 0, the addons of
// spawns that aren't in this export and the ids missing from a random range of timed actionlists.
// creature_formations (keyed by a spawn's member guid, not by the creature entry) and
// GUID-specific smart_scripts rows (entryorguid = -guid) are out of scope: both need the set of
// this creature's spawn guids resolved first, each against a different, ambiguous relation.
@Service()
export class CreatureExportService {
  private readonly queryService = inject(MysqlQueryService);

  export(entry: number): Observable<string> {
    return this.queryService.selectAll<CreatureTemplate>(CREATURE_TEMPLATE_TABLE, CREATURE_TEMPLATE_ID, entry).pipe(
      switchMap((creatureTemplate) => {
        const template = creatureTemplate[0];

        if (!template) {
          return of('');
        }

        return forkJoin({
          creatureTemplate: of(creatureTemplate),
          creatureTemplateModel: this.queryService.selectAll<CreatureTemplateModel>(
            CREATURE_TEMPLATE_MODEL_TABLE,
            CREATURE_TEMPLATE_MODEL_ID,
            entry,
          ),
          creatureTemplateAddon: this.queryService.selectAll<CreatureTemplateAddon>(
            CREATURE_TEMPLATE_ADDON_TABLE,
            CREATURE_TEMPLATE_ADDON_ID,
            entry,
          ),
          creatureTemplateResistance: this.queryService.selectAll<CreatureTemplateResistance>(
            CREATURE_TEMPLATE_RESISTANCE_TABLE,
            CREATURE_TEMPLATE_RESISTANCE_ID,
            entry,
          ),
          creatureTemplateSpell: this.queryService.selectAll<CreatureTemplateSpell>(
            CREATURE_TEMPLATE_SPELL_TABLE,
            CREATURE_TEMPLATE_SPELL_ID,
            entry,
          ),
          creatureTemplateMovement: this.queryService.selectAll<CreatureTemplateMovement>(
            CREATURE_TEMPLATE_MOVEMENT_TABLE,
            CREATURE_TEMPLATE_MOVEMENT_ID,
            entry,
          ),
          creatureOnkillReputation: this.queryService.selectAll<CreatureOnkillReputation>(
            CREATURE_ONKLL_REPUTATION_TABLE,
            CREATURE_ONKLL_REPUTATION_ID,
            entry,
          ),
          creatureEquipTemplate: this.queryService.selectAll<CreatureEquipTemplate>(
            CREATURE_EQUIP_TEMPLATE_TABLE,
            CREATURE_EQUIP_TEMPLATE_ID,
            entry,
          ),
          npcVendor: this.queryService.selectAll<NpcVendor>(NPC_VENDOR_TABLE, NPC_VENDOR_ID, entry),
          creatureDefaultTrainer: this.queryService.selectAll<CreatureDefaultTrainer>(
            CREATURE_DEFAULT_TRAINER_TABLE,
            CREATURE_DEFAULT_TRAINER_ID,
            entry,
          ),
          creatureQuestitem: this.queryService.selectAll<CreatureQuestitem>(CREATURE_QUESTITEM_TABLE, CREATURE_QUESTITEM_ID, entry),
          // creature_queststarter/_questender are edited from the Quest feature, keyed there by quest id;
          // `id` (this creature's entry) is only their secondary key, which is what this export needs.
          creatureQueststarter: this.queryService.selectAll<CreatureQueststarter>(
            CREATURE_QUESTSTARTER_TABLE,
            CREATURE_QUESTSTARTER_ID_2,
            entry,
          ),
          creatureQuestender: this.queryService.selectAll<CreatureQuestender>(CREATURE_QUESTENDER_TABLE, CREATURE_QUESTENDER_ID_2, entry),
          creatureText: this.queryService.selectAll<CreatureText>(CREATURE_TEXT_TABLE, CREATURE_ID, entry),
          smartScripts: this.queryService.query<SmartScripts>(
            `SELECT * FROM \`${SAI_TABLE}\` WHERE \`${SAI_ID_FIELDS[0]}\` = ${entry} AND \`${SAI_ID_FIELDS[1]}\` = 0`,
          ),
          creatureSpawn: this.queryService.selectAll<CreatureSpawn>(CREATURE_SPAWN_TABLE, CREATURE_SPAWN_ID, entry),
          creatureLootTemplate: this.lootRows<CreatureLootTemplate>(CREATURE_LOOT_TEMPLATE_TABLE, template[CREATURE_TEMPLATE_LOOT_ID]),
          pickpocketingLootTemplate: this.lootRows<PickpocketingLootTemplate>(
            PICKPOCKETING_LOOT_TEMPLATE_TABLE,
            template[CREATURE_TEMPLATE_PICKPOCKETING_LOOT_ID],
          ),
          skinningLootTemplate: this.lootRows<SkinningLootTemplate>(
            SKINNING_LOOT_TEMPLATE_TABLE,
            template[CREATURE_TEMPLATE_SKINNING_LOOT_ID],
          ),
        }).pipe(
          switchMap((rows) => {
            const guids = rows.creatureSpawn.map((row) => row[CREATURE_SPAWN_ID_2]);
            const creatureAddon = guids.length
              ? this.queryService.query<CreatureSpawnAddon>(
                  `SELECT * FROM \`${CREATURE_SPAWN_ADDON_TABLE}\` WHERE \`guid\` IN (${guids.join(', ')})`,
                )
              : of<CreatureSpawnAddon[]>([]);

            return forkJoin({ creatureAddon, timedActionlists: this.timedActionlists(rows.smartScripts) }).pipe(
              map(({ creatureAddon, timedActionlists }) =>
                this.buildQuery(rows, entry, {
                  lootId: template[CREATURE_TEMPLATE_LOOT_ID],
                  pickpocketLootId: template[CREATURE_TEMPLATE_PICKPOCKETING_LOOT_ID],
                  skinLootId: template[CREATURE_TEMPLATE_SKINNING_LOOT_ID],
                  spawnGuids: guids,
                  creatureAddon,
                  timedActionlists,
                }),
              ),
            );
          }),
        );
      }),
    );
  }

  private lootRows<T extends TableRow>(table: string, lootId: number | undefined): Observable<T[]> {
    return lootId ? this.queryService.selectAll<T>(table, LOOT_TEMPLATE_ID, lootId) : of([]);
  }

  /**
   * The rows of every timed actionlist these scripts can start, also through another actionlist, by actionlist id.
   * Ids are read from the actions: the `entry * 100` range is only a convention.
   * An id a script names is kept without rows too, while a random range only yields the ids that exist.
   */
  private timedActionlists(scripts: SmartScripts[], found = new Map<number, SmartScripts[]>()): Observable<Map<number, SmartScripts[]>> {
    const ids = new Set<number>();
    const conditions: string[] = [];

    for (const row of scripts) {
      if (row.action_type === SAI_ACTIONS.CALL_TIMED_ACTIONLIST) {
        ids.add(row.action_param1);
      } else if (row.action_type === SAI_ACTIONS.CALL_RANDOM_TIMED_ACTIONLIST) {
        [row.action_param1, row.action_param2, row.action_param3, row.action_param4, row.action_param5, row.action_param6].forEach((id) =>
          ids.add(id),
        );
      } else if (row.action_type === SAI_ACTIONS.CALL_RANDOM_RANGE_TIMED_ACTIONLIST) {
        conditions.push(`\`${SAI_ID_FIELDS[0]}\` BETWEEN ${row.action_param1} AND ${row.action_param2}`);
      }
    }

    const newIds = [...ids].filter((id) => id && !found.has(id));
    if (newIds.length > 0) {
      conditions.push(`\`${SAI_ID_FIELDS[0]}\` IN (${newIds.join(', ')})`);
    }

    if (conditions.length === 0) {
      return of(found);
    }

    return this.queryService
      .query<SmartScripts>(
        `SELECT * FROM \`${SAI_TABLE}\` WHERE \`${SAI_ID_FIELDS[1]}\` = ${SAI_TYPES.SAI_TYPE_TIMED_ACTIONLIST} AND (${conditions.join(' OR ')})`,
      )
      .pipe(
        switchMap((rows) => {
          // actionlists can call each other in a loop: only follow the ones not seen yet
          const newRows = rows.filter((row) => !found.has(row.entryorguid));
          newIds.forEach((id) => found.set(id, []));
          newRows.forEach((row) => found.set(row.entryorguid, [...(found.get(row.entryorguid) ?? []), row]));

          return this.timedActionlists(newRows, found);
        }),
      );
  }

  /** `DELETE` + `INSERT` when `rows` isn't empty, otherwise a `DELETE`-only statement so a stale destination row doesn't survive an import. */
  private tableQuery<T extends TableRow>(table: string, rows: T[], primaryKey: string, value: number): string {
    return rows.length > 0
      ? this.queryService.getFullDeleteInsertQuery(table, rows, primaryKey)
      : this.queryService.getDeleteQuery(table, `\`${primaryKey}\` = ${value}`);
  }

  private saiQuery(rows: SmartScripts[], entryOrGuid: number, sourceType: SAI_TYPES): string {
    return rows.length > 0
      ? this.queryService.getFullDeleteInsertQuery(SAI_TABLE, rows, SAI_ID_FIELDS[0], SAI_ID_FIELDS[1], true)
      : this.queryService.getDeleteQuery(SAI_TABLE, `\`${SAI_ID_FIELDS[0]}\` = ${entryOrGuid} AND \`${SAI_ID_FIELDS[1]}\` = ${sourceType}`);
  }

  /** Scoped by every spawn guid this creature has, not only the ones with their own addon row; skipped entirely without any spawn. */
  private spawnAddonQuery(rows: CreatureSpawnAddon[], guids: number[]): string {
    if (guids.length === 0) {
      return '';
    }

    return (
      this.queryService.getDeleteQuery(CREATURE_SPAWN_ADDON_TABLE, `\`${CREATURE_SPAWN_ADDON_ID_2}\` IN (${guids.join(', ')})`) +
      this.queryService.getInsertQuery(CREATURE_SPAWN_ADDON_TABLE, rows)
    );
  }

  /** Skipped entirely when the loot id itself is zero/undefined: there is no loot table row to scope a DELETE to. */
  private lootQuery<T extends TableRow>(table: string, rows: T[], lootId: number | undefined): string {
    return lootId ? this.tableQuery(table, rows, LOOT_TEMPLATE_ID, lootId) : '';
  }

  private buildQuery(
    rows: CreatureExportRows,
    entry: number,
    loot: {
      lootId: number | undefined;
      pickpocketLootId: number | undefined;
      skinLootId: number | undefined;
      spawnGuids: number[];
      creatureAddon: CreatureSpawnAddon[];
      timedActionlists: Map<number, SmartScripts[]>;
    },
  ): string {
    const parts = [
      this.tableQuery(CREATURE_TEMPLATE_TABLE, rows.creatureTemplate, CREATURE_TEMPLATE_ID, entry),
      this.tableQuery(CREATURE_TEMPLATE_MODEL_TABLE, rows.creatureTemplateModel, CREATURE_TEMPLATE_MODEL_ID, entry),
      this.tableQuery(CREATURE_TEMPLATE_ADDON_TABLE, rows.creatureTemplateAddon, CREATURE_TEMPLATE_ADDON_ID, entry),
      this.tableQuery(CREATURE_TEMPLATE_RESISTANCE_TABLE, rows.creatureTemplateResistance, CREATURE_TEMPLATE_RESISTANCE_ID, entry),
      this.tableQuery(CREATURE_TEMPLATE_SPELL_TABLE, rows.creatureTemplateSpell, CREATURE_TEMPLATE_SPELL_ID, entry),
      this.tableQuery(CREATURE_TEMPLATE_MOVEMENT_TABLE, rows.creatureTemplateMovement, CREATURE_TEMPLATE_MOVEMENT_ID, entry),
      this.tableQuery(CREATURE_ONKLL_REPUTATION_TABLE, rows.creatureOnkillReputation, CREATURE_ONKLL_REPUTATION_ID, entry),
      this.tableQuery(CREATURE_EQUIP_TEMPLATE_TABLE, rows.creatureEquipTemplate, CREATURE_EQUIP_TEMPLATE_ID, entry),
      this.tableQuery(NPC_VENDOR_TABLE, rows.npcVendor, NPC_VENDOR_ID, entry),
      this.tableQuery(CREATURE_DEFAULT_TRAINER_TABLE, rows.creatureDefaultTrainer, CREATURE_DEFAULT_TRAINER_ID, entry),
      this.tableQuery(CREATURE_QUESTITEM_TABLE, rows.creatureQuestitem, CREATURE_QUESTITEM_ID, entry),
      this.tableQuery(CREATURE_QUESTSTARTER_TABLE, rows.creatureQueststarter, CREATURE_QUESTSTARTER_ID_2, entry),
      this.tableQuery(CREATURE_QUESTENDER_TABLE, rows.creatureQuestender, CREATURE_QUESTENDER_ID_2, entry),
      this.tableQuery(CREATURE_TEXT_TABLE, rows.creatureText, CREATURE_ID, entry),
      this.saiQuery(rows.smartScripts, entry, SAI_TYPES.SAI_TYPE_CREATURE),
      ...[...loot.timedActionlists].map(([id, actionlist]) => this.saiQuery(actionlist, id, SAI_TYPES.SAI_TYPE_TIMED_ACTIONLIST)),
      this.tableQuery(CREATURE_SPAWN_TABLE, rows.creatureSpawn, CREATURE_SPAWN_ID, entry),
      this.spawnAddonQuery(loot.creatureAddon, loot.spawnGuids),
      this.lootQuery(CREATURE_LOOT_TEMPLATE_TABLE, rows.creatureLootTemplate, loot.lootId),
      this.lootQuery(PICKPOCKETING_LOOT_TEMPLATE_TABLE, rows.pickpocketingLootTemplate, loot.pickpocketLootId),
      this.lootQuery(SKINNING_LOOT_TEMPLATE_TABLE, rows.skinningLootTemplate, loot.skinLootId),
    ];

    return parts.filter(Boolean).join('\n');
  }
}
