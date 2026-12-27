/* v8 ignore file -- TODO: fix coverage */
import { ChangeDetectorRef, Component, inject, Input, OnInit } from '@angular/core';
import { debounceTime, distinctUntilChanged } from 'rxjs';

import { AsyncPipe } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { LOOT_MODE, LootTemplate } from '@keira/shared/acore-world-model';
import { MultiRowEditorService } from '@keira/shared/base-abstract-classes';
import { EditorButtonsComponent, IconComponent, QueryOutputComponent } from '@keira/shared/base-editor-components';
import { DTCFG } from '@keira/shared/config';
import { WIKI_BASE_URL } from '@keira/shared/constants';
import { FlagsSelectorBtnComponent, ItemSelectorBtnComponent } from '@keira/shared/selectors';
import { compareObjFn, SubscriptionHandler } from '@keira/shared/utils';
import { TranslatePipe } from '@ngx-translate/core';
import { NgxDatatableModule } from '@siemens/ngx-datatable';
import { TooltipDirective } from 'ngx-bootstrap/tooltip';
import { LootGroupIdComponent } from './loot-group-id.component';
import { ReferenceViewerComponent } from './reference-viewer.component';

@Component({
  selector: 'keira-loot-editor',
  templateUrl: './loot-editor.component.html',
  styleUrls: ['./loot-editor.component.scss'],
  imports: [
    QueryOutputComponent,
    FormsModule,
    ReactiveFormsModule,
    IconComponent,
    ItemSelectorBtnComponent,
    TooltipDirective,
    FlagsSelectorBtnComponent,
    EditorButtonsComponent,
    NgxDatatableModule,
    LootGroupIdComponent,
    ReferenceViewerComponent,
    AsyncPipe,
    TranslatePipe,
  ],
})
export class LootEditorComponent<T extends LootTemplate> extends SubscriptionHandler implements OnInit {
  @Input() editorService!: MultiRowEditorService<T>;

  private readonly changeDetectorRef = inject(ChangeDetectorRef);

  readonly LOOT_MODE = LOOT_MODE;
  readonly DTCFG = DTCFG;

  get docUrl(): string {
    // all loot tables have the same documentation page
    return WIKI_BASE_URL + 'loot_template';
  }

  get referenceIds(): number[] {
    // The same reference can sit in several groups, but its content only needs to be shown once
    return [...new Set(this.editorService.newRows.filter((row) => row.Reference > 0).map((row) => row.Reference))];
  }

  protected get isSelectedRowReference(): boolean {
    return this.editorService.form.controls.Reference.value !== 0;
  }

  // TODO: this component was originally meant to avoid duplicating code
  //  but because of it now we need this duplication. Consider refactoring the architecture.
  /* v8 ignore next */
  ngOnInit(): void {
    this.subscriptions.push(
      this.editorService.form.valueChanges.pipe(debounceTime(200), distinctUntilChanged(compareObjFn)).subscribe(() => {
        setTimeout(() => {
          this.changeDetectorRef.markForCheck();
        });
      }),
      this.editorService.form.valueChanges.subscribe(() => this.syncReferenceMinCount()),
    );
  }

  // The core ignores MinCount on reference rows and its startup check expects it to equal MaxCount
  private syncReferenceMinCount(): void {
    const { Reference, MinCount, MaxCount } = this.editorService.form.controls;
    if (!this.editorService.loading && Reference.value !== 0 && MinCount.value !== MaxCount.value) {
      MinCount.setValue(MaxCount.value);
    }
  }

  isReference(row: LootTemplate): boolean {
    return row.Reference !== 0;
  }

  save(query: string): void {
    this.editorService.save(this.changeDetectorRef, query);
  }
}
