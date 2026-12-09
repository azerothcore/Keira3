import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { inject, Service, provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { of, throwError } from 'rxjs';
import { instance, mock } from 'ts-mockito';
import { MysqlQueryService } from '@keira/shared/db-layer';

import { ITEM_TEMPLATE_SEARCH_FIELDS, ITEM_TEMPLATE_TABLE, ItemTemplate } from '@keira/shared/acore-world-model';
import { SearchService } from './search.service';

import { mockChangeDetectorRef } from '@keira/shared/test-utils';

describe('SearchService', () => {
  const newQuery = '-- new query';

  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: MysqlQueryService, useValue: instance(mock(MysqlQueryService)) },
        { provide: ToastrService, useValue: instance(mock(ToastrService)) },
        { provide: TranslateService, useValue: instance(mock(TranslateService)) },
      ],
    }),
  );

  @Service()
  class TestSearchService extends SearchService<ItemTemplate> {
    override readonly queryService = inject(MysqlQueryService);
    protected override readonly entityTable = ITEM_TEMPLATE_TABLE;
    protected override readonly fieldList = ITEM_TEMPLATE_SEARCH_FIELDS;
    constructor() {
      super();
      this.init();
    }
  }

  function setup() {
    const service = TestBed.inject(TestSearchService);
    return { service };
  }

  describe('when queryForm value is changed', () => {
    function setupQueryFormChanged() {
      const parent = setup();
      const spy = vi.spyOn(TestBed.inject(MysqlQueryService), 'getSearchQuery').mockReturnValue(newQuery);
      parent.service.query = undefined as any;
      return { ...parent, spy };
    }

    it('should update the query if the form is valid', () => {
      const { service, spy } = setupQueryFormChanged();
      service.queryForm.controls.limit?.setValue(123);

      expect(spy).toHaveBeenCalledWith(service['entityTable'], service.queryForm.getRawValue(), undefined, undefined, undefined);
      expect(service.query).toEqual(newQuery);
    });

    it('should not update the query if the form is invalid', () => {
      const { service, spy } = setupQueryFormChanged();
      service.queryForm.controls.fields?.setErrors({ error: 'some error' });

      service.queryForm.controls.limit?.setValue(123);

      expect(spy).toHaveBeenCalledTimes(0);
      expect(service.query).toBeUndefined();
    });
  });

  it('onSearch() should execute the query and update the rows with the result', () => {
    const { service } = setup();
    const newRows = [{ entry: 1 }, { entry: 2 }] as ItemTemplate[];
    const spy = vi.spyOn(TestBed.inject(MysqlQueryService), 'query').mockReturnValue(of(newRows));
    service.rows = undefined;
    service.query = newQuery;

    service.onSearch(mockChangeDetectorRef);

    expect(spy).toHaveBeenCalledWith(newQuery);
    expect(service.rows).toEqual(newRows as any);
  });

  it('onSearch() should show a translated error toast and leave the rows untouched when the query fails', () => {
    const { service } = setup();
    vi.spyOn(TestBed.inject(MysqlQueryService), 'query').mockReturnValue(throwError(() => new Error('mock error')));
    const translateSpy = vi.spyOn(TestBed.inject(TranslateService), 'instant').mockReturnValue('translated error');
    const toastrErrorSpy = vi.spyOn(TestBed.inject(ToastrService), 'error').mockImplementation(() => undefined as any);
    const previousRows = [{ entry: 1 }] as ItemTemplate[];
    service.rows = previousRows;
    service.query = newQuery;

    service.onSearch(mockChangeDetectorRef);

    expect(translateSpy).toHaveBeenCalledExactlyOnceWith('SEARCH_ERROR');
    expect(toastrErrorSpy).toHaveBeenCalledExactlyOnceWith('translated error');
    expect(service.rows).toBe(previousRows);
  });

  describe('when the sub-class supplies orderFields', () => {
    @Service()
    class TestOrderedSearchService extends SearchService<ItemTemplate> {
      override readonly queryService = inject(MysqlQueryService);
      protected override readonly entityTable = ITEM_TEMPLATE_TABLE;
      protected override readonly fieldList = ITEM_TEMPLATE_SEARCH_FIELDS;
      protected override readonly orderFields = ['entry'];
      constructor() {
        super();
        this.init();
      }
    }

    it('should pass them to the query builder', () => {
      const spy = vi.spyOn(TestBed.inject(MysqlQueryService), 'getSearchQuery').mockReturnValue(newQuery);

      const service = TestBed.inject(TestOrderedSearchService);

      expect(spy).toHaveBeenCalledWith(service['entityTable'], service.queryForm.getRawValue(), undefined, undefined, ['entry']);
      expect(service.query).toEqual(newQuery);
    });
  });
});
