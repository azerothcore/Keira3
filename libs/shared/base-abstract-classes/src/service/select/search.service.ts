import { FormControl, FormGroup } from '@angular/forms';
import { QueryForm, StringKeys, TableRow } from '@keira/shared/constants';
import { ChangeDetectorRef, inject } from '@angular/core';
import { BaseQueryService } from '@keira/shared/db-layer';
import { ModelForm, ModelNestedForm, SubscriptionHandler } from '@keira/shared/utils';
import { ToastrService } from 'ngx-toastr';
import { TranslateService } from '@ngx-translate/core';

export abstract class SearchService<T extends TableRow> extends SubscriptionHandler {
  protected readonly toastrService = inject(ToastrService);
  protected readonly translateService = inject(TranslateService);

  query: string = '';
  rows: T[] | undefined;
  pageOffset = 0; // Initialize to the first page
  fields: FormGroup<ModelForm<T>> = new FormGroup({} as any);
  queryForm = new FormGroup<ModelNestedForm<QueryForm<T>>>({
    limit: new FormControl<number>(50) as any, // TODO: fix typing
    fields: this.fields as any, // TODO: fix typing
  });

  protected abstract readonly queryService: BaseQueryService;
  protected abstract readonly entityTable: string;
  protected abstract readonly fieldList: StringKeys<T>[];
  protected readonly selectFields: string[] | undefined = undefined;
  protected readonly groupFields: string[] | undefined = undefined;
  protected readonly orderFields: string[] | undefined = undefined;

  protected init(): void {
    for (const field of this.fieldList) {
      this.fields.addControl(field, new FormControl());
    }

    this.query = this.buildQuery();
    this.subscriptions.push(this.queryForm.valueChanges.subscribe(() => this.refreshQuery()));
  }

  protected refreshQuery(): void {
    if (this.queryForm.valid) {
      this.query = this.buildQuery();
    }
  }

  protected buildQuery(): string {
    return this.queryService.getSearchQuery(
      this.entityTable,
      this.queryForm.getRawValue(),
      this.selectFields,
      this.groupFields,
      this.orderFields,
    );
  }

  onSearch(changeDetectorRef: ChangeDetectorRef): void {
    // Reset to the first page
    this.pageOffset = 0;

    this.subscriptions.push(
      this.queryService.query<T>(this.query).subscribe({
        next: (data) => {
          this.rows = data as T[];
          changeDetectorRef.markForCheck();
        },
        error: () => {
          this.toastrService.error(
            this.translateService.instant('QUERY_ERROR_MESSAGE'),
            this.translateService.instant('QUERY_ERROR_TITLE'),
          );
          changeDetectorRef.markForCheck();
        },
      }),
    );
  }
}
