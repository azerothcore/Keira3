import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { firstValueFrom } from 'rxjs';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';
import { UnsavedWorkService } from '@keira/shared/login-config';
import { DbcCodecService } from './dbc-codec.service';
import { CellEdit, CellPosition, DBC_BUILD, LoadedDbc, LOCALE_COUNT, SEARCH_DELAY } from './dbc-editor.model';
import { allRows, filterRows, gridColumns, parseCell, rowsAfterDelete } from './dbc-editor.utils';
import { DbcFileService } from './dbc-file.service';
import { DbcGridComponent } from './dbc-grid/dbc-grid.component';

@Component({
  selector: 'keira-dbc-editor',
  templateUrl: './dbc-editor.component.html',
  styleUrl: './dbc-editor.component.scss',
  imports: [TranslatePipe, DbcGridComponent],
})
export class DbcEditorComponent implements OnDestroy {
  private readonly codec = inject(DbcCodecService);
  private readonly files = inject(DbcFileService);
  private readonly modalService = inject(BsModalService);
  private readonly toastrService = inject(ToastrService);
  private readonly translateService = inject(TranslateService);
  private readonly unsavedWorkService = inject(UnsavedWorkService);

  protected readonly DBC_BUILD = DBC_BUILD;
  protected readonly isElectron = this.files.isElectron();
  protected readonly locales = this.codec.locales.slice(0, LOCALE_COUNT);

  protected readonly dragOver = signal(false);
  protected readonly error = signal('');
  protected readonly saving = signal(false);
  protected readonly dbc = signal<LoadedDbc | undefined>(undefined);
  /** Bumped on every change to the table, which is mutable and invisible to signals. */
  protected readonly revision = signal(0);
  protected readonly dirty = signal(false);
  protected readonly locale = signal(0);
  protected readonly query = signal('');
  /** Key of the grid column the search is limited to, '' for every column. */
  protected readonly searchColumn = signal('');
  protected readonly rows = signal<readonly number[]>([]);
  protected readonly selected = signal<CellPosition | undefined>(undefined);

  // Read only while a file is open.
  protected readonly columns = computed(() => gridColumns((this.dbc() as LoadedDbc).table.columns));
  protected readonly rowCount = computed(() => {
    this.revision();
    return (this.dbc() as LoadedDbc).table.rowCount;
  });

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingDiscard: Promise<boolean> | undefined;
  /** So that leaving offline mode, logging out or closing the window asks before discarding this table too. */
  private readonly unregister = this.unsavedWorkService.register(() => this.dirty());

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
    this.unregister();
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  protected async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files[0];
    if (file) {
      await this.open(file);
    }
  }

  protected async onFilePicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      await this.open(file);
    }
  }

  private async open(file: File): Promise<void> {
    if (!(await this.confirmDiscard())) {
      return;
    }
    this.error.set('');
    try {
      const opened = this.codec.open(new Uint8Array(await file.arrayBuffer()), file.name);
      this.show({ ...opened, name: file.name, sourcePath: this.files.getPath(file) });
    } catch (error) {
      this.show(undefined);
      this.error.set(this.translateService.instant('DBC_EDITOR.LOAD_ERROR', { name: file.name, error: this.codec.errorMessage(error) }));
    }
  }

  protected async close(): Promise<void> {
    if (await this.confirmDiscard()) {
      this.show(undefined);
    }
  }

  private show(dbc: LoadedDbc | undefined): void {
    clearTimeout(this.searchTimer);
    this.dbc.set(dbc);
    this.dirty.set(false);
    this.query.set('');
    this.searchColumn.set('');
    this.selected.set(undefined);
    this.rows.set(dbc ? allRows(dbc.table) : []);
  }

  /** Route `canDeactivate` hook: the open table lives only in this component, so leaving the page discards it. */
  canDeactivate(): Promise<boolean> {
    return this.confirmDiscard();
  }

  private confirmDiscard(): Promise<boolean> {
    if (!this.dirty()) {
      return Promise.resolve(true);
    }
    // A navigation that supersedes a pending one (e.g. Back pressed twice) asks the open modal again instead of
    // stacking a second one over it.
    if (!this.pendingDiscard) {
      const answer = this.askDiscard();
      this.pendingDiscard = answer;
      void answer.then(() => (this.pendingDiscard = undefined));
    }
    return this.pendingDiscard;
  }

  private askDiscard(): Promise<boolean> {
    const modalRef = this.modalService.show(ModalConfirmComponent, {
      initialState: {
        title: this.translateService.instant('DBC_EDITOR.DISCARD_TITLE'),
        content: this.translateService.instant('DBC_EDITOR.DISCARD_CONTENT', { name: (this.dbc() as LoadedDbc).name }),
      },
      // Only Yes, No and × settle the answer: a backdrop click or Esc would close the modal without one.
      ignoreBackdropClick: true,
      keyboard: false,
    });
    return firstValueFrom((modalRef.content as ModalConfirmComponent).onClose);
  }

  protected onLocaleChange(event: Event): void {
    this.locale.set(Number((event.target as HTMLSelectElement).value));
    if (this.query().trim()) {
      this.applySearch();
    }
  }

  protected onQueryInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.applySearch(), SEARCH_DELAY);
  }

  protected onSearchColumnChange(event: Event): void {
    this.searchColumn.set((event.target as HTMLSelectElement).value);
    this.applySearch();
  }

  private applySearch(): void {
    const { table } = this.dbc() as LoadedDbc;
    const column = this.columns().find((candidate) => candidate.key === this.searchColumn());
    const rows = filterRows(table, this.columns(), this.query(), column, this.locale());
    this.rows.set(rows);
    // Copy row and Delete row act on the selection, which must not be a row the search hides.
    const selected = this.selected();
    if (selected && !rows.includes(selected.row)) {
      this.selected.set(undefined);
    }
  }

  protected onEdited(edit: CellEdit): void {
    const { table } = this.dbc() as LoadedDbc;
    const { name } = edit.column.column;
    try {
      const value = parseCell(edit.text, edit.column, table.getValue(edit.row, name, edit.column.index), this.locale());
      table.setValue(edit.row, name, value, edit.column.index);
      this.changed();
    } catch (error) {
      this.toastrService.error(
        this.translateService.instant('DBC_EDITOR.INVALID_VALUE', {
          value: edit.text,
          column: edit.column.label,
          error: this.codec.errorMessage(error),
        }),
      );
    }
  }

  protected addRow(): void {
    this.appendRow({});
  }

  /** The copy gets a new ID (the highest one + 1), as two rows cannot share one. */
  protected copyRow(): void {
    const { table } = this.dbc() as LoadedDbc;
    const values = table.getRow((this.selected() as CellPosition).row);
    if (table.idColumn) {
      delete values[table.idColumn.name];
    }
    this.appendRow(values);
  }

  /** New rows go at the end of the file; the search is cleared so that they are in view. */
  private appendRow(values: Parameters<LoadedDbc['table']['addRow']>[0]): void {
    const { table } = this.dbc() as LoadedDbc;
    const row = table.addRow(values);
    clearTimeout(this.searchTimer);
    this.query.set('');
    this.rows.set(allRows(table));
    this.selected.set({ row, col: this.selected()?.col ?? 0 });
    this.changed();
  }

  protected deleteRow(): void {
    const { table } = this.dbc() as LoadedDbc;
    const { row, col } = this.selected() as CellPosition;
    const index = this.rows().indexOf(row);
    table.deleteRow(row);
    const rows = rowsAfterDelete(this.rows(), row);
    this.rows.set(rows);
    const next = rows[Math.min(index, rows.length - 1)];
    this.selected.set(next === undefined ? undefined : { row: next, col });
    this.changed();
  }

  private changed(): void {
    this.revision.update((revision) => revision + 1);
    this.dirty.set(true);
  }

  /** Writes over the opened file (desktop app); the web build has no path to write to and downloads it. */
  protected async save(): Promise<void> {
    const dbc = this.dbc() as LoadedDbc;
    if (!dbc.sourcePath) {
      this.saveAs();
      return;
    }
    this.saving.set(true);
    try {
      await this.files.writeFile(dbc.sourcePath, this.codec.toBytes(dbc.table));
      this.dirty.set(false);
      this.toastrService.success(this.translateService.instant('DBC_EDITOR.SAVED', { path: dbc.sourcePath }));
    } catch (error) {
      this.toastrService.error(
        this.translateService.instant('DBC_EDITOR.SAVE_ERROR', { path: dbc.sourcePath, error: this.codec.errorMessage(error) }),
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected saveAs(): void {
    const dbc = this.dbc() as LoadedDbc;
    try {
      this.files.download(dbc.name, this.codec.toBytes(dbc.table));
    } catch (error) {
      this.toastrService.error(
        this.translateService.instant('DBC_EDITOR.SAVE_ERROR', { path: dbc.name, error: this.codec.errorMessage(error) }),
      );
    }
  }
}

export const dbcEditorCanDeactivate: CanDeactivateFn<DbcEditorComponent> = (component) => component.canDeactivate();
