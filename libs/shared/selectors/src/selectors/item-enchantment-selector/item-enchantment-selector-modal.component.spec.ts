import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { instance, mock } from 'ts-mockito';
import { ToastrService } from 'ngx-toastr';

import { ItemEnchantmentSelectorModalComponent } from './item-enchantment-selector-modal.component';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { ItemEnchantmentSearchService } from '../../search/item-enchantment-search.service';
import { MysqlQueryService, SqliteService } from '@keira/shared/db-layer';

describe('ItemEnchantmentSelectorModalComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ItemEnchantmentSelectorModalComponent, TranslateTestingModule],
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
    const searchService = TestBed.inject(ItemEnchantmentSearchService);
    searchService.query = '--mock query';

    const fixture = TestBed.createComponent(ItemEnchantmentSelectorModalComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    return { fixture, component };
  }

  it('should create', () => {
    const { component } = setup();
    expect(component).toBeTruthy();
  });
});
