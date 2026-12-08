import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { instance, mock } from 'ts-mockito';

import { AreaSelectorModalComponent } from './area-selector-modal.component';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { AreaSearchService } from '../../search/area-search.service';
import { MysqlQueryService, SqliteService } from '@keira/shared/db-layer';

describe('AreaSelectorModalComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AreaSelectorModalComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        BsModalRef,
        { provide: SqliteService, useValue: instance(mock(SqliteService)) },
        { provide: MysqlQueryService, useValue: instance(mock(MysqlQueryService)) },

        { provide: ToastrService, useValue: instance(mock(ToastrService)) },
      ],
    }).compileComponents();
  });

  function setup() {
    const searchService = TestBed.inject(AreaSearchService);
    searchService.query = '--mock query';

    const fixture = TestBed.createComponent(AreaSelectorModalComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    return { fixture, component };
  }

  it('should create', () => {
    const { component } = setup();
    expect(component).toBeTruthy();
  });
});
