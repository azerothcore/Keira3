import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  CREATURE_LOOT_TEMPLATE_TABLE,
  ITEM_LOOT_TEMPLATE_TABLE,
  LootTemplate,
  REFERENCE_LOOT_TEMPLATE_TABLE,
} from '@keira/shared/acore-world-model';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { NEVER, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ItemLootLookupResult, ItemLootLookupService } from '../item-loot-lookup.service';
import { ItemLootLookupModalComponent } from './item-loot-lookup-modal.component';

class ItemLootLookupModalPage extends PageObject<ItemLootLookupModalComponent> {}

describe('ItemLootLookupModalComponent', () => {
  function setup(results: ItemLootLookupResult[]) {
    const lookup = vi.fn(() => of(results));
    TestBed.configureTestingModule({
      imports: [ItemLootLookupModalComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BsModalRef,
        { provide: ItemLootLookupService, useValue: { lookup } },
      ],
    });
    const hide = vi.spyOn(TestBed.inject(BsModalRef), 'hide').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ItemLootLookupModalComponent);
    fixture.componentInstance.itemId = 5000;
    fixture.detectChanges();
    return { fixture, page: new ItemLootLookupModalPage(fixture), lookup, hide };
  }

  it('shows the loading message before the lookup resolves', () => {
    const lookup = vi.fn(() => NEVER);
    TestBed.configureTestingModule({
      imports: [ItemLootLookupModalComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BsModalRef,
        { provide: ItemLootLookupService, useValue: { lookup } },
      ],
    });
    const fixture = TestBed.createComponent(ItemLootLookupModalComponent);
    fixture.componentInstance.itemId = 5000;
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('LOADING');
  });

  it('shows an error message and clears the loading state when the lookup fails', () => {
    const lookup = vi.fn(() => throwError(() => new Error('db down')));
    TestBed.configureTestingModule({
      imports: [ItemLootLookupModalComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        BsModalRef,
        { provide: ItemLootLookupService, useValue: { lookup } },
      ],
    });
    const fixture = TestBed.createComponent(ItemLootLookupModalComponent);
    fixture.componentInstance.itemId = 5000;
    fixture.detectChanges();
    const page = new ItemLootLookupModalPage(fixture);

    expect(fixture.nativeElement.textContent).not.toContain('LOADING');
    expect(page.query('#item-loot-lookup-error')).toBeTruthy();
  });

  it('shows the empty message when the item appears in no loot table', () => {
    const { page, lookup } = setup([]);

    expect(lookup).toHaveBeenCalledWith(5000);
    expect(page.query('#item-loot-lookup-empty')).toBeTruthy();
  });

  it('shows only the tables that have matching rows, each with its rows', () => {
    const creatureRow = {
      Entry: 100,
      Item: 5000,
      Chance: 50,
      LootMode: 1,
      GroupId: 0,
      MinCount: 1,
      MaxCount: 1,
      Comment: '',
    } as LootTemplate;
    const { page } = setup([
      { table: CREATURE_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.CREATURE', rows: [creatureRow] },
      { table: ITEM_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.ITEM', rows: [] },
    ]);

    expect(page.query('#item-loot-lookup-empty', false)).toBeNull();
    const tables = page.fixture.nativeElement.querySelectorAll('.loot-lookup-table');
    expect(tables).toHaveLength(1);
    expect(tables[0].textContent).toContain('ITEM.LOOT_LOOKUP.TABLES.CREATURE');
    expect(tables[0].textContent).toContain('100');
  });

  it('highlights the row matching the item among its sibling rows', () => {
    const matchingRow = {
      Entry: 100,
      Item: 5000,
      Chance: 50,
      LootMode: 1,
      GroupId: 0,
      MinCount: 1,
      MaxCount: 1,
      Comment: '',
    } as LootTemplate;
    const siblingRow = { ...matchingRow, Item: 6000 } as LootTemplate;
    const { page } = setup([
      { table: CREATURE_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.CREATURE', rows: [matchingRow, siblingRow] },
    ]);

    const rows = page.fixture.nativeElement.querySelectorAll('.loot-lookup-table tbody tr');
    expect(rows[0].classList).toContain('table-active');
    expect(rows[1].classList).not.toContain('table-active');
  });

  it('colors the group ids like the loot editors do', () => {
    const row = {
      Entry: 100,
      Item: 5000,
      Chance: 50,
      LootMode: 1,
      GroupId: 3,
      MinCount: 1,
      MaxCount: 1,
      Comment: '',
    } as LootTemplate;
    const { page } = setup([{ table: CREATURE_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.CREATURE', rows: [row] }]);

    expect(page.query('keira-loot-group-id .group-3').textContent).toBe('3');
  });

  it('opens a reference loot row through its select page and closes the modal', () => {
    const referenceRow = {
      Entry: 300,
      Item: 5000,
      Chance: 100,
      LootMode: 1,
      GroupId: 0,
      MinCount: 1,
      MaxCount: 1,
      Comment: '',
    } as LootTemplate;
    const { page, hide } = setup([
      { table: REFERENCE_LOOT_TEMPLATE_TABLE, labelKey: 'ITEM.LOOT_LOOKUP.TABLES.REFERENCE', rows: [referenceRow] },
    ]);
    const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    page.clickElement(page.fixture.nativeElement.querySelector('.loot-lookup-table button'));

    expect(navigateSpy).toHaveBeenCalledWith(['other-loots/select-reference'], { queryParams: { id: 300 }, skipLocationChange: true });
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('closes the modal through the close button and the header X', () => {
    const { page, hide } = setup([]);

    page.clickElement(page.query('#item-loot-lookup-close-btn'));
    page.clickElement(page.query('#item-loot-lookup-close-x'));

    expect(hide).toHaveBeenCalledTimes(2);
  });
});
