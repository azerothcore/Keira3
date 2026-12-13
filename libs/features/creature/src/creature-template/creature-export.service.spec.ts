import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TableRow } from '@keira/shared/constants';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { firstValueFrom, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { CreatureExportService } from './creature-export.service';

describe('CreatureExportService', () => {
  const entry = 100;

  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideNoopAnimations()],
    }),
  );

  function setup(fixtures: Record<string, TableRow[]>) {
    const queryService = TestBed.inject(MysqlQueryService);
    const querySpy = vi.spyOn(queryService, 'query').mockImplementation((sql: string) => {
      const table = Object.keys(fixtures).find((name) => sql.includes(`\`${name}\``));
      return of(table ? fixtures[table] : []);
    });
    const service = TestBed.inject(CreatureExportService);

    return { service, querySpy };
  }

  it('exports creature_template plus every table directly keyed by its entry, the loot templates linked from it and its spawns', async () => {
    const { service } = setup({
      creature_template: [{ entry, lootid: 500, pickpocketloot: 501, skinloot: 502 }],
      creature_template_model: [{ CreatureID: entry, CreatureDisplayID: 1 }],
      creature_template_addon: [{ entry, mount: 1 }],
      creature_template_resistance: [{ CreatureID: entry, School: 1, Resistance: 10 }],
      creature_template_spell: [{ CreatureID: entry, Index: 0, Spell: 1000 }],
      creature_template_movement: [{ CreatureId: entry, Ground: 0 }],
      creature_onkill_reputation: [{ creature_id: entry, RewOnKillRepFaction1: 1 }],
      creature_equip_template: [{ CreatureID: entry, ItemID1: 1 }],
      npc_vendor: [{ entry, item: 1 }],
      creature_default_trainer: [{ CreatureId: entry, TrainerId: 1 }],
      creature_questitem: [{ CreatureEntry: entry, Idx: 0, ItemId: 1 }],
      creature_text: [{ CreatureID: entry, GroupID: 0, ID: 0, text: 'hello' }],
      smart_scripts: [{ entryorguid: entry, source_type: 0, id: 0 }],
      creature: [{ id: entry, guid: 9001 }],
      creature_addon: [{ guid: 9001, path_id: 1 }],
      creature_loot_template: [{ Entry: 500, Item: 1 }],
      pickpocketing_loot_template: [{ Entry: 501, Item: 2 }],
      skinning_loot_template: [{ Entry: 502, Item: 3 }],
    });

    const query = await firstValueFrom(service.export(entry));

    expect(query).toContain('DELETE FROM `creature_template` WHERE (`entry` = 100)');
    expect(query).toContain('DELETE FROM `creature_template_model` WHERE (`CreatureID` = 100)');
    expect(query).toContain('DELETE FROM `creature_template_addon` WHERE (`entry` = 100)');
    expect(query).toContain('DELETE FROM `creature_template_resistance` WHERE (`CreatureID` = 100)');
    expect(query).toContain('DELETE FROM `creature_template_spell` WHERE (`CreatureID` = 100)');
    expect(query).toContain('DELETE FROM `creature_template_movement` WHERE (`CreatureId` = 100)');
    expect(query).toContain('DELETE FROM `creature_onkill_reputation` WHERE (`creature_id` = 100)');
    expect(query).toContain('DELETE FROM `creature_equip_template` WHERE (`CreatureID` = 100)');
    expect(query).toContain('DELETE FROM `npc_vendor` WHERE (`entry` = 100)');
    expect(query).toContain('DELETE FROM `creature_default_trainer` WHERE (`CreatureId` = 100)');
    expect(query).toContain('DELETE FROM `creature_questitem` WHERE (`CreatureEntry` = 100)');
    expect(query).toContain('DELETE FROM `creature_text` WHERE (`CreatureID` = 100)');
    // smart_scripts is scoped to this entry's own entry (source_type 0), not any GUID-specific script
    expect(query).toContain('DELETE FROM `smart_scripts` WHERE (`entryorguid` = 100 AND `source_type` = 0)');
    expect(query).toContain('DELETE FROM `creature` WHERE (`id` = 100)');
    // the spawn's own guid (9001), not the creature's entry, scopes the spawn addon delete
    expect(query).toContain('DELETE FROM `creature_addon` WHERE (`guid` IN (9001))');
    // loot tables are scoped by the loot ids read off creature_template, not by the creature's entry
    expect(query).toContain('DELETE FROM `creature_loot_template` WHERE (`Entry` = 500)');
    expect(query).toContain('DELETE FROM `pickpocketing_loot_template` WHERE (`Entry` = 501)');
    expect(query).toContain('DELETE FROM `skinning_loot_template` WHERE (`Entry` = 502)');
  });

  it('skips the loot templates and spawn addons when the creature has no loot ids or spawns', async () => {
    const { service, querySpy } = setup({
      creature_template: [{ entry, lootid: 0, pickpocketloot: 0, skinloot: 0 }],
    });

    const query = await firstValueFrom(service.export(entry));

    expect(query).toBe(
      'DELETE FROM `creature_template` WHERE (`entry` = 100);\n' +
        'INSERT INTO `creature_template` (`entry`, `lootid`, `pickpocketloot`, `skinloot`) VALUES\n(100, 0, 0, 0);\n',
    );
    expect(querySpy.mock.calls.some(([sql]) => sql.includes('`creature_addon`'))).toBe(false);
    expect(querySpy.mock.calls.some(([sql]) => sql.includes('`creature_loot_template`'))).toBe(false);
    expect(querySpy.mock.calls.some(([sql]) => sql.includes('`pickpocketing_loot_template`'))).toBe(false);
    expect(querySpy.mock.calls.some(([sql]) => sql.includes('`skinning_loot_template`'))).toBe(false);
  });

  it('returns an empty string when the creature does not exist', async () => {
    const { service } = setup({});

    const query = await firstValueFrom(service.export(entry));

    expect(query).toBe('');
  });

  it('propagates a query failure', async () => {
    const queryService = TestBed.inject(MysqlQueryService);
    vi.spyOn(queryService, 'query').mockReturnValue(throwError(() => new Error('connection lost')));
    const service = TestBed.inject(CreatureExportService);

    await expect(firstValueFrom(service.export(entry))).rejects.toThrow('connection lost');
  });
});
