import { vi } from 'vitest';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DbcError } from '@helias32/dbc-ts';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { By } from '@angular/platform-browser';
import { BsModalService } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { NEVER, of, Subject } from 'rxjs';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';
import { LocalStorageService, UnsavedWorkService } from '@keira/shared/login-config';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { DbcCodecService } from './dbc-codec.service';
import { dbcEditorCanDeactivate, DbcEditorComponent } from './dbc-editor.component';
import { DBC_BUILD_STORAGE_KEY, GridColumn, OpenedDbc, SEARCH_DELAY } from './dbc-editor.model';
import { cellText } from './dbc-editor.utils';
import { DbcFileService } from './dbc-file.service';
import { buildWdb2, buildWdb4, buildWdbc, buildWdc3, CREATURE_FAMILY, spellFocusObject, TEST_DBD } from './dbc-test-files';
import { DbcGridComponent } from './dbc-grid/dbc-grid.component';

class DbcEditorPage extends PageObject<DbcEditorComponent> {
  private readonly open = vi.spyOn(TestBed.inject(DbcCodecService), 'open');

  byTestId<T extends HTMLElement>(id: string, assert = true): T {
    return this.query<T>(`[data-testid="${id}"]`, assert);
  }
  text(id: string): string {
    return this.byTestId(id).textContent?.trim() ?? '';
  }
  has(id: string): boolean {
    return !!this.byTestId(id, false);
  }
  button(id: string): HTMLButtonElement {
    return this.byTestId<HTMLButtonElement>(id);
  }
  async settle(): Promise<void> {
    await this.whenStable();
    this.fixture.detectChanges();
  }
  /** Waits for the definitions, which load from a module of their own. */
  async loaded(): Promise<void> {
    await this.settle();
    await this.settle();
    await Promise.allSettled(this.open.mock.results.map(({ value }) => value));
    await this.settle();
    await this.settle();
  }
  async click(id: string): Promise<void> {
    this.clickElement(this.byTestId(id));
    await this.settle();
    await this.settle();
  }
  async pick(file: File | undefined): Promise<void> {
    const input = this.byTestId<HTMLInputElement>('file-input');
    Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true });
    input.dispatchEvent(new Event('change'));
    await this.loaded();
  }
  async drop(files: File[] | undefined): Promise<void> {
    const event = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(event, 'dataTransfer', { value: files ? { files } : null });
    this.byTestId('drop-zone').dispatchEvent(event);
    await this.loaded();
  }
  async select(id: string, value: string): Promise<void> {
    const select = this.byTestId<HTMLSelectElement>(id);
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await this.settle();
  }
  async chooseVersion(build: string): Promise<void> {
    await this.select('version', build);
    await this.loaded();
  }
  labels(): string[] {
    return this.grid.columns().map((column) => column.label);
  }
  get grid(): DbcGridComponent {
    return this.fixture.debugElement.query(By.directive(DbcGridComponent)).componentInstance;
  }
  async edit(row: number, col: number, text: string): Promise<void> {
    const column = this.grid.columns()[col] as GridColumn;
    this.grid.edited.emit({ row, column, text });
    await this.settle();
  }
  async selectCell(row: number, col = 0): Promise<void> {
    this.grid.selected.set({ row, col });
    await this.settle();
  }
  cell(row: number, col: number): string {
    return cellText(this.grid.table(), row, this.grid.columns()[col], this.grid.locale());
  }
}

describe('DbcEditorComponent', () => {
  const searchPause = () => new Promise((resolve) => setTimeout(resolve, SEARCH_DELAY + 10));
  const family = () => new File([CREATURE_FAMILY as Uint8Array<ArrayBuffer>], 'CreatureFamily.dbc');

  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        disconnect(): void {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  function setup({ isElectron = true, confirm = true, savedBuild = null as string | null } = {}) {
    const files = {
      isElectron: vi.fn(() => isElectron),
      getPath: vi.fn((file: File) => (isElectron ? `/data/${file.name}` : '')),
      writeFile: vi.fn((_path: string, _bytes: Uint8Array) => Promise.resolve()),
      download: vi.fn(),
    };
    const toastr = { success: vi.fn(), error: vi.fn() };
    const storage = { getItem: vi.fn(() => savedBuild), setItem: vi.fn() };
    const modalService = { show: vi.fn(() => ({ content: { onClose: of(confirm) }, onHidden: NEVER })) };
    TestBed.configureTestingModule({
      imports: [DbcEditorComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        { provide: DbcFileService, useValue: files },
        { provide: ToastrService, useValue: toastr },
        { provide: BsModalService, useValue: modalService },
        { provide: LocalStorageService, useValue: storage },
      ],
    });
    const fixture = TestBed.createComponent(DbcEditorComponent);
    const page = new DbcEditorPage(fixture);
    fixture.detectChanges();
    return { fixture, page, files, toastr, modalService, storage, codec: TestBed.inject(DbcCodecService) };
  }

  it('asks for a file, and tells that the browser downloads on save', () => {
    const { page } = setup({ isElectron: false });

    expect(page.has('drop-zone')).toBe(true);
    expect(page.has('grid')).toBe(false);
    expect(page.text('drop-zone')).toContain('DBC_EDITOR.WEB_SAVE');
  });

  it('offers DBC and DB2 files in the file dialog', () => {
    const { page } = setup();

    expect(page.byTestId<HTMLInputElement>('file-input').accept).toBe('.dbc,.db2');
  });

  it('opens a picked file with its definition', async () => {
    const { page } = setup();

    await page.pick(family());

    expect(page.has('drop-zone')).toBe(false);
    expect(page.text('file-name')).toBe('CreatureFamily.dbc');
    expect(page.text('definition')).toBe('DBC_EDITOR.DEFINITION');
    expect(page.text('file-path')).toBe('/data/CreatureFamily.dbc');
    expect(page.has('modified')).toBe(false);
    expect(page.has('save-as')).toBe(true);
    expect(page.button('save').disabled).toBe(true);
    expect(page.button('copy-row').disabled).toBe(true);
    expect(page.grid.rows()).toEqual([0, 1, 2]);
    expect(page.byTestId<HTMLSelectElement>('locale').options.length).toBe(12);
    expect(page.byTestId<HTMLSelectElement>('search-column').options.length).toBe(13);
  });

  it('opens a table without a definition with raw columns', async () => {
    const { page } = setup();

    await page.pick(new File([buildWdbc([[1, 2]]) as Uint8Array<ArrayBuffer>], 'Custom.dbc'));

    expect(page.text('fallback')).toBe('DBC_EDITOR.FALLBACK.no-definition');
    expect(page.has('definition')).toBe(false);
  });

  it('shows why a file cannot be opened', async () => {
    const { page } = setup();

    await page.pick(new File(['nope'], 'Spell.dbc'));

    expect(page.text('error')).toBe('DBC_EDITOR.LOAD_ERROR');
    expect(page.has('drop-zone')).toBe(true);
  });

  it('ignores an empty pick or drop', async () => {
    const { page } = setup();

    await page.pick(undefined);
    await page.drop(undefined);
    await page.drop([]);

    expect(page.has('drop-zone')).toBe(true);
  });

  it('opens a dropped file and highlights the drop zone while dragging', async () => {
    const { page } = setup();
    const dragOver = new Event('dragover', { cancelable: true });

    page.byTestId('drop-zone').dispatchEvent(dragOver);
    await page.settle();
    expect(dragOver.defaultPrevented).toBe(true);
    expect(page.byTestId('drop-zone').classList).toContain('drag-over');
    page.byTestId('drop-zone').dispatchEvent(new Event('dragleave'));
    await page.settle();
    expect(page.byTestId('drop-zone').classList).not.toContain('drag-over');

    page.byTestId('drop-zone').dispatchEvent(new Event('dragover', { cancelable: true }));
    await page.drop([family()]);

    expect(page.text('file-name')).toBe('CreatureFamily.dbc');
  });

  it('edits a cell', async () => {
    const { page } = setup();
    await page.pick(family());

    await page.edit(1, 11, 'Ability_Hunter_Pet_Lion');

    expect(page.cell(1, 11)).toBe('Ability_Hunter_Pet_Lion');
    expect(page.has('modified')).toBe(true);
    expect(page.button('save').disabled).toBe(false);
  });

  it('edits a locstring in the chosen locale', async () => {
    const { page } = setup();
    await page.pick(family());

    await page.select('locale', '2');
    await page.edit(0, 10, 'Loup gris');

    expect(page.cell(0, 10)).toBe('Loup gris');
    await page.select('locale', '0');
    expect(page.cell(0, 10)).toBe('Wolf');
  });

  it('rejects an invalid value', async () => {
    const { page, toastr } = setup();
    await page.pick(family());

    await page.edit(0, 0, 'abc');
    await page.edit(0, 0, '99999999999');

    expect(toastr.error).toHaveBeenCalledTimes(2);
    expect(toastr.error).toHaveBeenCalledWith('DBC_EDITOR.INVALID_VALUE');
    expect(page.cell(0, 0)).toBe('1');
    expect(page.has('modified')).toBe(false);
  });

  it('searches after a pause, in every column or in one', async () => {
    const { page } = setup();
    await page.pick(family());

    page.setInputValue(page.byTestId<HTMLInputElement>('search'), 'pet_c');
    await page.settle();
    expect(page.grid.rows()).toEqual([0, 1, 2]);
    page.setInputValue(page.byTestId<HTMLInputElement>('search'), 'pet_s');
    await searchPause();
    await page.settle();
    expect(page.grid.rows()).toEqual([2]);

    await page.select('search-column', 'ID');
    expect(page.grid.rows()).toEqual([]);
    page.setInputValue(page.byTestId<HTMLInputElement>('search'), '2');
    await searchPause();
    await page.settle();
    expect(page.grid.rows()).toEqual([1]);
  });

  it('searches again in the new locale when it changes', async () => {
    const { page } = setup();
    await page.pick(family());
    page.setInputValue(page.byTestId<HTMLInputElement>('search'), 'félin');
    await searchPause();
    await page.settle();
    expect(page.grid.rows()).toEqual([]);

    await page.select('locale', '2');

    expect(page.grid.rows()).toEqual([1]);
  });

  it('clears the selection when the search hides its row, so Copy and Delete cannot act on it', async () => {
    const { page } = setup();
    await page.pick(family());
    await page.selectCell(2, 1);

    page.setInputValue(page.byTestId<HTMLInputElement>('search'), 'pet_s');
    await searchPause();
    await page.settle();
    expect(page.grid.selected()).toEqual({ row: 2, col: 1 });

    await page.selectCell(0, 1);
    await page.select('search-column', 'ID');
    expect(page.grid.rows()).toEqual([]);
    expect(page.grid.selected()).toBeUndefined();
    expect(page.button('copy-row').disabled).toBe(true);
    expect(page.button('delete-row').disabled).toBe(true);
  });

  it('adds a row at the end, clearing the search, and selects it', async () => {
    const { page } = setup();
    await page.pick(family());
    page.setInputValue(page.byTestId<HTMLInputElement>('search'), 'wolf');
    await searchPause();
    await page.settle();

    await page.click('add-row');

    expect(page.grid.rows()).toEqual([0, 1, 2, 3]);
    expect(page.byTestId<HTMLInputElement>('search').value).toBe('');
    expect(page.grid.selected()).toEqual({ row: 3, col: 0 });
    expect(page.cell(3, 0)).toBe('4');
    expect(page.cell(3, 11)).toBe('');
    expect(page.has('modified')).toBe(true);
  });

  it('copies the selected row with a new ID', async () => {
    const { page } = setup();
    await page.pick(family());
    await page.selectCell(1, 11);

    await page.click('copy-row');

    expect(page.grid.selected()).toEqual({ row: 3, col: 11 });
    expect(page.cell(3, 0)).toBe('4');
    expect(page.cell(3, 11)).toBe('Ability_Hunter_Pet_Cat');
  });

  it('copies a row of a table without an ID column as it is', async () => {
    const { page } = setup();
    await page.pick(new File([buildWdbc([[7, 8]]) as Uint8Array<ArrayBuffer>], 'Custom.dbc'));
    await page.selectCell(0);

    await page.click('copy-row');

    expect(page.cell(1, 0)).toBe('7');
    expect(page.cell(1, 1)).toBe('8');
  });

  it('deletes the selected row and selects the next one, keeping the search', async () => {
    const { page } = setup();
    await page.pick(family());
    page.setInputValue(page.byTestId<HTMLInputElement>('search'), 'ability');
    await searchPause();
    await page.settle();
    await page.selectCell(1, 2);

    await page.click('delete-row');
    expect(page.grid.rows()).toEqual([0, 1]);
    expect(page.grid.selected()).toEqual({ row: 1, col: 2 });
    expect(page.cell(1, 0)).toBe('3');

    await page.click('delete-row');
    expect(page.grid.selected()).toEqual({ row: 0, col: 2 });
    await page.click('delete-row');
    expect(page.grid.rows()).toEqual([]);
    expect(page.grid.selected()).toBeUndefined();
    expect(page.button('delete-row').disabled).toBe(true);
  });

  it('saves over the opened file', async () => {
    const { page, files, toastr } = setup();
    await page.pick(family());
    await page.edit(0, 11, 'Changed');

    await page.click('save');

    expect(files.writeFile).toHaveBeenCalledWith('/data/CreatureFamily.dbc', expect.any(Uint8Array));
    expect(files.writeFile.mock.calls[0][1].length).toBe(CREATURE_FAMILY.length + 'Changed'.length + 1);
    expect(toastr.success).toHaveBeenCalledWith('DBC_EDITOR.SAVED');
    expect(page.has('modified')).toBe(false);
    expect(page.button('save').disabled).toBe(true);
  });

  it('reports a failed save and keeps the changes', async () => {
    const { page, files, toastr } = setup();
    files.writeFile.mockRejectedValue(new Error('EACCES'));
    await page.pick(family());
    await page.edit(0, 11, 'Changed');

    await page.click('save');

    expect(toastr.error).toHaveBeenCalledWith('DBC_EDITOR.SAVE_ERROR');
    expect(page.has('modified')).toBe(true);
    expect(page.button('save').disabled).toBe(false);
  });

  it('downloads the file without a path to write to', async () => {
    const { page, files } = setup({ isElectron: false });
    await page.pick(family());
    await page.edit(0, 0, '1');

    expect(page.has('save-as')).toBe(false);
    expect(page.text('save')).toContain('DBC_EDITOR.DOWNLOAD');
    await page.click('save');

    expect(files.download).toHaveBeenCalledWith('CreatureFamily.dbc', CREATURE_FAMILY);
    expect(files.writeFile).not.toHaveBeenCalled();
  });

  it('saves as a download, and reports a failure', async () => {
    const { page, files, toastr, codec } = setup();
    await page.pick(family());

    await page.click('save-as');
    expect(files.download).toHaveBeenCalledWith('CreatureFamily.dbc', CREATURE_FAMILY);

    vi.spyOn(codec, 'toBytes').mockImplementation(() => {
      throw new Error('too big');
    });
    await page.click('save-as');
    expect(toastr.error).toHaveBeenCalledWith('DBC_EDITOR.SAVE_ERROR');
  });

  it('asks before discarding unsaved changes', async () => {
    const { page, modalService } = setup({ confirm: false });
    await page.pick(family());
    await page.edit(0, 11, 'Changed');

    await page.pick(new File([buildWdbc([[1]]) as Uint8Array<ArrayBuffer>], 'Other.dbc'));
    await page.click('close');

    expect(modalService.show).toHaveBeenCalledTimes(2);
    expect(modalService.show).toHaveBeenCalledWith(ModalConfirmComponent, expect.objectContaining({ keyboard: false }));
    expect(page.text('file-name')).toBe('CreatureFamily.dbc');
  });

  it('discards unsaved changes when confirmed', async () => {
    const { page, modalService } = setup();
    await page.pick(family());
    await page.edit(0, 11, 'Changed');

    await page.click('close');

    expect(modalService.show).toHaveBeenCalledTimes(1);
    expect(page.has('drop-zone')).toBe(true);
  });

  it('closes an unchanged file without asking', async () => {
    const { page, modalService } = setup();
    await page.pick(family());

    await page.click('close');

    expect(modalService.show).not.toHaveBeenCalled();
    expect(page.has('drop-zone')).toBe(true);
  });

  it('lets the router leave the page only once unsaved changes are discarded', async () => {
    const { page, fixture, modalService } = setup({ confirm: false });
    const leave = () =>
      dbcEditorCanDeactivate(fixture.componentInstance, {} as ActivatedRouteSnapshot, {} as RouterStateSnapshot, {} as RouterStateSnapshot);
    await page.pick(family());

    await expect(leave()).resolves.toBe(true);
    expect(modalService.show).not.toHaveBeenCalled();

    await page.edit(0, 11, 'Changed');
    await expect(leave()).resolves.toBe(false);
    expect(modalService.show).toHaveBeenCalledTimes(1);
  });

  it('asks once when a navigation supersedes one still waiting for the answer', async () => {
    const { page, fixture, modalService } = setup();
    const answer = new Subject<boolean>();
    modalService.show.mockReturnValue({ content: { onClose: answer }, onHidden: NEVER });
    const leave = () =>
      dbcEditorCanDeactivate(fixture.componentInstance, {} as ActivatedRouteSnapshot, {} as RouterStateSnapshot, {} as RouterStateSnapshot);
    await page.pick(family());
    await page.edit(0, 11, 'Changed');

    const first = leave();
    const second = leave();
    answer.next(true);

    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    expect(modalService.show).toHaveBeenCalledTimes(1);

    const third = leave();
    answer.next(false);
    await expect(third).resolves.toBe(false);
    expect(modalService.show).toHaveBeenCalledTimes(2);
  });

  it('treats the modal going away without an answer (e.g. browser Back) as declining, and asks again later', async () => {
    const { page, fixture, modalService } = setup();
    const hidden = new Subject<void>();
    modalService.show.mockReturnValue({ content: { onClose: NEVER }, onHidden: hidden });
    const leave = () =>
      dbcEditorCanDeactivate(fixture.componentInstance, {} as ActivatedRouteSnapshot, {} as RouterStateSnapshot, {} as RouterStateSnapshot);
    await page.pick(family());
    await page.edit(0, 11, 'Changed');

    const first = leave();
    hidden.next();
    await expect(first).resolves.toBe(false);

    modalService.show.mockReturnValue({ content: { onClose: of(true) }, onHidden: NEVER });
    await expect(leave()).resolves.toBe(true);
    expect(modalService.show).toHaveBeenCalledTimes(2);
  });

  it('stops a pending search when destroyed', async () => {
    const { page, fixture } = setup();
    await page.pick(family());
    page.setInputValue(page.byTestId<HTMLInputElement>('search'), 'wolf');
    const component = fixture.componentInstance;

    fixture.destroy();
    await searchPause();

    expect(component['rows']()).toEqual([0, 1, 2]);
  });

  it('registers its unsaved state with UnsavedWorkService, and unregisters it when destroyed', async () => {
    const { page, fixture } = setup();
    const unsavedWorkService = TestBed.inject(UnsavedWorkService);
    await page.pick(family());

    expect(unsavedWorkService.hasUnsavedWork()).toBe(false);

    await page.edit(0, 11, 'Changed');
    expect(unsavedWorkService.hasUnsavedWork()).toBe(true);

    fixture.destroy();
    expect(unsavedWorkService.hasUnsavedWork()).toBe(false);
  });

  describe('versions', () => {
    const file = (bytes: Uint8Array, name: string) => new File([bytes as Uint8Array<ArrayBuffer>], name);
    const focusObjects = (locales: 1 | 8 | 16) => file(buildWdbc(spellFocusObject(locales, ['Anvil', 'Forge'])), 'SpellFocusObject.dbc');

    it('starts with 3.3.5a, or with the last version the user chose', () => {
      expect(setup().page.byTestId<HTMLSelectElement>('version').value).toBe('3.3.5.12340');
      TestBed.resetTestingModule();
      expect(setup({ savedBuild: '4.3.4.15595' }).page.byTestId<HTMLSelectElement>('version').value).toBe('4.3.4.15595');
      TestBed.resetTestingModule();
      expect(setup({ savedBuild: '0.0.0.0' }).page.byTestId<HTMLSelectElement>('version').value).toBe('3.3.5.12340');
    });

    it('opens the next file with the chosen version and remembers it', async () => {
      const { page, storage } = setup();

      await page.chooseVersion('4.3.4.15595');
      await page.pick(focusObjects(1));

      expect(storage.setItem).toHaveBeenCalledWith(DBC_BUILD_STORAGE_KEY, '4.3.4.15595');
      expect(page.text('definition')).toBe('DBC_EDITOR.DEFINITION');
      expect(page.has('detected')).toBe(false);
      expect(page.has('locale')).toBe(false);
      expect(page.labels()).toEqual(['ID', 'Name_lang']);

      await page.edit(1, 1, 'Black Forge');
      expect(page.cell(1, 1)).toBe('Black Forge');
    });

    it('offers the 8 languages of a 1.x table, going back to the first when the chosen one is not among them', async () => {
      const { page } = setup();
      await page.pick(family());
      await page.select('locale', '8');

      await page.chooseVersion('1.12.1.5875');
      await page.pick(focusObjects(8));

      const locale = page.byTestId<HTMLSelectElement>('locale');
      expect(locale.options.length).toBe(8);
      expect(locale.value).toBe('0');
      expect(page.cell(1, 1)).toBe('Forge');
    });

    it('keeps the chosen language when a table without localized texts is opened in between', async () => {
      const { page } = setup();
      await page.pick(family());
      await page.select('locale', '2');

      await page.pick(file(buildWdbc([[1, 2]]), 'Custom.dbc'));
      await page.pick(family());

      expect(page.byTestId<HTMLSelectElement>('locale').value).toBe('2');
      expect(page.cell(0, 10)).toBe('Loup');
    });

    it('keeps an edit made during a save as unsaved', async () => {
      const { page, files } = setup();
      let written = (): void => undefined;
      files.writeFile.mockReturnValue(new Promise<void>((resolve) => (written = resolve)));
      await page.pick(family());
      await page.edit(0, 11, 'First');
      await page.click('save');

      await page.edit(0, 11, 'Second');
      written();
      await page.settle();

      expect(page.has('modified')).toBe(true);
    });

    it('gives a new row an ID that no encrypted row can have', async () => {
      const { page } = setup();
      await page.pick(file(buildWdc3(['Anvil'], { encryptedRows: 2 }), 'SpellName.db2'));

      await page.click('add-row');
      await page.click('copy-row');

      expect([1, 2].map((row) => page.cell(row, 0))).toEqual(['4', '5']);
    });

    it('does not suggest another version when all of them were searched', async () => {
      const { page, codec } = setup();
      vi.mocked(codec.open).mockRejectedValueOnce(new DbcError('SCHEMA_REQUIRED', 'Sparse tables need a schema'));

      await page.pick(file(buildWdc3(['Anvil'], { layoutHash: 1 }), 'Sparse.db2'));

      expect(page.text('error')).toBe('DBC_EDITOR.NEEDS_DEFINITION_FILE');
    });

    it('shows a detected version without changing the chosen one', async () => {
      const { page, storage } = setup();

      await page.pick(file(buildWdb2(15595, spellFocusObject(1, ['Anvil'])), 'SpellFocusObject.db2'));

      expect(page.text('detected')).toBe('DBC_EDITOR.DETECTED');
      expect(page.byTestId<HTMLSelectElement>('version').value).toBe('3.3.5.12340');
      expect(storage.setItem).not.toHaveBeenCalled();
      expect(page.has('save')).toBe(true);
    });

    it('reads the open file again when the version changes', async () => {
      const { page, modalService } = setup();
      await page.pick(focusObjects(1));
      expect(page.has('fallback')).toBe(true);

      await page.chooseVersion('4.3.4.15595');

      expect(page.has('fallback')).toBe(false);
      expect(page.text('file-path')).toBe('/data/SpellFocusObject.dbc');
      expect(page.labels()).toEqual(['ID', 'Name_lang']);
      expect(modalService.show).not.toHaveBeenCalled();
    });

    it('keeps the unsaved changes and the version when the user does not discard them', async () => {
      const { page, modalService, storage } = setup({ confirm: false });
      await page.pick(family());
      await page.edit(0, 11, 'Changed');

      await page.chooseVersion('4.3.4.15595');

      expect(modalService.show).toHaveBeenCalledTimes(1);
      expect(page.cell(0, 11)).toBe('Changed');
      expect(page.byTestId<HTMLSelectElement>('version').value).toBe('3.3.5.12340');
      expect(storage.setItem).not.toHaveBeenCalled();
    });

    it('reads the saved bytes again, not the ones before the save', async () => {
      const { page } = setup();
      await page.pick(family());
      await page.edit(0, 11, 'Changed');
      await page.click('save');

      await page.chooseVersion('2.4.3.8606');
      await page.chooseVersion('3.3.5.12340');

      expect(page.cell(0, 11)).toBe('Changed');
    });

    it('does not mix up two files when another one is opened during a save', async () => {
      const { page, files } = setup();
      let written = (): void => undefined;
      files.writeFile.mockReturnValue(new Promise<void>((resolve) => (written = resolve)));
      await page.pick(family());
      await page.edit(0, 11, 'Changed');
      await page.click('save');
      await page.pick(focusObjects(16));
      await page.edit(0, 0, '7');

      written();
      await page.settle();
      expect(page.has('modified')).toBe(true);

      await page.chooseVersion('3.3.5.12340');
      expect(page.text('file-name')).toBe('SpellFocusObject.dbc');
      expect(page.cell(0, 0)).toBe('1');
    });

    it('asks for another version when the file needs a definition, and opens it with that one', async () => {
      const { page, codec } = setup();
      await page.pick(file(buildWdb4([[1, 2]], 1), 'Custom.db2'));
      expect(page.text('error')).toBe('DBC_EDITOR.NEEDS_DEFINITION');

      const { table } = await codec.open(CREATURE_FAMILY, 'CreatureFamily.dbc', '3.3.5.12340');
      vi.mocked(codec.open).mockResolvedValue({ table, detected: false, definition: 'Custom' });
      await page.chooseVersion('7.3.5.26972');

      expect(page.has('error')).toBe(false);
      expect(page.text('file-name')).toBe('Custom.db2');
    });

    describe('while a read is pending', () => {
      const pending = (codec: DbcCodecService) => {
        let finish = (_opened: OpenedDbc): void => undefined;
        vi.mocked(codec.open).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
        return (opened: OpenedDbc) => finish(opened);
      };

      it('never replaces a saved table with the bytes from before the save', async () => {
        const { page, files, codec } = setup({ confirm: false });
        await page.pick(family());
        await page.edit(0, 11, 'Changed');
        const before = await codec.open(CREATURE_FAMILY, 'CreatureFamily.dbc', '3.3.5.12340');
        const finish = pending(codec);
        await page.select('version', '2.4.3.8606');

        await page.click('save');
        finish(before);
        await page.loaded();

        expect(files.writeFile).not.toHaveBeenCalled();
        expect(page.cell(0, 11)).toBe('Changed');
        expect(page.button('save').disabled).toBe(false);
      });

      it('does not let the user open or close a file while one is being written', async () => {
        const { page, files } = setup();
        await page.pick(family());
        await page.edit(0, 11, 'Changed');
        let written = (): void => undefined;
        files.writeFile.mockReturnValueOnce(new Promise<void>((resolve) => (written = resolve)));

        await page.click('save');
        expect(page.button('open').disabled).toBe(true);
        expect(page.button('close').disabled).toBe(true);

        written();
        await page.loaded();
        expect(page.button('open').disabled).toBe(false);
        expect(page.button('close').disabled).toBe(false);
      });

      it('does not let the user type in the table that is going away', async () => {
        const { page, codec } = setup();
        await page.pick(family());
        const opened = await codec.open(CREATURE_FAMILY, 'CreatureFamily.dbc', '3.3.5.12340');
        const finish = pending(codec);

        await page.select('version', '2.4.3.8606');
        expect(page.grid.readOnly()).toBe(true);

        finish(opened);
        await page.loaded();
        expect(page.grid.readOnly()).toBe(false);
      });

      it('does not open it after a close that was confirmed with the same question', async () => {
        const { page, modalService, codec } = setup();
        await page.pick(family());
        await page.edit(0, 11, 'Changed');
        const opened = await codec.open(CREATURE_FAMILY, 'CreatureFamily.dbc', '3.3.5.12340');
        const finish = pending(codec);
        await page.select('version', '2.4.3.8606');
        const answer = new Subject<boolean>();
        modalService.show.mockReturnValue({ content: { onClose: answer }, onHidden: NEVER });

        await page.click('close');
        finish(opened);
        await page.settle();
        answer.next(true);
        await page.loaded();

        expect(modalService.show).toHaveBeenCalledTimes(1);
        expect(page.has('drop-zone')).toBe(true);
      });

      it('does not let the version of a file that is being opened change', async () => {
        const { page, codec } = setup();
        const opened = await codec.open(CREATURE_FAMILY, 'CreatureFamily.dbc', '3.3.5.12340');
        const finish = pending(codec);
        const input = page.byTestId<HTMLInputElement>('file-input');
        Object.defineProperty(input, 'files', { value: [family()], configurable: true });
        input.dispatchEvent(new Event('change'));
        await page.settle();
        await page.settle();
        expect(page.byTestId<HTMLSelectElement>('version').disabled).toBe(true);

        finish(opened);
        await page.loaded();
        expect(page.byTestId<HTMLSelectElement>('version').disabled).toBe(false);
      });
    });

    it('ignores an older read that finishes after a newer one, or after the file is closed', async () => {
      const { page, codec } = setup();
      const { table } = await codec.open(CREATURE_FAMILY, 'CreatureFamily.dbc', '3.3.5.12340');
      const older = new Subject<OpenedDbc>();
      vi.mocked(codec.open).mockReturnValueOnce(new Promise((resolve) => older.subscribe(resolve)));
      const input = page.byTestId<HTMLInputElement>('file-input');
      Object.defineProperty(input, 'files', { value: [file(CREATURE_FAMILY, 'Older.dbc')], configurable: true });
      input.dispatchEvent(new Event('change'));
      await page.settle();
      await page.settle();
      vi.mocked(codec.open).mockResolvedValueOnce({ table, detected: false, definition: 'Newer' });
      Object.defineProperty(input, 'files', { value: [file(CREATURE_FAMILY, 'Newer.dbc')], configurable: true });
      input.dispatchEvent(new Event('change'));
      await page.settle();
      await page.settle();
      expect(page.text('file-name')).toBe('Newer.dbc');

      await page.click('close');
      older.next({ table, detected: false, definition: 'Older' });
      await page.loaded();

      expect(page.has('drop-zone')).toBe(true);
    });

    it('never overwrites a WDB3 or later file, and warns about its encrypted rows', async () => {
      const { page, files } = setup();
      await page.pick(file(buildWdc3(['Anvil'], { encryptedRows: 2 }), 'SpellName.db2'));

      expect(page.text('encrypted')).toBe('DBC_EDITOR.ENCRYPTED');
      expect(page.has('save')).toBe(false);
      expect(page.byTestId('save-as').title).toBe('DBC_EDITOR.SAVE_AS_ONLY');
      await page.edit(0, 1, 'Black Anvil');
      await page.click('save-as');

      expect(files.download).toHaveBeenCalledWith('SpellName.db2', expect.any(Uint8Array));
      expect(files.writeFile).not.toHaveBeenCalled();
    });

    it('downloads a WDB3 or later file in the browser', async () => {
      const { page } = setup({ isElectron: false });
      await page.pick(file(buildWdc3(['Anvil']), 'SpellName.db2'));

      expect(page.has('encrypted')).toBe(false);
      expect(page.text('save')).toContain('DBC_EDITOR.DOWNLOAD');
    });

    it('opens a table that edits would damage read-only', async () => {
      const { page } = setup();
      await page.pick(file(buildWdc3(['Anvil'], { layoutHash: 1 }), 'Custom.db2'));
      await page.selectCell(0);

      expect(['add-row', 'copy-row', 'delete-row'].map((id) => page.button(id).disabled)).toEqual([true, true, true]);
      expect(page.grid.readOnly()).toBe(true);
    });

    it('reports a row that cannot be added', async () => {
      const { page, toastr } = setup();
      await page.pick(family());
      vi.spyOn(page.grid.table(), 'addRow').mockImplementation(() => {
        throw new Error('ID takes an integer in the uint8 range');
      });

      await page.click('add-row');

      expect(toastr.error).toHaveBeenCalledWith('DBC_EDITOR.ADD_ROW_ERROR');
      expect(page.grid.rows()).toEqual([0, 1, 2]);
      expect(page.has('modified')).toBe(false);
    });
  });

  describe('definitions of the user', () => {
    const custom = () => new File([buildWdbc([[1, 'Anvil']]) as Uint8Array<ArrayBuffer>], 'Custom.dbc');
    const loadDefinition = async (page: DbcEditorPage) => {
      const input = page.byTestId<HTMLInputElement>('dbd-input');
      Object.defineProperty(input, 'files', { value: [new File([TEST_DBD], 'MyTable.dbd')], configurable: true });
      input.dispatchEvent(new Event('change'));
      await page.settle();
      await page.settle();
      page.byTestId('dbd-form').dispatchEvent(new Event('submit', { cancelable: true }));
      await page.settle();
      await page.settle();
    };

    it('reads the open file with it, and the next ones of that table until the version changes', async () => {
      const { page } = setup();
      expect(page.has('load-definition')).toBe(false);
      await page.pick(custom());

      await loadDefinition(page);
      expect(page.labels()).toEqual(['ID', 'MyName']);
      expect(page.has('loaded-definition')).toBe(true);

      await page.click('close');
      await page.pick(custom());
      expect(page.has('loaded-definition')).toBe(true);

      await page.chooseVersion('4.3.4.15595');
      expect(page.has('loaded-definition')).toBe(false);
      await page.chooseVersion('3.3.5.12340');
      expect(page.has('loaded-definition')).toBe(false);
    });

    it('is not kept when the user does not discard the unsaved changes', async () => {
      const { page, codec } = setup({ confirm: false });
      const remember = vi.spyOn(codec, 'rememberDefinition');
      await page.pick(custom());
      await page.edit(0, 0, '5');

      await loadDefinition(page);

      expect(page.cell(0, 0)).toBe('5');
      expect(remember).not.toHaveBeenCalled();
    });
  });
});
