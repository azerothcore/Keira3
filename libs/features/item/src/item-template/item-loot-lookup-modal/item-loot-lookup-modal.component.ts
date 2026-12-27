import { Component, inject, OnInit, signal } from '@angular/core';
import { LootTemplate, REFERENCE_LOOT_TEMPLATE_TABLE } from '@keira/shared/acore-world-model';
import { LootGroupIdComponent } from '@keira/shared/loot-editor';
import { TranslateDirective, TranslatePipe } from '@ngx-translate/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { Router } from '@angular/router';
import { ItemLootLookupResult, ItemLootLookupService } from '../item-loot-lookup.service';

@Component({
  selector: 'keira-item-loot-lookup-modal',
  templateUrl: './item-loot-lookup-modal.component.html',
  styleUrl: './item-loot-lookup-modal.component.scss',
  imports: [LootGroupIdComponent, TranslateDirective, TranslatePipe],
})
export class ItemLootLookupModalComponent implements OnInit {
  private readonly bsModalRef = inject(BsModalRef);
  private readonly lookupService = inject(ItemLootLookupService);
  private readonly router = inject(Router);

  /** Set through the modal's `initialState`. */
  itemId!: number;

  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly results = signal<ItemLootLookupResult[]>([]);

  ngOnInit(): void {
    this.lookupService.lookup(this.itemId).subscribe({
      next: (results) => {
        this.results.set(results.filter((result) => result.rows.length > 0));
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
    return row.Item === this.itemId;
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
