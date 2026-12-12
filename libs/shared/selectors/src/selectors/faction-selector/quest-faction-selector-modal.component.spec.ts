import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { instance, mock } from 'ts-mockito';

import { TranslateTestingModule } from '@keira/shared/test-utils';
import { FactionSearchService } from '../../search/faction-search.service';
import { QuestFactionSelectorModalComponent } from './quest-faction-selector-modal.component';

import { FactionSelectorModalComponent } from './faction-selector-modal.component';
import { MysqlQueryService, SqliteService } from '@keira/shared/db-layer';

describe('QuestFactionSelectorModalComponent', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [FactionSelectorModalComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        BsModalRef,
        { provide: SqliteService, useValue: instance(mock(SqliteService)) },
        { provide: MysqlQueryService, useValue: instance(mock(MysqlQueryService)) },

        { provide: ToastrService, useValue: instance(mock(ToastrService)) },
      ],
    }).compileComponents();

    const fixture: ComponentFixture<QuestFactionSelectorModalComponent> = TestBed.createComponent(QuestFactionSelectorModalComponent);
    const component: QuestFactionSelectorModalComponent = fixture.componentInstance;
    fixture.detectChanges();

    const searchService: FactionSearchService = TestBed.inject(FactionSearchService);
    searchService.query = '--mock query';

    return { fixture, component, searchService };
  }

  it('should create', () => {
    const { component } = setup();
    expect(component).toBeTruthy();
  });
});
