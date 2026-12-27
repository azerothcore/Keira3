import { AsyncPipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LootTemplate, REFERENCE_LOOT_TEMPLATE_TABLE } from '@keira/shared/acore-world-model';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { LootGroupIdComponent } from '@keira/shared/loot-editor';
import { TranslateDirective, TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { ItemLootLookupResult, ItemLootLookupService } from '../item-loot-lookup.service';

@Component({
  selector: 'keira-item-loot-lookup-modal',
  templateUrl: './item-loot-lookup-modal.component.html',
  styleUrl: './item-loot-lookup-modal.component.scss',
  imports: [AsyncPipe, LootGroupIdComponent, TranslateDirective, TranslatePipe],
})
export class ItemLootLookupModalComponent implements OnInit {
  private readonly bsModalRef = inject(BsModalRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lookupService = inject(ItemLootLookupService);
  private readonly router = inject(Router);
  private readonly toastrService = inject(ToastrService);
  private readonly translateService = inject(TranslateService);
  protected readonly queryService = inject(MysqlQueryService);

  /** Set through the modal's `initialState`. */
  itemId!: number;

  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly results = signal<ItemLootLookupResult[]>([]);
  /** The entries showing also the rows of other items, by `getEntryKey()`. */
  private readonly expandedEntries = signal<ReadonlyMap<string, LootTemplate[]>>(new Map());
  private readonly loadingEntries = new Set<string>();

  ngOnInit(): void {
    this.lookupService.lookup(this.itemId).subscribe({
      next: (results) => {
        this.results.set(results.filter((result) => result.entries.length > 0));
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
      complete: () => {
        this.loading.set(false);
      },
    });
  }

  protected isReferenceTable(result: ItemLootLookupResult): boolean {
    return result.table === REFERENCE_LOOT_TEMPLATE_TABLE;
  }

  protected isMatchingRow(row: LootTemplate): boolean {
    return row.Reference === 0 && row.Item === this.itemId;
  }

  protected getAllRows(table: string, entry: number): LootTemplate[] | undefined {
    return this.expandedEntries().get(this.getEntryKey(table, entry));
  }

  protected toggleEntry(table: string, entry: number): void {
    if (this.getAllRows(table, entry)) {
      this.setAllRows(table, entry, undefined);
      return;
    }

    const key = this.getEntryKey(table, entry);
    if (this.loadingEntries.has(key)) {
      return;
    }

    this.loadingEntries.add(key);
    this.lookupService
      .getEntryRows(table, entry)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loadingEntries.delete(key)),
      )
      .subscribe({
        next: (rows) => this.setAllRows(table, entry, rows),
        error: () => this.toastrService.error(this.translateService.instant('ITEM.LOOT_LOOKUP.ENTRY_ERROR')),
      });
  }

  private setAllRows(table: string, entry: number, rows: LootTemplate[] | undefined): void {
    this.expandedEntries.update((current) => {
      const updated = new Map(current);
      if (rows) {
        updated.set(this.getEntryKey(table, entry), rows);
      } else {
        updated.delete(this.getEntryKey(table, entry));
      }
      return updated;
    });
  }

  private getEntryKey(table: string, entry: number): string {
    return `${table}-${entry}`;
  }

  /** Reference loot groups are shared across many loot tables, so only this one can be opened directly, through its select page. */
  protected openReference(entry: number): void {
    this.bsModalRef.hide();
    void this.router.navigate(['other-loots/select-reference'], { queryParams: { id: entry }, skipLocationChange: true });
  }

  protected close(): void {
    this.bsModalRef.hide();
  }
}
