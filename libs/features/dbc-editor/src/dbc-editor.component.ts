import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { askConfirm } from '@keira/shared/base-editor-components';
import { LocalStorageService, UnsavedWorkService } from '@keira/shared/login-config';
import { DbcCodecService } from './dbc-codec.service';
import {
  CellEdit,
  CellPosition,
  DBC_BUILD_STORAGE_KEY,
  DBC_BUILDS,
  DbcSource,
  DEFAULT_DBC_BUILD,
  LoadedDbc,
  MAX_LOCALE_COUNT,
  OpenedDbc,
  SEARCH_DELAY,
} from './dbc-editor.model';
import { allRows, filterRows, gridColumns, idAfterEncryptedRows, parseCell, rowsAfterDelete } from './dbc-editor.utils';
import { DbcFileService } from './dbc-file.service';
import { DbcGridComponent } from './dbc-grid/dbc-grid.component';
import { DbdLoaderComponent } from './dbd-loader/dbd-loader.component';
import { DefinitionLoaded } from './dbd-loader/dbd-loader.model';

@Component({
  selector: 'keira-dbc-editor',
  templateUrl: './dbc-editor.component.html',
  styleUrl: './dbc-editor.component.scss',
  imports: [NgTemplateOutlet, TranslatePipe, DbcGridComponent, DbdLoaderComponent],
})
export class DbcEditorComponent implements OnDestroy {
  private readonly codec = inject(DbcCodecService);
  private readonly files = inject(DbcFileService);
  private readonly modalService = inject(BsModalService);
  private readonly toastrService = inject(ToastrService);
  private readonly translateService = inject(TranslateService);
  private readonly storage = inject(LocalStorageService);
  private readonly unsavedWorkService = inject(UnsavedWorkService);

  protected readonly DBC_BUILDS = DBC_BUILDS;
  protected readonly isElectron = this.files.isElectron();

  protected readonly dragOver = signal(false);
  protected readonly error = signal('');
  protected readonly saving = signal(false);
  /** What is being read, until it takes the place of the open table: edits and saves made meanwhile would be lost. */
  protected readonly loading = signal<'file' | 'reopen' | undefined>(undefined);
  /** The version the user chose, for the files that do not tell theirs. */
  protected readonly build = signal(this.savedBuild());
  /** The last file read, also when it could not be opened: another version may open it. */
  protected readonly source = signal<DbcSource | undefined>(undefined);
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

  /** Locales of the localized strings, empty when the table has none. */
  protected readonly locales = computed(() => {
    const { table } = this.dbc() as LoadedDbc;
    const localized = table.columns.some((column) => column.localized);
    return localized ? this.codec.locales.slice(0, Math.min(table.schema.locales, MAX_LOCALE_COUNT)) : [];
  });
  /** `dbc-ts` re-encodes WDB3 and later files, which was not checked on real files: the opened one is never overwritten. */
  protected readonly saveAsOnly = computed(() => !!(this.dbc() as LoadedDbc).table.db2);

  /** Tells apart the last read asked for from older ones that finish after it. */
  private lastRead = 0;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingDiscard: Promise<boolean> | undefined;
  private readonly unregister = this.unsavedWorkService.register(() => this.dirty());

  private savedBuild(): string {
    const saved = this.storage.getItem(DBC_BUILD_STORAGE_KEY);
    return this.codec.isKnownBuild(saved) ? saved : DEFAULT_DBC_BUILD;
  }

  ngOnDestroy(): void {
    this.lastRead++;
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
    await this.read(
      'file',
      file.name,
      async () => ({ name: file.name, sourcePath: this.files.getPath(file), bytes: new Uint8Array(await file.arrayBuffer()) }),
      ({ bytes }) => this.codec.open(bytes, file.name, this.build()),
    );
  }

  /** Reads the file again, also one that failed to open, with the version just chosen. */
  protected async onBuildChange(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const build = select.value;
    const source = this.source();
    const reopen = ({ bytes, name }: DbcSource) => this.codec.open(bytes, name, build, true);
    if (!source || (await this.read('reopen', source.name, () => source, reopen))) {
      if (source) {
        this.codec.forgetDefinition(source.name);
      }
      this.build.set(build);
      this.storage.setItem(DBC_BUILD_STORAGE_KEY, build);
    } else {
      select.value = this.build();
    }
  }

  protected async onDefinitionLoaded(source: DbcSource, { definition, opened }: DefinitionLoaded): Promise<void> {
    if (
      await this.read(
        'reopen',
        source.name,
        () => source,
        () => opened,
      )
    ) {
      this.codec.rememberDefinition(source.name, source.bytes, this.build(), definition);
    }
  }

  /**
   * Opens a file in place of the current one. False when it did not take its place: the user kept the unsaved changes, or
   * a newer read started meanwhile.
   */
  private async read(
    loading: 'file' | 'reopen',
    name: string,
    getSource: () => DbcSource | Promise<DbcSource>,
    open: (source: DbcSource) => OpenedDbc | Promise<OpenedDbc>,
  ): Promise<boolean> {
    const read = ++this.lastRead;
    this.loading.set(loading);
    this.error.set('');
    let source: DbcSource | undefined;
    let opened: OpenedDbc | undefined;
    let error = '';
    try {
      source = await getSource();
      opened = await open(source);
    } catch (cause) {
      error = this.loadError(name, cause, source);
    }
    if (read !== this.lastRead) {
      return false;
    }
    const discard = await this.confirmDiscard();
    // The same answer may have closed the table or left the page.
    if (read !== this.lastRead) {
      return false;
    }
    if (!discard) {
      this.loading.set(undefined);
      return false;
    }
    this.show(opened && source && { ...opened, name, sourcePath: source.sourcePath });
    this.source.set(source);
    this.error.set(error);
    return true;
  }

  private loadError(name: string, error: unknown, source: DbcSource | undefined): string {
    if (source && this.codec.needsDefinition(error)) {
      // Every bundled version was already searched for a layout hash.
      const key = this.codec.hasLayoutHash(source.bytes) ? 'DBC_EDITOR.NEEDS_DEFINITION_FILE' : 'DBC_EDITOR.NEEDS_DEFINITION';
      return this.translateService.instant(key, { name });
    }
    return this.translateService.instant('DBC_EDITOR.LOAD_ERROR', { name, error: this.codec.errorMessage(error) });
  }

  protected async close(): Promise<void> {
    if (await this.confirmDiscard()) {
      this.show(undefined);
    }
  }

  private show(dbc: LoadedDbc | undefined): void {
    this.lastRead++;
    this.loading.set(undefined);
    clearTimeout(this.searchTimer);
    this.dbc.set(dbc);
    this.source.set(undefined);
    this.error.set('');
    this.dirty.set(false);
    this.query.set('');
    this.searchColumn.set('');
    this.selected.set(undefined);
    this.rows.set(dbc ? allRows(dbc.table) : []);
    if (dbc && this.locales().length && this.locale() >= this.locales().length) {
      this.locale.set(0);
    }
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
    return askConfirm(this.modalService, this.translateService, 'DBC_EDITOR.DISCARD_TITLE', 'DBC_EDITOR.DISCARD_CONTENT', {
      name: (this.dbc() as LoadedDbc).name,
    });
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
    const id = idAfterEncryptedRows(table);
    let row: number;
    try {
      row = table.addRow(id === undefined || !table.idColumn ? values : { ...values, [table.idColumn.name]: id });
    } catch (error) {
      // The next ID may not fit its column: DB2 tables can have 1 or 2-byte IDs.
      this.toastrService.error(this.translateService.instant('DBC_EDITOR.ADD_ROW_ERROR', { error: this.codec.errorMessage(error) }));
      return;
    }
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
      const bytes = this.codec.toBytes(dbc.table);
      const revision = this.revision();
      await this.files.writeFile(dbc.sourcePath, bytes);
      // While it was being written, another file may have been opened or this one changed again.
      if (this.dbc() === dbc) {
        this.source.set({ name: dbc.name, sourcePath: dbc.sourcePath, bytes });
        this.dirty.set(this.revision() !== revision);
      }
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
