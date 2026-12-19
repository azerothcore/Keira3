import { squelConfig } from '@keira/shared/config';
import { QueryForm, TableRow } from '@keira/shared/constants';
import { lastValueFrom, map, Observable } from 'rxjs';
import squel, { Select } from 'squel';

export abstract class BaseQueryService {
  protected cache = new Map<string, Map<string, Promise<unknown>>>();
  protected readonly squelConfig = squelConfig;

  abstract query<T extends TableRow>(queryString: string): Observable<T[] | undefined>;

  // Input query format must be: SELECT something AS v FROM ...
  queryValue<T extends string | number>(query: string): Observable<T | null> {
    return this.query(query).pipe(map((data) => (data && data[0] ? (data[0]['v'] as T) : null)));
  }

  queryValueToPromise<T extends string | number>(query: string): Promise<T | null | undefined> {
    return this.queryValue<T>(query).toPromise();
  }

  queryToPromiseCached<T extends TableRow>(cacheId: string, id: string, query: string): Promise<T[]> {
    let cacheEntry = this.cache.get(cacheId);

    if (!cacheEntry) {
      cacheEntry = new Map<string, Promise<string>>();
      this.cache.set(cacheId, cacheEntry);
    }

    if (!cacheEntry.get(id)) {
      this.cachePromise(cacheEntry, id, lastValueFrom(this.query<T>(query)));
    }

    return cacheEntry.get(id) as Promise<T[]>;
  }

  queryValueToPromiseCached<T extends string | number>(cacheId: string, id: string, query: string): Promise<T> {
    let cacheEntry = this.cache.get(cacheId);

    if (!cacheEntry) {
      cacheEntry = new Map<string, Promise<string>>();
      this.cache.set(cacheId, cacheEntry);
    }

    if (!cacheEntry.get(id)) {
      this.cachePromise(cacheEntry, id, lastValueFrom(this.queryValue<T>(query)));
    }

    return cacheEntry.get(id) as Promise<T>;
  }

  // a failed query is not cached, so the next call for the same id runs it again
  private cachePromise(cacheEntry: Map<string, Promise<unknown>>, id: string, promise: Promise<unknown>): void {
    cacheEntry.set(
      id,
      promise.catch((error: unknown) => {
        cacheEntry.delete(id);
        throw error;
      }),
    );
  }

  getSearchQuery<T>(
    table: string,
    queryForm: QueryForm<T>,
    selectFields: string[] | null = null,
    groupFields: string[] | null = null,
    orderFields: string[] | null = null,
  ): string {
    return this.getSearchQueryBuilder(table, queryForm, selectFields, groupFields, orderFields).toString();
  }

  /** The query `getSearchQuery` returns, still open to further conditions. */
  protected getSearchQueryBuilder<T>(
    table: string,
    queryForm: QueryForm<T>,
    selectFields: string[] | null = null,
    groupFields: string[] | null = null,
    orderFields: string[] | null = null,
  ): Select {
    const query = squel.select(this.squelConfig).from(table);

    if (selectFields) {
      query.fields(selectFields);
    }

    const filters = queryForm.fields;

    for (const filterKey in filters) {
      const filter = filters[filterKey];
      if (filter !== undefined && filter !== null && filter !== '') {
        query.where(`\`${filterKey}\` LIKE ?`, `%${filter}%`);
      }
    }

    if (groupFields) {
      for (const groupField of groupFields) {
        query.group(groupField);
      }
    }

    if (orderFields) {
      for (const orderField of orderFields) {
        query.order(orderField);
      }
    }

    if (queryForm.limit) {
      query.limit(Number(queryForm.limit));
    }

    return query;
  }
}
