import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { MpqBusy, MAX_CONFLICT_ROWS } from '../mpq-editor.model';
import { MpqDialogService } from '../mpq-dialog.service';
import { MpqEditorService } from '../mpq-editor.service';
import { MpqMergeResult } from '../worker/mpq-protocol';
import { MpqMergeModalComponent } from './mpq-merge-modal.component';

class MpqMergePage extends PageObject<MpqMergeModalComponent> {
  el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.getDebugElementByTestId<T>(id).nativeElement;
  }
  all(id: string): HTMLElement[] {
    return this.getAllDebugElementsByTestId(id).map((element) => element.nativeElement);
  }
  has(id: string): boolean {
    return !!this.getDebugElementByTestId(id, false);
  }
  async click(element: HTMLElement): Promise<void> {
    element.click();
    await this.fixture.whenStable();
    this.detectChanges();
  }
}

describe('MpqMergeModalComponent', () => {
  function setup() {
    const busy = signal<MpqBusy | undefined>(undefined);
    const editor = {
      busy,
      listSources: vi.fn((): Promise<string[][]> => Promise.resolve([])),
      merge: vi.fn((): Promise<MpqMergeResult> => Promise.resolve({ path: '/out/patch-4.MPQ', files: 3, conflicts: 1, cancelled: false })),
      cancel: vi.fn(),
      errorMessage: vi.fn((error: Error) => `translated ${error.message}`),
    };
    const dialog = {
      open: vi.fn((): Promise<string[]> => Promise.resolve([])),
      save: vi.fn((): Promise<string | undefined> => Promise.resolve('/out/patch-4.MPQ')),
    };
    const toastr = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
    TestBed.configureTestingModule({
      imports: [MpqMergeModalComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        BsModalRef,
        { provide: MpqEditorService, useValue: editor },
        { provide: MpqDialogService, useValue: dialog },
        { provide: ToastrService, useValue: toastr },
      ],
    });
    const hide = vi.spyOn(TestBed.inject(BsModalRef), 'hide').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(MpqMergeModalComponent);
    fixture.detectChanges();
    const merged = vi.fn();
    fixture.componentInstance.onMerged.subscribe(merged);
    return { page: new MpqMergePage(fixture), editor, dialog, toastr, hide, merged, busy };
  }

  async function withSources(context: ReturnType<typeof setup>) {
    context.dialog.open.mockResolvedValueOnce(['/data/a.MPQ', '/data/b.MPQ']);
    await context.page.click(context.page.el('merge-add-mpq'));
    context.dialog.open.mockResolvedValueOnce(['/mods/loose']);
    await context.page.click(context.page.el('merge-add-folder'));
  }

  it('starts empty, with merge disabled', () => {
    const { page } = setup();

    expect(page.has('merge-empty')).toBe(true);
    expect(page.el<HTMLButtonElement>('merge-run').disabled).toBe(true);
    expect(page.el<HTMLButtonElement>('merge-check').disabled).toBe(true);
  });

  it('adds MPQs and folders in order, marking the last source as the winner', async () => {
    const context = setup();
    await withSources(context);
    const { page, dialog } = context;

    expect(dialog.open).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: [{ name: 'MPQ', extensions: expect.arrayContaining(['MPQ', 'SC2Map', 'SC2Mod']) }],
        properties: ['openFile', 'multiSelections'],
      }),
    );
    expect(dialog.open).toHaveBeenCalledWith(expect.objectContaining({ properties: ['openDirectory'] }));
    const rows = page.all('merge-source');
    expect(rows.map((row) => row.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'MPQ_EDITOR.MERGE.KIND_mpq/data/a.MPQ',
      'MPQ_EDITOR.MERGE.KIND_mpq/data/b.MPQ',
      'MPQ_EDITOR.MERGE.KIND_folder/mods/looseMPQ_EDITOR.MERGE.WINS',
    ]);
  });

  it('ignores a cancelled dialog', async () => {
    const { page } = setup();

    await page.click(page.el('merge-add-mpq'));

    expect(page.has('merge-empty')).toBe(true);
  });

  it('reorders and removes sources', async () => {
    const context = setup();
    await withSources(context);
    const { page } = context;
    const paths = () => page.all('merge-source').map((row) => row.querySelector('.source-path')?.textContent);

    await page.click(page.all('merge-down')[0]);
    expect(paths()).toEqual(['/data/b.MPQ', '/data/a.MPQ', '/mods/loose']);
    await page.click(page.all('merge-up')[2]);
    expect(paths()).toEqual(['/data/b.MPQ', '/mods/loose', '/data/a.MPQ']);
    await page.click(page.all('merge-remove')[0]);
    expect(paths()).toEqual(['/mods/loose', '/data/a.MPQ']);
  });

  it('previews the conflicts, and forgets them when the sources change', async () => {
    const context = setup();
    await withSources(context);
    const { page, editor } = context;
    editor.listSources.mockResolvedValue([['Interface\\a.txt', 'x.txt'], ['interface\\A.TXT', 'y.txt'], ['INTERFACE\\a.txt']]);

    await page.click(page.el('merge-check'));

    expect(editor.listSources).toHaveBeenCalledWith([
      { kind: 'mpq', path: '/data/a.MPQ' },
      { kind: 'mpq', path: '/data/b.MPQ' },
      { kind: 'folder', path: '/mods/loose' },
    ]);
    expect(page.el('merge-summary').textContent).toContain('MPQ_EDITOR.MERGE.SUMMARY');
    const [conflict] = page.all('merge-conflict');
    expect(conflict.textContent?.replace(/\s+/g, ' ').trim()).toBe('INTERFACE\\a.txt 1. a.MPQ 2. b.MPQ 3. loose');
    expect(conflict.querySelectorAll('.text-decoration-line-through')).toHaveLength(2);
    expect(page.has('merge-more')).toBe(false);

    await page.click(page.all('merge-remove')[2]);
    expect(page.has('merge-plan')).toBe(false);
  });

  it('caps the conflicts table', async () => {
    const context = setup();
    await withSources(context);
    const names = Array.from({ length: MAX_CONFLICT_ROWS + 2 }, (_, i) => `f${i}`);
    context.editor.listSources.mockResolvedValue([names, names]);

    await context.page.click(context.page.el('merge-check'));

    expect(context.page.all('merge-conflict')).toHaveLength(MAX_CONFLICT_ROWS);
    expect(context.page.el('merge-more').textContent).toContain('MPQ_EDITOR.MERGE.MORE_CONFLICTS');
  });

  it('shows no conflicts table when there is none', async () => {
    const context = setup();
    await withSources(context);
    context.editor.listSources.mockResolvedValue([['a'], ['b']]);

    await context.page.click(context.page.el('merge-check'));

    expect(context.page.has('merge-summary')).toBe(true);
    expect(context.page.has('merge-conflicts')).toBe(false);
  });

  it('reports a source it cannot read', async () => {
    const context = setup();
    await withSources(context);
    context.editor.listSources.mockRejectedValue(new Error('bad'));

    await context.page.click(context.page.el('merge-check'));

    expect(context.toastr.error).toHaveBeenCalledWith('translated bad', 'MPQ_EDITOR.MERGE.FAILED');
  });

  it('merges into the chosen file, then closes and hands over its path', async () => {
    const context = setup();
    await withSources(context);
    const { page, editor, dialog, toastr, hide, merged } = context;

    await page.click(page.el('merge-run'));

    expect(dialog.save).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: 'patch-4.MPQ' }));
    expect(editor.merge).toHaveBeenCalledWith(expect.any(Array), '/out/patch-4.MPQ');
    expect(toastr.success).toHaveBeenCalledWith('MPQ_EDITOR.MERGE.DONE');
    expect(merged).toHaveBeenCalledWith('/out/patch-4.MPQ');
    expect(hide).toHaveBeenCalled();
  });

  it('does nothing when the save dialog is cancelled', async () => {
    const context = setup();
    await withSources(context);
    context.dialog.save.mockResolvedValue(undefined);

    await context.page.click(context.page.el('merge-run'));

    expect(context.editor.merge).not.toHaveBeenCalled();
  });

  it('stays open after a failed or cancelled merge', async () => {
    const context = setup();
    await withSources(context);
    const { page, editor, toastr, hide } = context;

    editor.merge.mockRejectedValueOnce(new Error('exists'));
    await page.click(page.el('merge-run'));
    expect(toastr.error).toHaveBeenCalledWith('translated exists', 'MPQ_EDITOR.MERGE.FAILED');

    editor.merge.mockResolvedValueOnce({ path: '/out/patch-4.MPQ', files: 0, conflicts: 0, cancelled: true });
    await page.click(page.el('merge-run'));
    expect(toastr.info).toHaveBeenCalledWith('MPQ_EDITOR.MERGE.CANCELLED');
    expect(hide).not.toHaveBeenCalled();
  });

  it('shows the progress of a running merge, which can be cancelled, and locks the form', async () => {
    const context = setup();
    await withSources(context);
    const { page, editor, busy } = context;

    busy.set({ label: 'MPQ_EDITOR.BUSY.MERGING', abort: new AbortController(), progress: { done: 1, total: 4, name: 'a' } });
    page.detectChanges();
    expect(page.el('merge-busy').textContent).toContain('1 / 4');
    expect(page.el('merge-busy').querySelector<HTMLElement>('.progress-bar')?.style.width).toBe('25%');
    expect(page.el<HTMLButtonElement>('merge-run').disabled).toBe(true);
    expect(page.el<HTMLButtonElement>('merge-close').disabled).toBe(true);
    await page.click(page.el('merge-cancel'));
    expect(editor.cancel).toHaveBeenCalled();

    busy.set({ label: 'MPQ_EDITOR.BUSY.READING_SOURCES', progress: { done: 0, total: 0, name: '' } });
    page.detectChanges();
    expect(page.el('merge-busy').querySelector<HTMLElement>('.progress-bar')?.style.width).toBe('0%');
    expect(page.has('merge-cancel')).toBe(false);

    busy.set({ label: 'MPQ_EDITOR.BUSY.READING_SOURCES' });
    page.detectChanges();
    expect(page.el('merge-busy').querySelector<HTMLElement>('.progress-bar')?.style.width).toBe('100%');
  });

  it('closes with the × button', async () => {
    const { page, hide, merged } = setup();

    await page.click(page.el('merge-close'));

    expect(hide).toHaveBeenCalled();
    expect(merged).not.toHaveBeenCalled();
  });
});
