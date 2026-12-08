import { vi } from 'vitest';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { By } from '@angular/platform-browser';
import { BsModalService } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { NEVER, of, Subject } from 'rxjs';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';
import { UnsavedWorkService } from '@keira/shared/login-config';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { DbcCodecService } from './dbc-codec.service';
import { dbcEditorCanDeactivate, DbcEditorComponent } from './dbc-editor.component';
import { GridColumn, SEARCH_DELAY } from './dbc-editor.model';
import { cellText } from './dbc-editor.utils';
import { DbcFileService } from './dbc-file.service';
import { buildWdbc, CREATURE_FAMILY } from './dbc-test-files';
import { DbcGridComponent } from './dbc-grid/dbc-grid.component';

class DbcEditorPage extends PageObject<DbcEditorComponent> {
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
  async click(id: string): Promise<void> {
    this.clickElement(this.byTestId(id));
    await this.settle();
    await this.settle();
  }
  async pick(file: File | undefined): Promise<void> {
    const input = this.byTestId<HTMLInputElement>('file-input');
    Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true });
    input.dispatchEvent(new Event('change'));
    await this.settle();
    await this.settle();
  }
  async drop(files: File[] | undefined): Promise<void> {
    const event = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(event, 'dataTransfer', { value: files ? { files } : null });
    this.byTestId('drop-zone').dispatchEvent(event);
    await this.settle();
    await this.settle();
  }
  async select(id: string, value: string): Promise<void> {
    const select = this.byTestId<HTMLSelectElement>(id);
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await this.settle();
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

  function setup({ isElectron = true, confirm = true } = {}) {
    const files = {
      isElectron: vi.fn(() => isElectron),
      getPath: vi.fn((file: File) => (isElectron ? `/data/${file.name}` : '')),
      writeFile: vi.fn((_path: string, _bytes: Uint8Array) => Promise.resolve()),
      download: vi.fn(),
    };
    const toastr = { success: vi.fn(), error: vi.fn() };
    const modalService = { show: vi.fn(() => ({ content: { onClose: of(confirm) }, onHidden: NEVER })) };
    TestBed.configureTestingModule({
      imports: [DbcEditorComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        { provide: DbcFileService, useValue: files },
        { provide: ToastrService, useValue: toastr },
        { provide: BsModalService, useValue: modalService },
      ],
    });
    const fixture = TestBed.createComponent(DbcEditorComponent);
    const page = new DbcEditorPage(fixture);
    fixture.detectChanges();
    return { fixture, page, files, toastr, modalService, codec: TestBed.inject(DbcCodecService) };
  }

  it('asks for a file, and tells that the browser downloads on save', () => {
    const { page } = setup({ isElectron: false });

    expect(page.has('drop-zone')).toBe(true);
    expect(page.has('grid')).toBe(false);
    expect(page.text('drop-zone')).toContain('DBC_EDITOR.WEB_SAVE');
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
});
