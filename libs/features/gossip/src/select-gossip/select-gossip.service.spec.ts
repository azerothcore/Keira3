import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { MysqlQueryService } from '@keira/shared/db-layer';

import { instance, mock } from 'ts-mockito';
import { TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { GossipHandlerService } from '../gossip-handler.service';
import { SelectGossipService } from './select-gossip.service';

describe('SelectGossipService', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: ToastrService, useValue: instance(mock(ToastrService)) },
        { provide: TranslateService, useValue: instance(mock(TranslateService)) },
        { provide: MysqlQueryService, useValue: instance(mock(MysqlQueryService)) },
        GossipHandlerService,
        SelectGossipService,
      ],
    }),
  );

  function setup() {
    const service = TestBed.inject(SelectGossipService);
    const searchQuerySpy = vi.spyOn(TestBed.inject(MysqlQueryService), 'getGossipMenuSearchQuery').mockReturnValue('-- new query');
    return { service, searchQuerySpy };
  }

  it('should be created', () => {
    const service: SelectGossipService = TestBed.inject(SelectGossipService);
    expect(service).toBeTruthy();
  });

  it('should rebuild the query from the id filters and the texts when a text changes', () => {
    const { service, searchQuerySpy } = setup();

    service.textFields.controls.text0_0.setValue('Greetings');

    expect(searchQuerySpy).toHaveBeenCalledExactlyOnceWith(service.queryForm.getRawValue(), { text0_0: 'Greetings', text0_1: '' });
    expect(service.query).toBe('-- new query');
  });

  it('should rebuild the query through the texts too when an id filter changes', () => {
    const { service, searchQuerySpy } = setup();
    service.textFields.controls.text0_1.setValue('traveler');
    searchQuerySpy.mockClear();

    service.queryForm.controls.limit?.setValue(10);

    expect(searchQuerySpy).toHaveBeenCalledExactlyOnceWith(service.queryForm.getRawValue(), { text0_0: '', text0_1: 'traveler' });
  });

  it('should keep the previous query when a text changes while the search form is invalid', () => {
    const { service, searchQuerySpy } = setup();
    const previousQuery = service.query;
    service.queryForm.controls.fields?.setErrors({ error: 'some error' });

    service.textFields.controls.text0_0.setValue('Greetings');

    expect(searchQuerySpy).toHaveBeenCalledTimes(0);
    expect(service.query).toBe(previousQuery);
  });
});
