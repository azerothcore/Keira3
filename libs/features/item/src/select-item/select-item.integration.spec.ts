import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { MysqlQueryService, SqliteService } from '@keira/shared/db-layer';
import { SelectPageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { ItemTemplate } from '@keira/shared/acore-world-model';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { ToastrModule } from 'ngx-toastr';
import { of } from 'rxjs';
import { ItemHandlerService } from '../item-handler.service';
import { SelectItemComponent } from './select-item.component';
import { instance, mock } from 'ts-mockito';

class SelectItemComponentPage extends SelectPageObject<SelectItemComponent> {
  override ID_FIELD = 'entry';
}

describe('SelectItem integration tests', () => {
  const value = 1200;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastrModule.forRoot(), ModalDirective, SelectItemComponent, TranslateTestingModule],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        ItemHandlerService,
        { provide: SqliteService, useValue: instance(mock(SqliteService)) },
      ],
    }).compileComponents();
  });

  function setup() {
    const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(() => undefined);
    const queryService = TestBed.inject(MysqlQueryService);
    const querySpy = vi.spyOn(queryService, 'query').mockReturnValue(of([{ max: 1 }]));

    const fixture = TestBed.createComponent(SelectItemComponent);
    const page = new SelectItemComponentPage(fixture);
    const component = fixture.componentInstance;
    fixture.autoDetectChanges(true);
    fixture.detectChanges();

    return { fixture, page, component, querySpy, navigateSpy };
  }

  it('should correctly initialise', async () => {
    const { fixture, page, component, querySpy } = setup();
    await fixture.whenStable();
    expect(page.createInput.value).toEqual(`${component.customStartingId}`);
    page.expectNewEntityFree();
    expect(querySpy).toHaveBeenCalledWith('SELECT MAX(entry) AS max FROM item_template;');
    expect(page.queryWrapper.innerText).toContain('SELECT * FROM `item_template` LIMIT 50');
  });

  it('should correctly behave when inserting and selecting free id', async () => {
    const { fixture, page, querySpy, navigateSpy } = setup();
    await fixture.whenStable();
    querySpy.mockClear();
    querySpy.mockReturnValue(of([]));

    page.setInputValue(page.createInput, value);

    expect(querySpy).toHaveBeenCalledExactlyOnceWith(`SELECT * FROM \`item_template\` WHERE (entry = ${value})`);
    page.expectNewEntityFree();

    page.clickElement(page.selectNewBtn);

    expect(navigateSpy).toHaveBeenCalledExactlyOnceWith(['item/item-template']);
    page.expectTopBarCreatingNew(value);
  });

  it('should correctly behave when inserting an existing entity', async () => {
    const { fixture, page, querySpy } = setup();
    await fixture.whenStable();
    querySpy.mockClear();
    querySpy.mockReturnValue(of(['mock value'] as any));

    page.setInputValue(page.createInput, value);

    expect(querySpy).toHaveBeenCalledExactlyOnceWith(`SELECT * FROM \`item_template\` WHERE (entry = ${value})`);
    page.expectEntityAlreadyInUse();
  });

  for (const { testId, id, name, limit, expectedQuery } of [
    {
      testId: 1,
      id: 1200,
      name: `The People's Militia`,
      limit: '100',
      expectedQuery: "SELECT * FROM `item_template` WHERE (`entry` LIKE '%1200%') AND (`name` LIKE '%The People\\'s Militia%') LIMIT 100",
    },
    {
      testId: 2,
      id: '',
      name: `The People's Militia`,
      limit: '100',
      expectedQuery: "SELECT * FROM `item_template` WHERE (`name` LIKE '%The People\\'s Militia%') LIMIT 100",
    },
    {
      testId: 3,
      id: '',
      name: `The People's Militia`,
      limit: '100',
      expectedQuery: "SELECT * FROM `item_template` WHERE (`name` LIKE '%The People\\'s Militia%') LIMIT 100",
    },
    {
      testId: 4,
      id: 1200,
      name: '',
      limit: '',
      expectedQuery: "SELECT * FROM `item_template` WHERE (`entry` LIKE '%1200%')",
    },
  ]) {
    it(`searching an existing entity should correctly work [${testId}]`, () => {
      const { page, querySpy } = setup();
      querySpy.mockClear();
      if (id) {
        page.setInputValue(page.searchIdInput, id);
      }
      if (name) {
        page.setInputValue(page.searchNameInput, name);
      }
      page.setInputValue(page.searchLimitInput, limit);

      expect(page.queryWrapper.innerText).toContain(expectedQuery);

      page.clickElement(page.searchBtn);

      expect(querySpy).toHaveBeenCalledExactlyOnceWith(expectedQuery);
    });
  }

  it('searching and selecting an existing entity from the datatable should correctly work', () => {
    const { page, querySpy, navigateSpy } = setup();
    const results: Partial<ItemTemplate>[] = [
      { id: 1, name: 'An awesome Item 1', ItemType: 0, ItemLevel: 1, MinLevel: 10, ItemDescription: '' },
      { id: 2, name: 'An awesome Item 2', ItemType: 0, ItemLevel: 2, MinLevel: 20, ItemDescription: '' },
      { id: 3, name: 'An awesome Item 3', ItemType: 0, ItemLevel: 3, MinLevel: 30, ItemDescription: '' },
    ];
    querySpy.mockClear();
    querySpy.mockReturnValue(of(results as any));

    page.clickElement(page.searchBtn);

    const row0 = page.getDatatableRowExternal(0);
    const row1 = page.getDatatableRowExternal(1);
    const row2 = page.getDatatableRowExternal(2);

    expect(row0.innerText).toContain(results[0].name as string);
    expect(row1.innerText).toContain(results[1].name as string);
    expect(row2.innerText).toContain(results[2].name as string);

    page.clickElement(page.getDatatableCellExternal(1, 1));

    expect(navigateSpy).toHaveBeenCalledExactlyOnceWith(['item/item-template']);
    page.expectTopBarEditing(results[1].entry as number, results[1].name as string);
  });

  it('searching by id should issue a WHERE clause on the entry column', () => {
    const { page, querySpy } = setup();
    querySpy.mockClear();

    page.setInputValue(page.searchIdInput, 1200);
    page.clickElement(page.searchBtn);

    expect(querySpy).toHaveBeenCalledExactlyOnceWith("SELECT * FROM `item_template` WHERE (`entry` LIKE '%1200%') LIMIT 50");
  });

  it('searching by name should issue a LIKE clause on the name field', () => {
    const { page, querySpy } = setup();
    querySpy.mockClear();

    page.setInputValue(page.searchNameInput, 'Some Item');
    page.clickElement(page.searchBtn);

    expect(querySpy).toHaveBeenCalledExactlyOnceWith("SELECT * FROM `item_template` WHERE (`name` LIKE '%Some Item%') LIMIT 50");
  });

  // NOTE: a "search by ScriptName" test is intentionally omitted: ITEM_TEMPLATE_SEARCH_FIELDS
  // is [entry, name] only, so select-item renders no ScriptName search input.

  it('the custom starting id filter is reflected in the free-id lookup query', async () => {
    const { fixture, page, component, querySpy } = setup();
    await fixture.whenStable();
    querySpy.mockClear();
    querySpy.mockReturnValue(of([]));

    // the create component checks the configured customStartingId against the entry column
    page.setInputValue(page.createInput, component.customStartingId);

    expect(querySpy).toHaveBeenCalledExactlyOnceWith(`SELECT * FROM \`item_template\` WHERE (entry = ${component.customStartingId})`);
  });

  it('clicking a result row should select the item with its name and open the editor', () => {
    const { page, querySpy, navigateSpy } = setup();
    const handlerService = TestBed.inject(ItemHandlerService);
    const selectSpy = vi.spyOn(handlerService, 'select');
    const results: Partial<ItemTemplate>[] = [{ entry: 7, name: 'Picked Item', Quality: 3 } as Partial<ItemTemplate>];
    querySpy.mockClear();
    querySpy.mockReturnValue(of(results as any));

    page.clickElement(page.searchBtn);
    page.clickElement(page.getDatatableCellExternal(0, 1));

    expect(selectSpy).toHaveBeenCalledExactlyOnceWith(false, '7', 'Picked Item');
    expect(handlerService.selected).toBe('7');
    expect(handlerService.selectedName).toBe('Picked Item');
    expect(navigateSpy).toHaveBeenCalledExactlyOnceWith(['item/item-template']);
    page.expectTopBarEditing(7, 'Picked Item');
  });
});
