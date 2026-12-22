import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { of, Subject } from 'rxjs';
import { encodeBlp } from '@helias32/blp-ts';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { MAX_PREVIEW_BYTES, MAX_PREVIEW_CHARS, MpqBusy } from './mpq-editor.model';
import { MpqDialogService } from './mpq-dialog.service';
import { MpqEditorComponent } from './mpq-editor.component';
import { MpqEditorService } from './mpq-editor.service';
import { MpqMergeModalComponent } from './mpq-merge-modal/mpq-merge-modal.component';
import { MpqPromptModalComponent } from './mpq-prompt-modal/mpq-prompt-modal.component';
import { MpqAddEntry, MpqArchiveInfo, MpqExtractResult, MpqFileEntry } from './worker/mpq-protocol';

class MpqEditorPage extends PageObject<MpqEditorComponent> {
  el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.getDebugElementByTestId<T>(id).nativeElement;
  }
  all<T extends HTMLElement = HTMLElement>(id: string): T[] {
    return this.getAllDebugElementsByTestId<T>(id).map((element) => element.nativeElement);
  }
  has(id: string): boolean {
    return !!this.getDebugElementByTestId(id, false);
  }
  text(id: string): string {
    return this.el(id).textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }
  async settle(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      await this.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      this.detectChanges();
    }
  }
  async click(target: string | HTMLElement): Promise<void> {
    (typeof target === 'string' ? this.el(target) : target).click();
    await this.settle();
  }
  names(): string[] {
    return this.all('file-name').map((name) => name.textContent?.trim() ?? '');
  }
  async search(query: string): Promise<void> {
    const input = this.el<HTMLInputElement>('search');
    input.value = query;
    input.dispatchEvent(new Event('input'));
    await this.settle();
  }
  async openTreeFolder(name: string): Promise<void> {
    await this.click(this.all('tree-folder').find((folder) => folder.textContent?.trim() === name) as HTMLElement);
  }
  async focusFile(name: string): Promise<void> {
    await this.click(
      this.all('file-row').find((row) => row.querySelector('[data-testid="file-name"]')?.textContent?.trim() === name) as HTMLElement,
    );
  }
  async check(name: string): Promise<void> {
    const row = this.all('file-row').find(
      (candidate) => candidate.querySelector('[data-testid="file-name"]')?.textContent?.trim() === name,
    ) as HTMLElement;
    await this.click(row.querySelector<HTMLInputElement>('[data-testid="file-check"]') as HTMLInputElement);
  }
}

const entry = (name: string, size = 10): MpqFileEntry => ({ name, size, compressedSize: 5, flags: 0x80000200 });
const FILES = [
  entry('readme.txt'),
  entry('Interface\\Icons\\a.blp'),
  entry('Interface\\Icons\\b.blp'),
  entry('Interface\\Glues\\c.xml'),
  entry('DBFilesClient\\Spell.dbc', MAX_PREVIEW_BYTES + 1),
];
/** A mock that settles asynchronously, like the worker it stands for. */
const later = <A extends unknown[], R>(implementation: (...args: A) => R) =>
  vi.fn((...args: A): Promise<Awaited<R>> => Promise.resolve().then(() => implementation(...args)) as Promise<Awaited<R>>);
const archiveOf = (writable: boolean, files = FILES, path = '/data/patch-4.MPQ'): MpqArchiveInfo => ({
  handle: 1,
  path,
  writable,
  maxFileCount: 1024,
  files,
});

describe('MpqEditorComponent', () => {
  function setup({ isElectron = true }: { isElectron?: boolean } = {}) {
    const archive = signal<MpqArchiveInfo | undefined>(undefined);
    const busy = signal<MpqBusy | undefined>(undefined);
    const unavailable = signal<string | undefined>(undefined);
    const service = {
      archive,
      busy,
      unavailable,
      checkAvailable: vi.fn(() => Promise.resolve()),
      isElectron: () => isElectron,
      open: later((path: string, writable: boolean) => archive.set(archiveOf(writable, FILES, path))),
      create: later((path: string) => archive.set(archiveOf(true, [], path))),
      close: later(() => archive.set(undefined)),
      read: later((_name: string): Uint8Array => new TextEncoder().encode('hello')),
      extract: later((names: string[]): MpqExtractResult => ({ extracted: names.length, failed: [], cancelled: false })),
      existing: later((_names: string[], _destination: string): string[] => []),
      add: later((files: MpqAddEntry[]) => {
        const current = archive() as MpqArchiveInfo;
        archive.set({ ...current, files: [...current.files, ...files.map((file) => entry(file.name))] });
        return { archive: archive() as MpqArchiveInfo, added: files.length, cancelled: false };
      }),
      remove: later((names: string[]) => {
        const current = archive() as MpqArchiveInfo;
        archive.set({ ...current, files: current.files.filter((file) => !names.includes(file.name)) });
      }),
      rename: later((from: string, to: string) => {
        const current = archive() as MpqArchiveInfo;
        archive.set({ ...current, files: current.files.map((file) => (file.name === from ? entry(to.replace(/\//g, '\\')) : file)) });
      }),
      compact: later(() => undefined),
      addListFile: later((_path: string) => undefined),
      scanFolder: later((_folder: string): MpqAddEntry[] => [
        { source: '/mods/dbc/Spell.dbc', name: 'Spell.dbc' },
        { source: '/mods/dbc/sub/x.dbc', name: 'sub\\x.dbc' },
      ]),
      cancel: vi.fn(),
      errorMessage: vi.fn((error: Error) => `translated ${error.message}`),
    };
    const dialog = {
      open: later((_options: unknown): string[] => []),
      save: later((_options: unknown): string | undefined => undefined),
    };
    const toastr = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
    const createObjectURL = vi.fn(() => `blob:${createObjectURL.mock.calls.length}`);
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    TestBed.configureTestingModule({
      imports: [MpqEditorComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MpqEditorService, useValue: service },
        { provide: MpqDialogService, useValue: dialog },
        { provide: ToastrService, useValue: toastr },
      ],
    });
    const answers = { confirm: true, prompt: undefined as string | undefined };
    const merged = new Subject<string>();
    const show = vi.spyOn(TestBed.inject(BsModalService), 'show').mockImplementation(((component: unknown) => {
      if (component === ModalConfirmComponent) {
        return { content: { onClose: of(answers.confirm) } };
      }
      if (component === MpqPromptModalComponent) {
        return { content: { onClose: of(answers.prompt) } };
      }
      return { content: { onMerged: merged } };
    }) as never);
    const instant = vi.spyOn(TestBed.inject(TranslateService), 'instant');

    const fixture = TestBed.createComponent(MpqEditorComponent);
    fixture.detectChanges();
    const page = new MpqEditorPage(fixture);
    return { fixture, page, service, dialog, toastr, show, answers, merged, instant, createObjectURL, revokeObjectURL };
  }

  afterEach(() => vi.unstubAllGlobals());

  async function opened(writable = false) {
    const context = setup();
    context.dialog.open.mockResolvedValueOnce([writable ? '/mods/patch-4.MPQ' : '/data/common.MPQ']);
    await context.page.click(writable ? 'open-writable' : 'open');
    context.dialog.open.mockClear();
    context.show.mockClear();
    return context;
  }

  it('when StormLib cannot load, says why and disables every action', async () => {
    const { page, service } = setup();
    expect(service.checkAvailable).toHaveBeenCalledTimes(1);
    expect(page.has('unavailable')).toBe(false);
    expect(page.el<HTMLButtonElement>('open').disabled).toBe(false);

    service.unavailable.set('The MPQ library cannot be loaded');
    await page.settle();

    expect(page.text('unavailable')).toBe('The MPQ library cannot be loaded');
    for (const id of ['open', 'open-writable', 'new-patch', 'merge']) {
      expect(page.el<HTMLButtonElement>(id).disabled).toBe(true);
    }
  });

  it('in the web build, only says it needs the desktop app', () => {
    const { page, service } = setup({ isElectron: false });
    expect(service.checkAvailable).not.toHaveBeenCalled();

    expect(page.has('desktop-only')).toBe(true);
    expect(page.has('open')).toBe(false);
  });

  it('starts with no archive', () => {
    expect(setup().page.has('no-archive')).toBe(true);
  });

  describe('open', () => {
    it('opens an archive read-only, listing the root folder', async () => {
      const { page, service, dialog, show } = await opened();

      expect(service.open).toHaveBeenCalledWith('/data/common.MPQ', false);
      expect(show).not.toHaveBeenCalled();
      expect(page.text('archive-header')).toContain('common.MPQ');
      expect(page.has('mode-read-only')).toBe(true);
      expect(page.has('read-only-hint')).toBe(true);
      expect(page.has('add-files')).toBe(false);
      expect(page.names()).toEqual(['readme.txt']);
      expect(page.all('tree-row').map((row) => row.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
        'common.MPQ 5',
        'DBFilesClient 1',
        'Interface 3',
      ]);
      expect(page.text('listed-count')).toBe('\\');
      expect(dialog.open).not.toHaveBeenCalled();
    });

    it('asks which file, including the MPQ based formats of other Blizzard games', async () => {
      const { page, dialog, service } = setup();

      await page.click('open');

      expect(dialog.open).toHaveBeenCalledWith({
        title: 'MPQ_EDITOR.OPEN',
        filters: [
          {
            name: 'MPQ',
            extensions: expect.arrayContaining(['mpq', 'MPQ', 'SC2Map', 'sc2map', 'SC2MAP', 'SC2Mod', 'w3x', 'scx', 'StormReplay']),
          },
        ],
        properties: ['openFile'],
      });
      expect(service.open).not.toHaveBeenCalled();
    });

    it('opens for editing only after a warning, a stronger one for a client archive', async () => {
      const { page, service, dialog, show, answers, instant } = setup();

      dialog.open.mockResolvedValue(['/data/patch-4.MPQ']);
      await page.click('open-writable');
      expect(instant).toHaveBeenCalledWith('MPQ_EDITOR.WRITE_WARNING', { name: 'patch-4.MPQ' });
      expect(show).toHaveBeenCalledWith(ModalConfirmComponent, {
        initialState: { title: 'MPQ_EDITOR.WRITE_WARNING_TITLE', content: 'MPQ_EDITOR.WRITE_WARNING' },
        ignoreBackdropClick: true,
        keyboard: false,
      });
      expect(service.open).toHaveBeenCalledWith('/data/patch-4.MPQ', true);
      expect(page.has('mode-writable')).toBe(true);
      expect(page.has('writable-hint')).toBe(true);

      service.open.mockClear();
      answers.confirm = false;
      dialog.open.mockResolvedValue(['/data/common.MPQ']);
      await page.click('open-writable');
      expect(instant).toHaveBeenCalledWith('MPQ_EDITOR.WRITE_WARNING_CLIENT', { name: 'common.MPQ' });
      expect(service.open).not.toHaveBeenCalled();
    });

    it('reports an archive it cannot open', async () => {
      const { page, service, dialog, toastr } = setup();
      dialog.open.mockResolvedValue(['/data/bad.MPQ']);
      service.open.mockRejectedValue(new Error('bad format'));

      await page.click('open');

      expect(toastr.error).toHaveBeenCalledWith('translated bad format', 'MPQ_EDITOR.FAILED.OPEN');
    });

    it('closes the archive', async () => {
      const { page, service } = await opened();

      await page.click('close');

      expect(service.close).toHaveBeenCalled();
      expect(page.has('no-archive')).toBe(true);
    });

    it('reports a failed close, and still resets the view', async () => {
      const { page, service, toastr } = await opened();
      service.close.mockRejectedValue(new Error('gone'));

      await page.click('close');

      expect(toastr.error).toHaveBeenCalledWith('translated gone', 'MPQ_EDITOR.FAILED.CLOSE');
    });
  });

  describe('new patch', () => {
    it('creates the patch named in the save dialog', async () => {
      const { page, service, dialog, toastr } = setup();
      dialog.save.mockResolvedValue('/mods/patch-4.MPQ');

      await page.click('new-patch');

      expect(dialog.save).toHaveBeenCalledWith({
        title: 'MPQ_EDITOR.NEW_PATCH',
        defaultPath: 'patch-4.MPQ',
        filters: [{ name: 'MPQ', extensions: ['mpq', 'MPQ'] }],
      });
      expect(service.create).toHaveBeenCalledWith('/mods/patch-4.MPQ');
      expect(toastr.success).toHaveBeenCalledWith('MPQ_EDITOR.CREATED');
      expect(page.has('mode-writable')).toBe(true);
      expect(page.has('no-files')).toBe(true);
    });

    it('does nothing when the save dialog is cancelled, and reports a failure', async () => {
      const { page, service, dialog, toastr } = setup();

      await page.click('new-patch');
      expect(service.create).not.toHaveBeenCalled();

      dialog.save.mockResolvedValue('/mods/patch-4.MPQ');
      service.create.mockRejectedValue(new Error('exists'));
      await page.click('new-patch');
      expect(toastr.error).toHaveBeenCalledWith('translated exists', 'MPQ_EDITOR.FAILED.CREATE');
    });
  });

  describe('browsing', () => {
    it('opens folders from the tree and expands or collapses them', async () => {
      const { page } = await opened();

      await page.openTreeFolder('Interface');
      expect(page.text('listed-count')).toBe('Interface\\');
      expect(page.names()).toEqual([]);
      expect(page.all('tree-folder').map((folder) => folder.textContent?.trim())).toEqual([
        'common.MPQ',
        'DBFilesClient',
        'Interface',
        'Glues',
        'Icons',
      ]);

      await page.openTreeFolder('Icons');
      expect(page.names()).toEqual(['a.blp', 'b.blp']);

      await page.click(page.all('tree-toggle')[1]);
      expect(page.all('tree-folder').map((folder) => folder.textContent?.trim())).toEqual(['common.MPQ', 'DBFilesClient', 'Interface']);
      await page.click(page.all('tree-toggle')[1]);
      expect(page.all('tree-folder')).toHaveLength(5);
    });

    it('goes back to the root when the open folder disappears', async () => {
      const { page, service } = await opened();
      await page.openTreeFolder('DBFilesClient');

      service.archive.set(archiveOf(false, [entry('readme.txt')]));
      await page.settle();

      expect(page.text('listed-count')).toBe('\\');
      expect(page.names()).toEqual(['readme.txt']);
    });

    it('searches the whole archive, showing full paths, until a folder is opened', async () => {
      const { page } = await opened();

      await page.search('*.blp');
      expect(page.names()).toEqual(['Interface\\Icons\\a.blp', 'Interface\\Icons\\b.blp']);
      expect(page.text('listed-count')).toBe('MPQ_EDITOR.MATCHES');
      expect(page.query('.tree-row.active', false)).toBeFalsy();

      await page.openTreeFolder('DBFilesClient');
      expect(page.el<HTMLInputElement>('search').value).toBe('');
      expect(page.names()).toEqual(['Spell.dbc']);
    });

    it('checks files, all listed files, and unchecks them', async () => {
      const { page } = await opened();
      await page.search('Interface');

      await page.check('Interface\\Icons\\a.blp');
      expect(page.text('extract')).toBe('MPQ_EDITOR.EXTRACT');
      expect(page.has('clear-selection')).toBe(true);
      await page.check('Interface\\Icons\\a.blp');
      expect(page.has('clear-selection')).toBe(false);

      await page.click('check-all');
      expect(page.all<HTMLInputElement>('file-check').every((check) => check.checked)).toBe(true);
      await page.click('check-all');
      expect(page.all<HTMLInputElement>('file-check').some((check) => check.checked)).toBe(false);

      await page.click('check-all');
      await page.click('clear-selection');
      expect(page.has('clear-selection')).toBe(false);
    });
  });

  describe('preview', () => {
    it('shows the start of a text file', async () => {
      const { page, service } = await opened();

      await page.focusFile('readme.txt');

      expect(service.read).toHaveBeenCalledWith('readme.txt');
      expect(page.text('preview-text')).toBe('hello');
      expect(page.has('preview-truncated')).toBe(false);
    });

    it('says when a long text is cut', async () => {
      const { page, service } = await opened();
      service.read.mockResolvedValue(new TextEncoder().encode('x'.repeat(MAX_PREVIEW_CHARS + 1)));

      await page.focusFile('readme.txt');

      expect(page.el('preview-text').textContent).toHaveLength(MAX_PREVIEW_CHARS);
      expect(page.has('preview-truncated')).toBe(true);
    });

    it('shows a BLP texture as an image', async () => {
      const { page, service } = await opened();
      service.read.mockResolvedValue(encodeBlp({ width: 4, height: 2, data: new Uint8Array(32).fill(255) }, { version: 2 }));
      await page.search('a.blp');

      await page.focusFile('Interface\\Icons\\a.blp');

      expect(page.el<HTMLImageElement>('preview-image').src).toBe('blob:1');
      expect(page.text('preview')).toContain('4×2');
    });

    it('shows no panel for a file it cannot preview, and only a note for a file too big', async () => {
      const { page, service } = await opened();
      service.archive.set(archiveOf(false, [entry('big.txt', MAX_PREVIEW_BYTES + 1), entry('Spell.dbc')]));
      await page.settle();

      await page.focusFile('big.txt');
      expect(page.text('preview-too-big')).toBe('MPQ_EDITOR.PREVIEW_TOO_BIG');
      expect(page.has('preview')).toBe(false);

      await page.focusFile('Spell.dbc');
      expect(page.has('preview-too-big')).toBe(false);
      expect(page.has('preview')).toBe(false);
      expect(page.has('preview-splitter')).toBe(false);
      expect(service.read).not.toHaveBeenCalled();
    });

    it('plays audio files', async () => {
      const { page, service, createObjectURL } = await opened();
      service.archive.set(archiveOf(false, [entry('Sound\\a.WAV'), entry('Sound\\b.mp3')]));
      await page.settle();
      await page.search('sound');

      await page.focusFile('Sound\\a.WAV');
      expect(page.el<HTMLAudioElement>('preview-audio').src).toBe('blob:1');
      expect((createObjectURL.mock.calls[0] as unknown as [Blob])[0].type).toBe('audio/wav');

      await page.focusFile('Sound\\b.mp3');
      expect((createObjectURL.mock.calls[1] as unknown as [Blob])[0].type).toBe('audio/mpeg');
    });

    it('splits the side column with the preview, where the splitter is dragged to', async () => {
      const { page } = await opened();
      await page.focusFile('readme.txt');
      const column = page.query<HTMLElement>('.side-column');
      vi.spyOn(column, 'getBoundingClientRect').mockReturnValue({ bottom: 1000, height: 800 } as DOMRect);
      const panel = () => page.el('preview').style.flexBasis;
      const drag = async (clientY: number) => {
        document.dispatchEvent(new MouseEvent('mousemove', { clientY }));
        await page.settle();
      };
      expect(panel()).toBe('50%');

      page.el('preview-splitter').dispatchEvent(new MouseEvent('mousedown', { cancelable: true }));
      await drag(800);
      expect(panel()).toBe('25%');
      await drag(0);
      expect(panel()).toBe('85%');
      await drag(990);
      expect(panel()).toBe('15%');

      document.dispatchEvent(new MouseEvent('mouseup'));
      await drag(600);
      expect(panel()).toBe('15%');
    });

    it('shows a read error', async () => {
      const { page, service } = await opened();
      service.read.mockRejectedValue(new Error('corrupt'));

      await page.focusFile('readme.txt');

      expect(page.text('preview-error')).toBe('translated corrupt');
    });

    it('keeps only the preview of the last focused file, freeing image URLs', async () => {
      const { page, service, revokeObjectURL } = await opened();
      await page.search('.');
      const blp = encodeBlp({ width: 2, height: 2, data: new Uint8Array(16) }, { version: 2 });
      let resolveFirst!: (bytes: Uint8Array) => void;
      service.read.mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)));
      service.read.mockResolvedValueOnce(blp);

      const first = page.all('file-row')[2]; // Interface\Icons\a.blp
      first.click();
      await page.focusFile('Interface\\Icons\\b.blp');
      resolveFirst(blp);
      await page.settle();

      expect(page.text('preview')).toContain('Interface\\Icons\\b.blp');
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:2');

      await page.focusFile('readme.txt');
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:1');

      service.read.mockResolvedValueOnce(blp);
      await page.focusFile('Interface\\Icons\\a.blp');
      page.fixture.destroy();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:3');
    });

    it('frees the image URL of a preview that finishes loading after the editor is closed', async () => {
      const { page, service, revokeObjectURL } = await opened();
      await page.search('.');
      let resolveRead!: (bytes: Uint8Array) => void;
      service.read.mockImplementationOnce(() => new Promise((resolve) => (resolveRead = resolve)));

      page.all('file-row')[2].click(); // Interface\Icons\a.blp
      page.fixture.destroy();
      resolveRead(encodeBlp({ width: 2, height: 2, data: new Uint8Array(16) }, { version: 2 }));
      await new Promise((resolve) => setTimeout(resolve));

      expect(revokeObjectURL).toHaveBeenCalledWith('blob:1');
    });

    it('drops a late text preview of a file no longer focused', async () => {
      const { page, service } = await opened();
      await page.search('.');
      let resolveFirst!: (bytes: Uint8Array) => void;
      service.read.mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)));

      page.all('file-row')[3].click(); // readme.txt
      await page.focusFile('Interface\\Glues\\c.xml');
      resolveFirst(new TextEncoder().encode('late'));
      await page.settle();

      expect(page.text('preview-text')).toBe('hello');
    });
  });

  describe('extract', () => {
    it('extracts the checked files, else the focused one, to the chosen folder', async () => {
      const { page, service, dialog, toastr } = await opened();
      expect(page.el<HTMLButtonElement>('extract').disabled).toBe(true);
      dialog.open.mockResolvedValue(['/out']);

      await page.focusFile('readme.txt');
      await page.click('extract');
      expect(dialog.open).toHaveBeenCalledWith({ title: 'MPQ_EDITOR.EXTRACT_TO', properties: ['openDirectory', 'createDirectory'] });
      expect(service.extract).toHaveBeenLastCalledWith(['readme.txt'], '/out');
      expect(toastr.success).toHaveBeenCalledWith('MPQ_EDITOR.EXTRACTED');

      await page.search('blp');
      await page.check('Interface\\Icons\\b.blp');
      await page.click('extract');
      expect(service.extract).toHaveBeenLastCalledWith(['Interface\\Icons\\b.blp'], '/out');
    });

    it('extracts the open folder with its subfolders, or every search match', async () => {
      const { page, service, dialog } = await opened();
      dialog.open.mockResolvedValue(['/out']);

      await page.openTreeFolder('Interface');
      await page.click('extract-listed');
      expect(service.extract).toHaveBeenLastCalledWith(
        ['Interface\\Glues\\c.xml', 'Interface\\Icons\\a.blp', 'Interface\\Icons\\b.blp'],
        '/out',
      );

      await page.search('.xml');
      expect(page.text('extract-listed')).toBe('MPQ_EDITOR.EXTRACT_MATCHES');
      await page.click('extract-listed');
      expect(service.extract).toHaveBeenLastCalledWith(['Interface\\Glues\\c.xml'], '/out');
    });

    it('asks before replacing files already in the folder', async () => {
      const { page, service, dialog, answers, instant, show } = await opened();
      dialog.open.mockResolvedValue(['/out']);
      await page.focusFile('readme.txt');
      service.existing.mockResolvedValue(['readme.txt']);
      answers.confirm = false;

      await page.click('extract');
      expect(service.existing).toHaveBeenCalledWith(['readme.txt'], '/out');
      expect(show).toHaveBeenCalledWith(ModalConfirmComponent, expect.anything());
      expect(instant).toHaveBeenCalledWith('MPQ_EDITOR.OVERWRITE_CONTENT', { count: 1, destination: '/out', names: 'readme.txt' });
      expect(service.extract).not.toHaveBeenCalled();

      answers.confirm = true;
      await page.click('extract');
      expect(service.extract).toHaveBeenCalledWith(['readme.txt'], '/out');
    });

    it('reports partial, cancelled and failed extractions, and does nothing without a folder', async () => {
      const { page, service, dialog, toastr, instant } = await opened();
      await page.focusFile('readme.txt');

      await page.click('extract');
      expect(service.extract).not.toHaveBeenCalled();

      dialog.open.mockResolvedValue(['/out']);
      service.extract.mockResolvedValueOnce({ extracted: 0, failed: ['readme.txt'], cancelled: false });
      await page.click('extract');
      expect(toastr.warning).toHaveBeenCalledWith('MPQ_EDITOR.EXTRACT_PARTIAL');
      expect(instant).toHaveBeenCalledWith('MPQ_EDITOR.EXTRACT_PARTIAL', { count: 0, total: 1, destination: '/out', names: 'readme.txt' });

      service.extract.mockResolvedValueOnce({ extracted: 0, failed: [], cancelled: true });
      await page.click('extract');
      expect(toastr.info).toHaveBeenCalledWith('MPQ_EDITOR.EXTRACT_CANCELLED');

      service.extract.mockRejectedValueOnce(new Error('denied'));
      await page.click('extract');
      expect(toastr.error).toHaveBeenCalledWith('translated denied', 'MPQ_EDITOR.FAILED.EXTRACT');
    });
  });

  describe('editing', () => {
    it('adds files into the folder named in the prompt, prefilled with the open folder', async () => {
      const { page, service, dialog, show, answers, toastr } = await opened(true);
      await page.openTreeFolder('Interface');
      dialog.open.mockResolvedValue(['/mods/new.blp', 'C:\\mods\\other.blp']);
      answers.prompt = 'Interface/Icons/';

      await page.click('add-files');

      expect(show).toHaveBeenCalledWith(
        MpqPromptModalComponent,
        expect.objectContaining({ initialState: expect.objectContaining({ value: 'Interface', allowEmpty: true }) }),
      );
      expect(service.add).toHaveBeenCalledWith([
        { source: '/mods/new.blp', name: 'Interface\\Icons\\new.blp' },
        { source: 'C:\\mods\\other.blp', name: 'Interface\\Icons\\other.blp' },
      ]);
      expect(toastr.success).toHaveBeenCalledWith('MPQ_EDITOR.ADDED');
      // opens the folder the files went to, expanding its parents
      expect(page.text('listed-count')).toBe('Interface\\Icons\\');
      expect(page.names()).toEqual(['a.blp', 'b.blp', 'new.blp', 'other.blp']);
      expect(page.query('.tree-row.active').textContent).toContain('Icons');
    });

    it('adds at the root when the folder is left empty, and stops when cancelled', async () => {
      const { page, service, dialog, answers } = await opened(true);

      await page.click('add-files');
      expect(service.add).not.toHaveBeenCalled();

      dialog.open.mockResolvedValue(['/mods/new.txt']);
      await page.click('add-files');
      expect(service.add).not.toHaveBeenCalled();

      answers.prompt = '';
      await page.click('add-files');
      expect(service.add).toHaveBeenCalledWith([{ source: '/mods/new.txt', name: 'new.txt' }]);
      expect(page.text('listed-count')).toBe('\\');
    });

    it('asks before replacing files, listing a few of them', async () => {
      const { page, service, dialog, answers, instant } = await opened(true);
      dialog.open.mockResolvedValue(['/mods/README.TXT']);
      answers.prompt = '';
      answers.confirm = false;

      await page.click('add-files');
      expect(instant).toHaveBeenCalledWith('MPQ_EDITOR.REPLACE_CONTENT', { count: 1, names: 'README.TXT' });
      expect(service.add).not.toHaveBeenCalled();

      answers.confirm = true;
      await page.click('add-files');
      expect(service.add).toHaveBeenCalled();
    });

    it('prefills the root when the open folder has disappeared', async () => {
      const { page, service, dialog, show } = await opened(true);
      await page.openTreeFolder('DBFilesClient');
      service.archive.set(archiveOf(true, [entry('readme.txt')]));
      await page.settle();
      dialog.open.mockResolvedValue(['/mods/new.txt']);

      await page.click('add-files');

      expect(show).toHaveBeenCalledWith(
        MpqPromptModalComponent,
        expect.objectContaining({ initialState: expect.objectContaining({ value: '' }) }),
      );
    });

    it('reloads the preview of the focused file when it is replaced, and only then', async () => {
      const { page, service, dialog, answers } = await opened(true);
      service.add.mockImplementation((files: MpqAddEntry[]) =>
        Promise.resolve({ archive: service.archive() as MpqArchiveInfo, added: files.length, cancelled: false }),
      );
      answers.prompt = '';
      await page.focusFile('readme.txt');
      expect(page.text('preview-text')).toBe('hello');

      dialog.open.mockResolvedValue(['/mods/other.txt']);
      await page.click('add-files');
      expect(service.read).toHaveBeenCalledTimes(1);

      service.read.mockResolvedValueOnce(new TextEncoder().encode('new'));
      dialog.open.mockResolvedValue(['/mods/README.TXT']);
      await page.click('add-files');
      expect(service.read).toHaveBeenCalledTimes(2);
      expect(page.text('preview-text')).toBe('new');
    });

    it('reports a stopped or failed add', async () => {
      const { page, service, dialog, answers, toastr } = await opened(true);
      dialog.open.mockResolvedValue(['/mods/new.txt']);
      answers.prompt = '';

      service.add.mockResolvedValueOnce({ archive: archiveOf(true), added: 0, cancelled: true });
      await page.click('add-files');
      expect(toastr.info).toHaveBeenCalledWith('MPQ_EDITOR.ADD_CANCELLED');

      service.add.mockRejectedValueOnce(new Error('full'));
      await page.click('add-files');
      expect(toastr.error).toHaveBeenCalledWith('translated full', 'MPQ_EDITOR.FAILED.ADD');
    });

    it('adds a folder under the prompted path', async () => {
      const { page, service, dialog, answers, show, toastr } = await opened(true);

      await page.click('add-folder');
      expect(service.scanFolder).not.toHaveBeenCalled();

      dialog.open.mockResolvedValue(['/mods/DBFilesClient']);
      await page.click('add-folder');
      expect(show).toHaveBeenLastCalledWith(
        MpqPromptModalComponent,
        expect.objectContaining({ initialState: expect.objectContaining({ value: 'DBFilesClient' }) }),
      );
      expect(service.scanFolder).not.toHaveBeenCalled();

      answers.prompt = 'DBFilesClient';
      await page.click('add-folder');
      expect(service.scanFolder).toHaveBeenCalledWith('/mods/DBFilesClient');
      expect(service.add).toHaveBeenCalledWith([
        { source: '/mods/dbc/Spell.dbc', name: 'DBFilesClient\\Spell.dbc' },
        { source: '/mods/dbc/sub/x.dbc', name: 'DBFilesClient\\sub\\x.dbc' },
      ]);

      service.scanFolder.mockResolvedValueOnce([]);
      await page.click('add-folder');
      expect(toastr.info).toHaveBeenCalledWith('MPQ_EDITOR.FOLDER_EMPTY');

      service.scanFolder.mockRejectedValueOnce(new Error('no access'));
      await page.click('add-folder');
      expect(toastr.error).toHaveBeenCalledWith('translated no access', 'MPQ_EDITOR.FAILED.ADD');
    });

    it('renames the focused file', async () => {
      const { page, service, answers, show } = await opened(true);
      expect(page.el<HTMLButtonElement>('rename').disabled).toBe(true);
      await page.focusFile('readme.txt');

      await page.click('rename');
      expect(show).toHaveBeenCalledWith(
        MpqPromptModalComponent,
        expect.objectContaining({ initialState: expect.objectContaining({ value: 'readme.txt' }) }),
      );
      expect(service.rename).not.toHaveBeenCalled();

      answers.prompt = 'readme.txt';
      await page.click('rename');
      expect(service.rename).not.toHaveBeenCalled();

      answers.prompt = 'docs/readme.txt';
      await page.click('rename');
      expect(service.rename).toHaveBeenCalledWith('readme.txt', 'docs/readme.txt');
      expect(page.all('file-row')).toHaveLength(0);
      expect(page.el<HTMLButtonElement>('rename').disabled).toBe(false);
    });

    it('reports a failed rename', async () => {
      const { page, service, answers, toastr } = await opened(true);
      await page.focusFile('readme.txt');
      answers.prompt = 'b.txt';
      service.rename.mockRejectedValue(new Error('exists'));

      await page.click('rename');

      expect(toastr.error).toHaveBeenCalledWith('translated exists', 'MPQ_EDITOR.FAILED.RENAME');
    });

    it('removes the checked files after confirming, forgetting them', async () => {
      const { page, service, answers, toastr, instant } = await opened(true);
      await page.search('blp');
      await page.focusFile('Interface\\Icons\\a.blp');
      await page.check('Interface\\Icons\\a.blp');
      await page.check('Interface\\Icons\\b.blp');

      answers.confirm = false;
      await page.click('remove');
      expect(service.remove).not.toHaveBeenCalled();

      answers.confirm = true;
      await page.click('remove');
      expect(instant).toHaveBeenCalledWith('MPQ_EDITOR.REMOVE_CONTENT', {
        count: 2,
        names: 'Interface\\Icons\\a.blp, Interface\\Icons\\b.blp',
      });
      expect(service.remove).toHaveBeenCalledWith(['Interface\\Icons\\a.blp', 'Interface\\Icons\\b.blp']);
      expect(toastr.success).toHaveBeenCalledWith('MPQ_EDITOR.REMOVED');
      expect(page.has('clear-selection')).toBe(false);
      expect(page.has('preview')).toBe(false);
      expect(page.el<HTMLButtonElement>('remove').disabled).toBe(true);
    });

    it('lists at most five names in a confirmation', async () => {
      const files = Array.from({ length: 7 }, (_, i) => entry(`f${i}.txt`));
      const { page, service, instant } = await opened(true);
      service.archive.set(archiveOf(true, files));
      await page.settle();

      await page.click('check-all');
      await page.click('remove');

      expect(instant).toHaveBeenCalledWith('MPQ_EDITOR.AND_MORE', { names: 'f0.txt, f1.txt, f2.txt, f3.txt, f4.txt', count: 2 });
    });

    it('reports a failed remove', async () => {
      const { page, service, toastr } = await opened(true);
      await page.focusFile('readme.txt');
      service.remove.mockRejectedValue(new Error('denied'));

      await page.click('remove');

      expect(toastr.error).toHaveBeenCalledWith('translated denied', 'MPQ_EDITOR.FAILED.REMOVE');
      expect(page.has('preview')).toBe(true);
    });

    it('compacts', async () => {
      const { page, service, toastr } = await opened(true);

      await page.click('compact');

      expect(service.compact).toHaveBeenCalled();
      expect(toastr.success).toHaveBeenCalledWith('MPQ_EDITOR.COMPACTED');
    });
  });

  it('loads an external listfile', async () => {
    const { page, service, dialog, toastr } = await opened();

    await page.click('load-listfile');
    expect(service.addListFile).not.toHaveBeenCalled();

    dialog.open.mockResolvedValue(['/lists/listfile.txt']);
    await page.click('load-listfile');
    expect(service.addListFile).toHaveBeenCalledWith('/lists/listfile.txt');

    service.addListFile.mockRejectedValue(new Error('unreadable'));
    await page.click('load-listfile');
    expect(toastr.error).toHaveBeenCalledWith('translated unreadable', 'MPQ_EDITOR.FAILED.LISTFILE');
  });

  it('opens the merge dialog, then the merged archive read-only', async () => {
    const { page, service, show, merged } = setup();

    await page.click('merge');
    expect(show).toHaveBeenCalledWith(MpqMergeModalComponent, { class: 'modal-xl', ignoreBackdropClick: true, keyboard: false });

    merged.next('/out/merged.MPQ');
    await page.settle();
    expect(service.open).toHaveBeenCalledWith('/out/merged.MPQ', false);
  });

  it('shows the running operation with its progress, and cancels it', async () => {
    const { page, service } = await opened();

    service.busy.set({ label: 'MPQ_EDITOR.BUSY.EXTRACTING', abort: new AbortController(), progress: { done: 3, total: 4, name: 'a.txt' } });
    await page.settle();
    expect(page.text('busy')).toContain('3 / 4');
    expect(page.el('busy').querySelector<HTMLElement>('.progress-bar')?.style.width).toBe('75%');
    expect(page.el<HTMLButtonElement>('open').disabled).toBe(true);
    await page.click('cancel');
    expect(service.cancel).toHaveBeenCalled();

    service.busy.set({ label: 'MPQ_EDITOR.BUSY.OPENING', progress: { done: 0, total: 0, name: '' } });
    await page.settle();
    expect(page.el('busy').querySelector<HTMLElement>('.progress-bar')?.style.width).toBe('0%');

    service.busy.set({ label: 'MPQ_EDITOR.BUSY.OPENING' });
    service.archive.set(undefined);
    await page.settle();
    expect(page.el('busy').querySelector<HTMLElement>('.progress-bar')?.style.width).toBe('100%');
    expect(page.has('cancel')).toBe(false);
    expect(page.has('no-archive')).toBe(false);
  });
});
