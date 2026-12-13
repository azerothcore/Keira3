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
  CREATURE_QUESTITEM_ID,
  CREATURE_QUESTITEM_TABLE,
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
  CreatureQuestitem,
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
  SKINNING_LOOT_TEMPLATE_TABLE,
  SkinningLootTemplate,
  SmartScripts,
} from '@keira/shared/acore-world-model';
import { TableRow } from '@keira/shared/constants';
import { MysqlQueryService } from '@keira/shared/db-layer';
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
  creatureText: CreatureText[];
  smartScripts: SmartScripts[];
  creatureSpawn: CreatureSpawn[];
  creatureLootTemplate: CreatureLootTemplate[];
  pickpocketingLootTemplate: PickpocketingLootTemplate[];
  skinningLootTemplate: SkinningLootTemplate[];
}

// Exports a creature_template entry and the tables directly keyed by it as one DELETE + INSERT
// SQL script. creature_formations (keyed by a spawn's member guid, not by the creature entry)
// and GUID-specific smart_scripts rows (entryorguid = -guid) are out of scope: both need the set
// of this creature's spawn guids resolved first, each against a different, ambiguous relation.
@Service()
export class CreatureExportService {
  private readonly queryService = inject(MysqlQueryService);

  export(entry: number): Observable<string> {
    return this.queryService.selectAll<CreatureTemplate>(CREATURE_TEMPLATE_TABLE, CREATURE_TEMPLATE_ID, entry).pipe(
      switchMap((creatureTemplate) => {
        const template = creatureTemplate[0];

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
          creatureText: this.queryService.selectAll<CreatureText>(CREATURE_TEXT_TABLE, CREATURE_ID, entry),
          smartScripts: this.queryService.query<SmartScripts>(
            `SELECT * FROM \`${SAI_TABLE}\` WHERE \`${SAI_ID_FIELDS[0]}\` = ${entry} AND \`${SAI_ID_FIELDS[1]}\` = 0`,
          ),
          creatureSpawn: this.queryService.selectAll<CreatureSpawn>(CREATURE_SPAWN_TABLE, CREATURE_SPAWN_ID, entry),
          creatureLootTemplate: this.lootRows<CreatureLootTemplate>(CREATURE_LOOT_TEMPLATE_TABLE, template?.[CREATURE_TEMPLATE_LOOT_ID]),
          pickpocketingLootTemplate: this.lootRows<PickpocketingLootTemplate>(
            PICKPOCKETING_LOOT_TEMPLATE_TABLE,
            template?.[CREATURE_TEMPLATE_PICKPOCKETING_LOOT_ID],
          ),
          skinningLootTemplate: this.lootRows<SkinningLootTemplate>(
            SKINNING_LOOT_TEMPLATE_TABLE,
            template?.[CREATURE_TEMPLATE_SKINNING_LOOT_ID],
          ),
        });
      }),
      switchMap((rows) => {
        const guids = rows.creatureSpawn.map((row) => row[CREATURE_SPAWN_ID_2]);
        const creatureAddon$ = guids.length
          ? this.queryService.query<CreatureSpawnAddon>(
              `SELECT * FROM \`${CREATURE_SPAWN_ADDON_TABLE}\` WHERE \`guid\` IN (${guids.join(', ')})`,
            )
          : of<CreatureSpawnAddon[]>([]);

        return creatureAddon$.pipe(map((creatureAddon) => ({ ...rows, creatureAddon })));
      }),
      map(({ creatureAddon, ...rows }) => this.buildQuery(rows, creatureAddon)),
    );
  }

  private lootRows<T extends TableRow>(table: string, lootId: number | undefined): Observable<T[]> {
    return lootId ? this.queryService.selectAll<T>(table, LOOT_TEMPLATE_ID, lootId) : of([]);
  }

  private buildQuery(rows: CreatureExportRows, creatureAddon: CreatureSpawnAddon[]): string {
    const parts = [
      this.queryService.getFullDeleteInsertQuery(CREATURE_TEMPLATE_TABLE, rows.creatureTemplate, CREATURE_TEMPLATE_ID),
      this.queryService.getFullDeleteInsertQuery(CREATURE_TEMPLATE_MODEL_TABLE, rows.creatureTemplateModel, CREATURE_TEMPLATE_MODEL_ID),
      this.queryService.getFullDeleteInsertQuery(CREATURE_TEMPLATE_ADDON_TABLE, rows.creatureTemplateAddon, CREATURE_TEMPLATE_ADDON_ID),
      this.queryService.getFullDeleteInsertQuery(
        CREATURE_TEMPLATE_RESISTANCE_TABLE,
        rows.creatureTemplateResistance,
        CREATURE_TEMPLATE_RESISTANCE_ID,
      ),
      this.queryService.getFullDeleteInsertQuery(CREATURE_TEMPLATE_SPELL_TABLE, rows.creatureTemplateSpell, CREATURE_TEMPLATE_SPELL_ID),
      this.queryService.getFullDeleteInsertQuery(
        CREATURE_TEMPLATE_MOVEMENT_TABLE,
        rows.creatureTemplateMovement,
        CREATURE_TEMPLATE_MOVEMENT_ID,
      ),
      this.queryService.getFullDeleteInsertQuery(
        CREATURE_ONKLL_REPUTATION_TABLE,
        rows.creatureOnkillReputation,
        CREATURE_ONKLL_REPUTATION_ID,
      ),
      this.queryService.getFullDeleteInsertQuery(CREATURE_EQUIP_TEMPLATE_TABLE, rows.creatureEquipTemplate, CREATURE_EQUIP_TEMPLATE_ID),
      this.queryService.getFullDeleteInsertQuery(NPC_VENDOR_TABLE, rows.npcVendor, NPC_VENDOR_ID),
      this.queryService.getFullDeleteInsertQuery(CREATURE_DEFAULT_TRAINER_TABLE, rows.creatureDefaultTrainer, CREATURE_DEFAULT_TRAINER_ID),
      this.queryService.getFullDeleteInsertQuery(CREATURE_QUESTITEM_TABLE, rows.creatureQuestitem, CREATURE_QUESTITEM_ID),
      this.queryService.getFullDeleteInsertQuery(CREATURE_TEXT_TABLE, rows.creatureText, CREATURE_ID),
      this.queryService.getFullDeleteInsertQuery(SAI_TABLE, rows.smartScripts, SAI_ID_FIELDS[0], SAI_ID_FIELDS[1], true),
      this.queryService.getFullDeleteInsertQuery(CREATURE_SPAWN_TABLE, rows.creatureSpawn, CREATURE_SPAWN_ID),
      this.queryService.getFullDeleteInsertQuery(CREATURE_SPAWN_ADDON_TABLE, creatureAddon, null, CREATURE_SPAWN_ADDON_ID_2),
      this.queryService.getFullDeleteInsertQuery(CREATURE_LOOT_TEMPLATE_TABLE, rows.creatureLootTemplate, LOOT_TEMPLATE_ID),
      this.queryService.getFullDeleteInsertQuery(PICKPOCKETING_LOOT_TEMPLATE_TABLE, rows.pickpocketingLootTemplate, LOOT_TEMPLATE_ID),
      this.queryService.getFullDeleteInsertQuery(SKINNING_LOOT_TEMPLATE_TABLE, rows.skinningLootTemplate, LOOT_TEMPLATE_ID),
    ];

    return parts.filter(Boolean).join('\n');
  }
}
