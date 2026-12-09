import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { instance, mock } from 'ts-mockito';
import { ToastrService } from 'ngx-toastr';

import { ItemLimitCategorySelectorModalComponent } from './item-limit-category-selector-modal.component';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { ItemLimitCategorySearchService } from '../../search/item-limit-category-search.service';
import { MysqlQueryService, SqliteService } from '@keira/shared/db-layer';

describe('ItemLimitCategorySelectorModalComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ItemLimitCategorySelectorModalComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: ToastrService, useValue: instance(mock(ToastrService)) },
        BsModalRef,
        { provide: SqliteService, useValue: instance(mock(SqliteService)) },
        { provide: MysqlQueryService, useValue: instance(mock(MysqlQueryService)) },
      ],
    }).compileComponents();
  });

  function setup() {
    const searchService = TestBed.inject(ItemLimitCategorySearchService);
    searchService.query = '--mock query';

    const fixture = TestBed.createComponent(ItemLimitCategorySelectorModalComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    return { fixture, component };
  }

  it('should create', () => {
    const { component } = setup();
    expect(component).toBeTruthy();
  });
});
