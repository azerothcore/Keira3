import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { TranslateTestingModule } from '@keira/shared/test-utils';

import { ToastrService } from 'ngx-toastr';
import { instance, mock } from 'ts-mockito';
import { GossipHandlerService } from '../gossip-handler.service';
import { SelectGossipService } from './select-gossip.service';

describe('SelectGossipService', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [TranslateTestingModule],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: MysqlQueryService, useValue: instance(mock(MysqlQueryService)) },

        { provide: ToastrService, useValue: instance(mock(ToastrService)) },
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
