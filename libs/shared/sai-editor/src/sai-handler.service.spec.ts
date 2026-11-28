import { vi } from 'vitest';
/*eslint camelcase: ["error", {properties: "never"}]*/
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';

import { SAI_TYPES } from '@keira/shared/acore-world-model';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { lastValueFrom, of } from 'rxjs';
import { instance, mock } from 'ts-mockito';
import { SaiHandlerService } from './sai-handler.service';

describe('SaiHandlerService', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: MysqlQueryService, useValue: instance(mock(MysqlQueryService)) },
      ],
    }),
  );

  for (const { rows, exists } of [
    { rows: [], exists: false },
    { rows: [{ id: 0 }], exists: true },
  ]) {
    it(`hasScript() should report ${exists} when the script has ${rows.length} rows`, async () => {
      const service = TestBed.inject(SaiHandlerService);
      const querySpy = vi.spyOn(TestBed.inject(MysqlQueryService), 'query').mockReturnValue(of(rows));

      const result = await lastValueFrom(service.hasScript(SAI_TYPES.SAI_TYPE_CREATURE, 1234));

      expect(result).toBe(exists);
      expect(querySpy).toHaveBeenCalledExactlyOnceWith('SELECT * FROM smart_scripts WHERE source_type = 0 AND entryorguid = 1234');
    });
  }

  for (const { testId, sourceType, entryOrGuid, isNew } of [
    { testId: 1, sourceType: 1, entryOrGuid: 111, isNew: true },
    { testId: 2, sourceType: 2, entryOrGuid: 222, isNew: false },
  ]) {
    it(`selectFromEntity() should correctly work [${testId}]`, () => {
      const service: SaiHandlerService = TestBed.inject(SaiHandlerService);
      const queryService: MysqlQueryService = TestBed.inject(MysqlQueryService);
      const mockResults = isNew ? [] : ['some result'];
      vi.spyOn(queryService, 'query').mockReturnValue(of(mockResults as any));
      vi.spyOn(service, 'select').mockImplementation(() => undefined);

      service.selectFromEntity(sourceType, entryOrGuid);
      expect(queryService.query).toHaveBeenCalledTimes(1);
      expect(queryService.query).toHaveBeenCalledWith(
        `SELECT * FROM smart_scripts WHERE source_type = ${sourceType} AND entryorguid = ${entryOrGuid}`,
      );
      expect(service.select).toHaveBeenCalledTimes(1);
      expect(service.select).toHaveBeenCalledWith(isNew, { source_type: sourceType, entryorguid: entryOrGuid });
    });
  }

  const entry = 100;

  for (const { sourceType, id, expectedQuery } of [
    {
      sourceType: SAI_TYPES.SAI_TYPE_CREATURE,
      id: entry,
      expectedQuery: `UPDATE \`creature_template\` SET \`AIName\` = 'SmartAI' WHERE \`entry\` = ${entry};`,
    },
    {
      sourceType: SAI_TYPES.SAI_TYPE_GAMEOBJECT,
      id: entry,
      expectedQuery: `UPDATE \`gameobject_template\` SET \`AIName\` = 'SmartGameObjectAI' WHERE \`entry\` = ${entry};`,
    },
    {
      sourceType: SAI_TYPES.SAI_TYPE_AREATRIGGER,
      id: entry,
      expectedQuery:
        `DELETE FROM \`areatrigger_scripts\` WHERE \`entry\` = ${entry};\n` +
        `INSERT INTO \`areatrigger_scripts\` (\`entry\`, \`ScriptName\`) VALUES (${entry}, 'SmartTrigger');`,
    },
    {
      sourceType: SAI_TYPES.SAI_TYPE_TIMED_ACTIONLIST,
      id: entry,
      expectedQuery: null,
    },
    {
      sourceType: SAI_TYPES.SAI_TYPE_CREATURE,
      id: -entry,
      expectedQuery: null,
    },
  ]) {
    it(`when selecting, the templateQuery should be updated [${sourceType}]`, () => {
      const service: SaiHandlerService = TestBed.inject(SaiHandlerService);
      vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(() => undefined);

      service.select(false, { source_type: sourceType, entryorguid: id });

      expect(service.templateQuery).toEqual(expectedQuery as string);
    });
  }

  it('navigation should not be triggered when navigate is false', () => {
    const service: SaiHandlerService = TestBed.inject(SaiHandlerService);
    const spy = vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(() => undefined);

    service.select(false, { source_type: 1, entryorguid: 123 }, 'Mock Name', false);

    expect(spy).toHaveBeenCalledTimes(0);
  });

  describe('getName() should work correctly', () => {
    const mockName = 'Mock Name';

    const cases: {
      testId: number;
      sourceType: number;
      entryorguid: number;
      name: string;
      returnValue: { name: string }[];
      expectedName: string;
      expectedQuery: string;
    }[] = [
      {
        testId: 1,
        sourceType: SAI_TYPES.SAI_TYPE_TIMED_ACTIONLIST,
        entryorguid: 12301,
        name: mockName,
        returnValue: [{ name: mockName }],
        expectedName: mockName,
        expectedQuery: 'SELECT name FROM creature_template WHERE entry = 123',
      },
      {
        testId: 2,
        sourceType: SAI_TYPES.SAI_TYPE_CREATURE,
        entryorguid: -123,
        name: mockName,
        returnValue: [{ name: mockName }],
        expectedName: mockName,
        expectedQuery: 'SELECT ct.name FROM creature_template AS ct INNER JOIN creature AS c ON c.id = ct.entry WHERE c.guid = 123',
      },
      {
        testId: 3,
        sourceType: SAI_TYPES.SAI_TYPE_CREATURE,
        entryorguid: 123,
        name: mockName,
        returnValue: [],
        expectedName: '',
        expectedQuery: 'SELECT name FROM creature_template WHERE entry = 123',
      },
      {
        testId: 4,
        sourceType: SAI_TYPES.SAI_TYPE_GAMEOBJECT,
        entryorguid: -123,
        name: mockName,
        returnValue: [{ name: mockName }],
        expectedName: mockName,
        expectedQuery: 'SELECT ct.name FROM gameobject_template AS ct INNER JOIN gameobject AS c ON c.id = ct.entry WHERE c.guid = 123',
      },
      {
        testId: 5,
        sourceType: SAI_TYPES.SAI_TYPE_GAMEOBJECT,
        entryorguid: 123,
        name: mockName,
        returnValue: [{ name: mockName }],
        expectedName: mockName,
        expectedQuery: 'SELECT name FROM gameobject_template WHERE entry = 123',
      },
    ];

    for (const { testId, sourceType, entryorguid, name, returnValue, expectedName, expectedQuery } of cases) {
      it(`${testId}`, () => {
        const service: SaiHandlerService = TestBed.inject(SaiHandlerService);
        const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(() => undefined);
        const queryService = TestBed.inject(MysqlQueryService);
        const querySpy = vi.spyOn(queryService, 'query').mockImplementation(() => undefined);

        service.select(false, { source_type: sourceType, entryorguid }, name, false);

        querySpy.mockReturnValue(of(returnValue));
        service.getName().subscribe((actualName) => {
          // TODO: this should not be inside subscribe
          expect(actualName).toEqual(expectedName);
          expect(navigateSpy).toHaveBeenCalledTimes(0);
          expect(querySpy).toHaveBeenCalledTimes(1);
          expect(querySpy).toHaveBeenCalledWith(expectedQuery);
        });

        service.select(false, { source_type: undefined, entryorguid: -123 }, mockName, false);

        querySpy.mockReturnValue(of());
        service.getName().subscribe((actualName) => {
          expect(actualName).toEqual(`Unknown source_type`);
        });
      });
    }
  });
});
