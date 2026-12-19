import { inject, Service } from '@angular/core';
import { ItemExtendedCost, Lock } from '@keira/shared/acore-world-model';
import { DungeonMapFloor, WorldMapArea, WorldMapOverlay } from '@keira/shared/map-viewer';
import { ConfigService } from '@keira/shared/common-services';
import { sqliteSquelConfig } from '@keira/shared/config';
import { TableRow } from '@keira/shared/constants';
import { from, Observable, of, shareReplay, tap } from 'rxjs';
import { SqliteService } from '../sqlite.service';
import { BaseQueryService } from './base-query.service';

@Service()
export class SqliteQueryService extends BaseQueryService {
  private readonly sqliteService = inject(SqliteService);
  private readonly configService = inject(ConfigService);
  protected override readonly squelConfig = sqliteSquelConfig;

  private itemDisplayIdCache: Observable<string | null>[] = [];
  private spellDisplayIdCache: Observable<string | null>[] = [];

  /* v8 ignore next -- Note: will be tested in e2e */
  query<T extends TableRow>(queryString: string, silent = false): Observable<T[]> {
    return this.sqliteService.dbQuery<T>(queryString).pipe(
      tap((val) => {
        if (this.configService.debugMode() && !silent) {
          console.info(`\n${queryString}`);
          console.info(val);
        }
      }),
    );
  }

  getIconByItemDisplayId(displayId: string | number): Observable<string | null> {
    displayId = Number(displayId);

    if (!this.itemDisplayIdCache[displayId]) {
      this.itemDisplayIdCache[displayId] = this.queryValue<string>(
        `SELECT icon AS v FROM display_icons WHERE displayId = ${displayId}`,
      ).pipe(shareReplay());
    }

    return this.itemDisplayIdCache[displayId];
  }

  getSpellNameById(spellId: string | number): Promise<string> {
    return this.queryValueToPromiseCached('getSpellNameById', String(spellId), `SELECT spellName AS v FROM spells WHERE id = ${spellId}`);
  }

  getIconBySpellDisplayId(displayId: string | number): Observable<string | null> {
    displayId = Number(displayId);

    if (!this.spellDisplayIdCache[displayId]) {
      this.spellDisplayIdCache[displayId] = this.queryValue<string>(`SELECT icon AS v FROM spells_icon WHERE ID = ${displayId}`).pipe(
        shareReplay(),
      );
    }

    return this.spellDisplayIdCache[displayId];
  }

  getDisplayIdBySpellId(id: string | number | undefined): Observable<string | number | undefined> {
    return !!id
      ? from(this.queryValueToPromiseCached('getDisplayIdBySpellId', String(id), `SELECT spellIconID AS v FROM spells WHERE ID = ${id}`))
      : of(undefined);
  }

  getSkillNameById(skillId: string | number): Promise<string> {
    return this.queryValueToPromiseCached<string>(
      'getSkillNameById',
      String(skillId),
      `SELECT name AS v FROM skills WHERE id = ${skillId}`,
    );
  }

  getFactionNameById(id: string | number): Promise<string> {
    return this.queryValueToPromiseCached<string>(
      'getFactionNameById',
      String(id),
      `SELECT m_name_lang_1 AS v FROM factions WHERE m_ID = ${id}`,
    );
  }

  getFactionNameByNameId(id: string | number): Promise<string> {
    return this.queryValueToPromiseCached<string>(
      'getFactionNameByNameId',
      String(id),
      `SELECT m_name_lang_1 AS v FROM factions WHERE faction_name_id = ${id}`,
    );
  }

  getMapNameById(id: string | number): Promise<string> {
    return this.queryValueToPromiseCached<string>('getMapNameById', String(id), `SELECT m_MapName_lang1 AS v FROM maps WHERE m_ID = ${id}`);
  }

  getAreaNameById(id: string | number): Promise<string> {
    return this.queryValueToPromiseCached<string>(
      'getAreaNameById',
      String(id),
      `SELECT m_AreaName_lang AS v FROM areas_and_zones WHERE m_ID = ${id}`,
    );
  }

  getEventNameByHolidayId(id: string | number): Promise<string> {
    return this.queryValueToPromiseCached<string>('getEventNameByHolidayId', String(id), `SELECT name AS v FROM holiday WHERE id = ${id}`);
  }

  getSocketBonusById(id: string | number): Promise<string> {
    return this.queryValueToPromiseCached<string>(
      'getSocketBonusById',
      String(id),
      `SELECT name AS v FROM item_enchantment WHERE id = ${id}`,
    );
  }

  getSpellDescriptionById(spellId: string | number): Promise<string> {
    return this.queryValueToPromiseCached<string>(
      'getSpellDescriptionById',
      String(spellId),
      `SELECT Description AS v FROM spells WHERE id = ${spellId}`,
    );
  }

  getLockById(id: string | number): Promise<Lock[]> {
    return this.queryToPromiseCached<Lock>('getLockById', String(id), `SELECT * FROM lock WHERE id = ${id}`);
  }

  getRewardXP(RewardXPDifficulty: string | number, QuestLevel: string | number): Promise<string> {
    return this.queryValueToPromiseCached<string>(
      'getRewardXP',
      String(RewardXPDifficulty) + '_' + String(QuestLevel),
      `SELECT field${Number(RewardXPDifficulty) + 1} AS v FROM questxp WHERE id = ${QuestLevel}`,
    );
  }

  getItemExtendedCost(IDs: number[]): Promise<ItemExtendedCost[]> {
    return this.queryToPromiseCached<ItemExtendedCost>(
      'getItemExtendedCost',
      String(IDs.join(',')),
      `SELECT * FROM item_extended_cost WHERE id IN (${IDs.join(',')})`,
    );
  }

  getCreatureEntryByItemSpellId(SpellID: number): Promise<number> {
    return this.queryValueToPromiseCached<number>(
      'getCreatureEntryByItemSpellId',
      String(SpellID),
      `SELECT EffectMiscValue_0 AS v FROM spells_effects WHERE SpellID=${SpellID}`,
    );
  }

  getAllWorldMapAreas(): Promise<WorldMapArea[]> {
    return this.queryToPromiseCached<WorldMapArea>('getAllWorldMapAreas', 'all', `SELECT *, 0 AS Floor FROM worldmaparea_dbc`);
  }

  getAllWorldMapOverlays(): Promise<WorldMapOverlay[]> {
    // Placement is OffsetX/OffsetY + TextureWidth/Height; the MapPointX/Y columns are unused (always 0).
    return this.queryToPromiseCached<WorldMapOverlay>(
      'getAllWorldMapOverlays',
      'all',
      `SELECT MapAreaID AS mapAreaId, OffsetX AS x, OffsetY AS y, TextureWidth AS w, TextureHeight AS h FROM worldmapoverlay_dbc`,
    );
  }

  getAllDungeonMapFloors(): Promise<DungeonMapFloor[]> {
    // DungeonMap.dbc's MinX/MaxX run along the map image's horizontal axis, which is world Y (position_y).
    return this.queryToPromiseCached<DungeonMapFloor>(
      'getAllDungeonMapFloors',
      'all',
      `SELECT MapID, FloorIndex AS Floor, MaxX AS LocLeft, MinX AS LocRight, MaxY AS LocTop, MinY AS LocBottom FROM dungeonmap_dbc`,
    );
  }

  getItemDisplayInfoByItemId(itemId: string | number): Promise<{ ItemDisplayInfoID: number; DisplayType: number }[]> {
    return this.queryToPromiseCached<{ ItemDisplayInfoID: number; DisplayType: number }>(
      'getItemDisplayInfoByItemId',
      String(itemId),
      `SELECT ItemDisplayInfoID, DisplayType FROM item_appearance WHERE ID = (SELECT ItemAppearanceID FROM item_modified_appearance WHERE ItemID = ${itemId})`,
    );
  }
}
