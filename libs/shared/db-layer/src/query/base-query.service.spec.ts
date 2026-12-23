import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Service, provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { QueryForm } from '@keira/shared/constants';
import { BaseQueryService } from './base-query.service';

describe('BaseQueryService', () => {
  @Service()
  class TestQueryService extends BaseQueryService {
    query(_queryString: string) {
      return of([]);
    }
  }

  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideNoopAnimations()],
    }),
  );

  const setup = () => {
    const service = TestBed.inject(TestQueryService);
    return { service };
  };

  describe('queryValue()', () => {
    it('should correctly work', async () => {
      const { service } = setup();
      const value = 'mock result value';
      vi.spyOn(service, 'query').mockReturnValue(of([{ v: value }]) as any);
      const query = 'SELECT something AS v FROM my_table WHERE index = 123';

      expect(await service.queryValueToPromise(query)).toEqual(value);
      expect(service.query).toHaveBeenCalledExactlyOnceWith(query);
    });

    it('should be safe in case of no results', async () => {
      const { service } = setup();
      vi.spyOn(service, 'query').mockReturnValue(of([]));
      const query = 'SELECT something AS v FROM my_table WHERE index = 123';

      expect(await service.queryValueToPromise(query)).toEqual(null);
      expect(service.query).toHaveBeenCalledExactlyOnceWith(query);
    });
  });

  describe('cached queries', () => {
    it('should cache a successful query', async () => {
      const { service } = setup();
      const querySpy = vi.spyOn(service, 'query').mockReturnValue(of([{ v: 5 }]) as any);

      expect(await service.queryValueToPromiseCached('cacheId', '1', 'SELECT 5 AS v')).toEqual(5);
      expect(await service.queryValueToPromiseCached('cacheId', '1', 'SELECT 5 AS v')).toEqual(5);
      expect(await service.queryToPromiseCached('rowsId', '1', 'SELECT 5 AS v')).toEqual([{ v: 5 }]);
      expect(await service.queryToPromiseCached('rowsId', '1', 'SELECT 5 AS v')).toEqual([{ v: 5 }]);

      expect(querySpy).toHaveBeenCalledTimes(2);
    });

    it('should run a failed query again on the next call', async () => {
      const { service } = setup();
      const error = new Error('connection lost');
      const querySpy = vi
        .spyOn(service, 'query')
        .mockReturnValueOnce(throwError(() => error))
        .mockReturnValueOnce(throwError(() => error))
        .mockReturnValue(of([{ v: 5 }]) as any);

      await expect(service.queryValueToPromiseCached('cacheId', '1', 'SELECT 5 AS v')).rejects.toBe(error);
      await expect(service.queryToPromiseCached('rowsId', '1', 'SELECT 5 AS v')).rejects.toBe(error);
      expect(await service.queryValueToPromiseCached('cacheId', '1', 'SELECT 5 AS v')).toEqual(5);
      expect(await service.queryToPromiseCached('rowsId', '1', 'SELECT 5 AS v')).toEqual([{ v: 5 }]);

      expect(querySpy).toHaveBeenCalledTimes(4);
    });
  });

  describe('getSearchQuery()', () => {
    const table = 'my_keira3';

    it('should properly work when fields are empty strings', () => {
      const { service } = setup();
      const queryForm: QueryForm<any> = {
        fields: {
          myField1: '',
          myField2: '',
        },
      };

      expect(service.getSearchQuery(table, queryForm)).toEqual('SELECT * ' + 'FROM `my_keira3`');
    });

    it('should properly work when using fields', () => {
      const { service } = setup();
      const queryForm: QueryForm<any> = {
        fields: {
          myField1: 'myValue1',
          myField2: 'myValue2',
        },
      };

      expect(service.getSearchQuery(table, queryForm)).toEqual(
        'SELECT * ' + "FROM `my_keira3` WHERE (`myField1` LIKE '%myValue1%') AND (`myField2` LIKE '%myValue2%')",
      );
    });

    it('should properly work when using fields that contain special characters', () => {
      const { service } = setup();
      const queryForm: QueryForm<any> = {
        fields: {
          myField1: `The People's Militia`,
          myField2: `Mi illumino d'immenso`,
        },
      };

      expect(service.getSearchQuery(table, queryForm)).toEqual(
        'SELECT * ' +
          "FROM `my_keira3` WHERE (`myField1` LIKE '%The People\\'s Militia%') " +
          "AND (`myField2` LIKE '%Mi illumino d\\'immenso%')",
      );
    });

    describe('when the searched text holds characters special to SQL', () => {
      const searchFor = (myField1: string | number): string => {
        const { service } = setup();
        return service.getSearchQuery(table, { fields: { myField1 } });
      };

      it('should keep a question mark as part of the text', () => {
        expect(searchFor('Who dares?')).toEqual("SELECT * FROM `my_keira3` WHERE (`myField1` LIKE '%Who dares?%')");
      });

      it('should escape a trailing backslash so that it does not escape the closing quote', () => {
        expect(searchFor('C:\\')).toEqual("SELECT * FROM `my_keira3` WHERE (`myField1` LIKE '%C:\\\\%')");
      });

      it('should escape both the backslash and the quote of an injection attempt', () => {
        expect(searchFor("\\' OR 1=1 -- ")).toEqual("SELECT * FROM `my_keira3` WHERE (`myField1` LIKE '%\\\\\\' OR 1=1 -- %')");
      });

      it('should leave the LIKE wildcards typed by the user working', () => {
        expect(searchFor('Ser_ant 50%')).toEqual("SELECT * FROM `my_keira3` WHERE (`myField1` LIKE '%Ser_ant 50%%')");
      });

      it('should match a number as text', () => {
        expect(searchFor(1234)).toEqual("SELECT * FROM `my_keira3` WHERE (`myField1` LIKE '%1234%')");
      });
    });

    it('should properly work when using fields and limit', () => {
      const { service } = setup();
      const queryForm: QueryForm<any> = {
        fields: {
          myField1: 'myValue1',
          myField2: 'myValue2',
        },
        limit: 20,
      };

      expect(service.getSearchQuery(table, queryForm)).toEqual(
        'SELECT * ' + "FROM `my_keira3` WHERE (`myField1` LIKE '%myValue1%') AND (`myField2` LIKE '%myValue2%') LIMIT 20",
      );
    });

    it('should properly work when using limit only', () => {
      const { service } = setup();
      const queryForm: QueryForm<any> = {
        fields: {
          param: null,
        },
        limit: 20,
      };

      expect(service.getSearchQuery(table, queryForm)).toEqual('SELECT * ' + 'FROM `my_keira3` LIMIT 20');
    });

    it('should properly work when using fields, limit, selectFields and groupField', () => {
      const { service } = setup();
      const queryForm: QueryForm<any> = {
        fields: {
          myField1: 'myValue1',
          myField2: 'myValue2',
        },
        limit: 20,
      };

      const selectFields = ['sel1', 'sel2'];
      const groupFields = ['sel1', 'sel2', 'sel3'];

      expect(service.getSearchQuery(table, queryForm, selectFields, groupFields)).toEqual(
        'SELECT `sel1`, `sel2` ' +
          "FROM `my_keira3` WHERE (`myField1` LIKE '%myValue1%') AND (`myField2` LIKE '%myValue2%') " +
          'GROUP BY sel1, sel2, sel3 LIMIT 20',
      );
    });

    it('should properly work when using orderFields', () => {
      const { service } = setup();
      const queryForm: QueryForm<any> = {
        fields: {
          param: null,
        },
        limit: 50,
      };

      expect(service.getSearchQuery(table, queryForm, null, null, ['myField'])).toEqual(
        'SELECT * ' + 'FROM `my_keira3` ORDER BY myField ASC LIMIT 50',
      );
    });

    it('should properly work when using multiple orderFields', () => {
      const { service } = setup();
      const queryForm: QueryForm<any> = {
        fields: {
          param: null,
        },
      };

      expect(service.getSearchQuery(table, queryForm, null, null, ['myField1', 'myField2'])).toEqual(
        'SELECT * ' + 'FROM `my_keira3` ORDER BY myField1 ASC, myField2 ASC',
      );
    });

    it('should append the ascending ORDER BY before the LIMIT', () => {
      const { service } = setup();
      const queryForm: QueryForm<any> = {
        fields: {
          ID: null,
        },
        limit: 50,
      };

      expect(service.getSearchQuery('creature_immunities', queryForm, null, null, ['ID'])).toEqual(
        'SELECT * FROM `creature_immunities` ORDER BY ID ASC LIMIT 50',
      );
    });
  });
});
