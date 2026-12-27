import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CREATURE_LOOT_TEMPLATE_TABLE, LootTemplate, REFERENCE_LOOT_TEMPLATE_TABLE } from '@keira/shared/acore-world-model';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ItemLootLookupResult, ItemLootLookupService } from '../item-loot-lookup.service';
import { ItemLootLookupModalComponent } from './item-loot-lookup-modal.component';

class ItemLootLookupModalPage extends PageObject<ItemLootLookupModalComponent> {
  get rows(): HTMLTableRowElement[] {
    return Array.from(this.fixture.nativeElement.querySelectorAll('.loot-lookup-table tbody tr'));
  }

  get toggles(): HTMLButtonElement[] {
    return Array.from(this.fixture.nativeElement.querySelectorAll('.toggle-entry'));
  }

  cells(row: number): (string | undefined)[] {
    return Array.from(this.rows[row].cells).map((cell) => cell.textContent?.trim());
  }
}

describe('ItemLootLookupModalComponent', () => {
  const itemId = 5000;

  // The real service caches the promises too: a new one per call would restart the async pipe at every change detection
  const itemNames: Record<number, Promise<string>> = { 5000: Promise.resolve('Item 5000'), 6000: Promise.resolve('Item 6000') };

  const lootRow = (values: Partial<LootTemplate>): LootTemplate => Object.assign(new LootTemplate(), { Entry: 100, Item: itemId }, values);

  const creatureLoot = (...rows: LootTemplate[]): ItemLootLookupResult => ({
    table: CREATURE_LOOT_TEMPLATE_TABLE,
    labelKey: 'ITEM.LOOT_LOOKUP.TABLES.CREATURE',
    entries: [{ entry: 100, rows }],
  });

  function setup(results: Observable<ItemLootLookupResult[]>, entryRows: Observable<LootTemplate[]> = NEVER) {
    const lookup = vi.fn(() => results);
    const getEntryRows = vi.fn(() => entryRows);
    const toastError = vi.fn();
    TestBed.configureTestingModule({
      imports: [ItemLootLookupModalComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BsModalRef,
        { provide: ItemLootLookupService, useValue: { lookup, getEntryRows } },
        { provide: ToastrService, useValue: { error: toastError } },
        { provide: MysqlQueryService, useValue: { getItemNameById: (id: number) => itemNames[id] } },
      ],
    });
    const hide = vi.spyOn(TestBed.inject(BsModalRef), 'hide').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ItemLootLookupModalComponent);
    fixture.componentInstance.itemId = itemId;
    fixture.detectChanges();
    return { fixture, page: new ItemLootLookupModalPage(fixture), lookup, getEntryRows, toastError, hide };
  }

  it('shows the loading message before the lookup resolves', () => {
    const { fixture } = setup(NEVER);

    expect(fixture.nativeElement.textContent).toContain('LOADING');
  });

  it('shows an error message and clears the loading state when the lookup fails', () => {
    const { fixture, page } = setup(throwError(() => new Error('db down')));

    expect(fixture.nativeElement.textContent).not.toContain('LOADING');
    expect(page.query('#item-loot-lookup-error')).toBeTruthy();
    expect(page.query('#item-loot-lookup-empty', false)).toBeNull();
  });

  it('shows the empty message when the item appears in no loot table', () => {
    const { page, lookup } = setup(of([]));

    expect(lookup).toHaveBeenCalledWith(itemId);
    expect(page.query('#item-loot-lookup-empty')).toBeTruthy();
  });

  it('shows only the tables with matching entries, and only the rows of the item', async () => {
    const { fixture, page } = setup(
      of([
        creatureLoot(lootRow({ Chance: 50, QuestRequired: 1, LootMode: 2, GroupId: 3, Comment: 'Boss - Sword' })),
        { table: REFERENCE_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.REFERENCE', entries: [] },
      ]),
    );
    await fixture.whenStable();
    fixture.detectChanges();

    const tables = fixture.nativeElement.querySelectorAll('.loot-lookup-table');
    expect(tables).toHaveLength(1);
    expect(tables[0].textContent).toContain('ITEM.LOOT_LOOKUP.TABLES.CREATURE');
    expect(page.rows).toHaveLength(1);
    expect(page.cells(0)).toEqual(['', '100', '5000', 'Item 5000', '0', '50', '1', '2', '3', '1', '1', 'Boss - Sword']);
    expect(page.rows[0].classList).not.toContain('table-active');
  });

  it('colors the group ids like the loot editors do', () => {
    const { page } = setup(of([creatureLoot(lootRow({ GroupId: 3 }))]));

    expect(page.query('keira-loot-group-id .group-3').textContent).toBe('3');
  });

  it('shows all the rows of an entry on request, highlighting the item, and hides them again', async () => {
    const itemRow = lootRow({ GroupId: 1 });
    const { fixture, page, getEntryRows } = setup(
      of([creatureLoot(itemRow)]),
      // same Item and GroupId in both reference rows, the second one with the id of the looked up item
      of([itemRow, lootRow({ Item: 6000 }), lootRow({ Item: itemId, Reference: 34171 }), lootRow({ Item: itemId, Reference: 34172 })]),
    );
    expect(getEntryRows).not.toHaveBeenCalled();

    page.clickElement(page.toggles[0]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getEntryRows).toHaveBeenCalledExactlyOnceWith(CREATURE_LOOT_TEMPLATE_TABLE, 100);
    expect(page.rows.map((row) => row.classList.contains('table-active'))).toEqual([true, false, false, false]);
    expect(page.rows.map((_, index) => page.cells(index).slice(2, 5))).toEqual([
      ['5000', 'Item 5000', '0'],
      ['6000', 'Item 6000', '0'],
      ['5000', 'REFERENCE', '34171'],
      ['5000', 'REFERENCE', '34172'],
    ]);
    expect(page.toggles).toHaveLength(1);
    expect(page.toggles[0].getAttribute('aria-expanded')).toBe('true');

    page.clickElement(page.toggles[0]);

    expect(page.rows).toHaveLength(1);
    expect(getEntryRows).toHaveBeenCalledTimes(1);
  });

  it('keeps the row of the item and its toggle when the entry has no rows anymore', () => {
    const { page } = setup(of([creatureLoot(lootRow({}))]), of([]));

    page.clickElement(page.toggles[0]);

    expect(page.rows).toHaveLength(1);
    expect(page.toggles[0].getAttribute('aria-expanded')).toBe('true');

    page.clickElement(page.toggles[0]);

    expect(page.toggles[0].getAttribute('aria-expanded')).toBe('false');
  });

  it('does not load an entry twice while its rows are still loading', () => {
    const entryRows = new Subject<LootTemplate[]>();
    const { fixture, page, getEntryRows } = setup(of([creatureLoot(lootRow({}))]), entryRows);

    page.clickElement(page.toggles[0]);
    page.clickElement(page.toggles[0]);

    expect(getEntryRows).toHaveBeenCalledTimes(1);

    entryRows.next([lootRow({}), lootRow({ Item: 6000 })]);
    entryRows.complete();
    fixture.detectChanges();
    expect(page.rows).toHaveLength(2);

    page.clickElement(page.toggles[0]);
    page.clickElement(page.toggles[0]);

    expect(getEntryRows).toHaveBeenCalledTimes(2);
  });

  it('shows no error when the rows of an entry fail to load after the modal is closed', () => {
    const entryRows = new Subject<LootTemplate[]>();
    const { fixture, page, toastError } = setup(of([creatureLoot(lootRow({}))]), entryRows);
    page.clickElement(page.toggles[0]);

    fixture.destroy();
    entryRows.error(new Error('db down'));

    expect(toastError).not.toHaveBeenCalled();
  });

  it('shows an error and keeps the results when the rows of an entry cannot be loaded', () => {
    const { page, getEntryRows, toastError } = setup(
      of([creatureLoot(lootRow({}))]),
      throwError(() => new Error('db down')),
    );

    page.clickElement(page.toggles[0]);

    expect(toastError).toHaveBeenCalledExactlyOnceWith('ITEM.LOOT_LOOKUP.ENTRY_ERROR');
    expect(page.rows).toHaveLength(1);

    page.clickElement(page.toggles[0]);

    expect(getEntryRows).toHaveBeenCalledTimes(2);
  });

  it('opens a reference loot row through its select page and closes the modal', () => {
    const { page, hide } = setup(
      of([
        {
          table: REFERENCE_LOOT_TEMPLATE_TABLE,
          labelKey: 'ITEM.LOOT_LOOKUP.TABLES.REFERENCE',
          entries: [{ entry: 300, rows: [lootRow({ Entry: 300 })] }],
        },
      ]),
    );
    const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    page.clickElement(page.query('.open-reference'));

    expect(navigateSpy).toHaveBeenCalledWith(['other-loots/select-reference'], { queryParams: { id: 300 }, skipLocationChange: true });
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('closes the modal through the close button and the header X', () => {
    const { page, hide } = setup(of([]));

    page.clickElement(page.query('#item-loot-lookup-close-btn'));
    page.clickElement(page.query('#item-loot-lookup-close-x'));

    expect(hide).toHaveBeenCalledTimes(2);
  });
});
