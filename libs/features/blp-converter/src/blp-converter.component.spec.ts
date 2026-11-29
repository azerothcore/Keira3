import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';
import { BlpBatchModalComponent } from './blp-batch-modal/blp-batch-modal.component';
import { BlpCodecService } from './blp-codec.service';
import { BlpConverterService } from './blp-converter.service';
import { BlpConverterComponent } from './blp-converter.component';

class BlpConverterPage extends PageObject<BlpConverterComponent> {
  byTestId<T extends HTMLElement>(id: string, assert = true): T {
    return this.query<T>(`[data-testid="${id}"]`, assert);
  }
  text(id: string): string {
    return this.byTestId(id).textContent?.trim() ?? '';
  }
  has(id: string): boolean {
    return !!this.byTestId(id, false);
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
  async change(id: string, value: string): Promise<void> {
    this.setInputValue(this.byTestId<HTMLInputElement>(id), value);
    await this.settle();
  }
  async drop(dataTransfer: Partial<DataTransfer> | null): Promise<void> {
    const event = new Event('drop', { cancelable: true }) as DragEvent;
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
    this.byTestId('drop-zone').dispatchEvent(event);
    await this.settle();
    await this.settle();
  }
  async pick(id: 'file-input' | 'folder-input', files: File[] | null): Promise<void> {
    const input = this.byTestId<HTMLInputElement>(id);
    Object.defineProperty(input, 'files', { value: files, configurable: true });
    input.dispatchEvent(new Event('change'));
    await this.settle();
    await this.settle();
  }
}

describe('BlpConverterComponent', () => {
  const blpImage = {
    version: 2,
    encoding: 'palette',
    alphaBits: 8,
    width: 64,
    height: 32,
    mipCount: 2,
    mipmaps: [
      { width: 64, height: 32, data: new Uint8Array(1) },
      { width: 32, height: 16, data: new Uint8Array(1) },
    ],
  };
  const scan = { folder: '/data/icons', blpFiles: [{ path: '/data/icons/a.blp', relativePath: 'a.blp', size: 1 }], imageFiles: [] };

  const fileOf = (name: string, content = 'x') => new File([content], name);
  /** A file whose read the test settles, to load another selection meanwhile. */
  function pendingFile(name: string) {
    const file = fileOf(name);
    let resolve!: (bytes: ArrayBuffer) => void;
    let reject!: (error: Error) => void;
    const read = new Promise<ArrayBuffer>((res, rej) => ((resolve = res), (reject = rej)));
    Object.defineProperty(file, 'arrayBuffer', { value: () => read });
    return { file, resolve, reject };
  }
  const dropFolder = (page: BlpConverterPage, name: string) =>
    page.drop({ files: [fileOf(name, '')] as unknown as FileList, items: [] as unknown as DataTransferItemList });

  function setup({ isElectron = true } = {}) {
    const converter = {
      isElectron: vi.fn(() => isElectron),
      getPath: vi.fn((file: File) => (isElectron ? `/data/${file.name}` : '')),
      isDirectory: vi.fn(() => Promise.resolve(false)),
      isRootFolder: vi.fn((_folder: string) => false),
      scanFolder: vi.fn((_folder: string, onProgress: (n: number) => void) => {
        onProgress(1);
        return Promise.resolve(scan);
      }),
      siblingPath: vi.fn((_path: string, name: string) => `/data/${name}`),
      existingFiles: vi.fn((_path: string, _mipCount?: number) => Promise.resolve([] as string[])),
      writeFiles: vi.fn(() => Promise.resolve()),
      readExternalMips: vi.fn(),
      download: vi.fn(),
    };
    const codec = {
      readInfo: vi.fn(() => ({ version: 2, mipCount: 2 })),
      decode: vi.fn((_bytes: Uint8Array, _externalMips?: unknown): unknown => blpImage),
      decodeImage: vi.fn(() => ({ width: 64, height: 64, data: new Uint8Array(1) })),
      isPowerOfTwo: vi.fn((w: number, h: number) => w === 64 && h === 64),
      encodePng: vi.fn(() => new Uint8Array([1])),
      toPng: vi.fn(() => new Uint8Array([2])),
      toJpeg: vi.fn(() => new Uint8Array([3])),
      imageToBlp: vi.fn(() => ({ blp: new Uint8Array([4]), externalMips: [] as Uint8Array[] })),
      errorMessage: vi.fn((e: Error) => e.message),
    };
    const toastr = { success: vi.fn(), error: vi.fn() };
    const createObjectURL = vi.fn(() => `blob:${createObjectURL.mock.calls.length}`);
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    TestBed.configureTestingModule({
      imports: [BlpConverterComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        { provide: BlpConverterService, useValue: converter },
        { provide: BlpCodecService, useValue: codec },
        { provide: ToastrService, useValue: toastr },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      BLP_CONVERTER: {
        UNSUPPORTED_FILE: 'unsupported {{name}}',
        BLP0_MISSING_FIRST_MIP: 'no {{file}} next to {{name}}',
        BLP0_MISSING_FIRST_MIP_WEB: 'pick {{file}} with {{name}}',
        BLP0_MISSING_MIPS: 'missing mips {{files}}',
        MIP_MISSING: '(missing)',
        SAVED_BLP0: 'saved {{path}} + {{count}}',
        OVERWRITE_CONTENT: 'replace {{path}}?',
        OVERWRITE_CONTENT_MANY: 'replace {{names}} in {{folder}}?',
        OUTPUT_NAME_INVALID: 'bad name',
        VERSIONS: { BLP0: 'WC3 beta', BLP1: 'WC3', BLP2: 'WoW' },
        LOAD_ERROR: 'cannot read {{name}}: {{error}}',
        SCANNING: 'scanning {{count}}',
        NO_FILES: 'no files in {{folder}}',
        NO_FILES_PICKED: 'no files picked',
        ROOT_FOLDER: 'root {{folder}}',
        SAVED: 'saved {{path}}',
        SAVE_ERROR: 'save error {{error}}',
        NOT_POWER_OF_TWO: 'npot {{width}}x{{height}}',
        FOLDER_DESKTOP_ONLY: 'desktop only',
      },
    });
    translate.use('en');
    const modalService = TestBed.inject(BsModalService);
    const show = vi.spyOn(modalService, 'show').mockReturnValue({ content: { onClose: of(true) } } as never);

    const fixture = TestBed.createComponent(BlpConverterComponent);
    fixture.detectChanges();
    return {
      fixture,
      component: fixture.componentInstance,
      page: new BlpConverterPage(fixture),
      converter,
      codec,
      toastr,
      show,
      revokeObjectURL,
    };
  }

  afterEach(() => vi.unstubAllGlobals());

  describe('drop zone', () => {
    it('highlights while dragging', async () => {
      const { page } = setup();
      const dragOver = new Event('dragover', { cancelable: true });
      page.byTestId('drop-zone').dispatchEvent(dragOver);
      await page.settle();
      expect(dragOver.defaultPrevented).toBe(true);
      expect(page.byTestId('drop-zone').classList).toContain('drag-over');

      page.byTestId('drop-zone').dispatchEvent(new Event('dragleave'));
      await page.settle();
      expect(page.byTestId('drop-zone').classList).not.toContain('drag-over');
    });

    it('ignores drops without files', async () => {
      const { page, codec } = setup();
      await page.drop(null);
      await page.drop({ files: [] as unknown as FileList });
      expect(codec.decode).not.toHaveBeenCalled();
    });

    it('opens a dropped file', async () => {
      const { page, codec } = setup();
      await page.drop({ files: [fileOf('icon.blp')] as unknown as FileList, items: [] as unknown as DataTransferItemList });
      expect(codec.decode).toHaveBeenCalledWith(new Uint8Array([120]), undefined);
      expect(page.has('blp-view')).toBe(true);
    });

    it('opens a dropped folder in Electron', async () => {
      const { page, converter, show } = setup();
      converter.isDirectory.mockResolvedValue(true);

      await page.drop({ files: [fileOf('icons', '')] as unknown as FileList });

      expect(converter.isDirectory).toHaveBeenCalledWith('/data/icons');
      expect(converter.scanFolder).toHaveBeenCalledWith('/data/icons', expect.any(Function));
      expect(show).toHaveBeenCalledWith(BlpBatchModalComponent, {
        initialState: { scan },
        class: 'modal-lg',
        ignoreBackdropClick: true,
        keyboard: false,
      });
    });

    it('says folders are desktop only in the web build', async () => {
      const { page, codec } = setup({ isElectron: false });
      expect(page.has('choose-folder')).toBe(false);

      await page.drop({
        files: [fileOf('icons', '')] as unknown as FileList,
        items: [{ webkitGetAsEntry: () => ({ isDirectory: true }) }] as unknown as DataTransferItemList,
      });

      expect(page.text('info')).toBe('desktop only');
      expect(codec.decode).not.toHaveBeenCalled();
    });

    it('opens a dropped file in the web build', async () => {
      const { page, codec } = setup({ isElectron: false });
      await page.drop({ files: [fileOf('icon.blp')] as unknown as FileList, items: [{ webkitGetAsEntry: () => null }] as never });
      expect(codec.decode).toHaveBeenCalled();
    });
  });

  describe('pickers', () => {
    it('opens the picked file and clears the input', async () => {
      const { page, codec } = setup();
      const click = vi.spyOn(page.byTestId<HTMLInputElement>('file-input'), 'click').mockImplementation(() => undefined);
      await page.click('choose-file');
      expect(click).toHaveBeenCalled();

      await page.pick('file-input', [fileOf('a.png')]);
      expect(codec.decodeImage).toHaveBeenCalledWith(expect.any(Uint8Array), 'image/png');

      await page.pick('file-input', []);
      await page.pick('file-input', null);
      expect(codec.decodeImage).toHaveBeenCalledTimes(1);
    });

    it('derives the folder path from the first file of a picked folder', async () => {
      const { page, converter } = setup();
      const click = vi.spyOn(page.byTestId<HTMLInputElement>('folder-input'), 'click').mockImplementation(() => undefined);
      await page.click('choose-folder');
      expect(click).toHaveBeenCalled();

      const file = fileOf('a.blp');
      Object.defineProperty(file, 'webkitRelativePath', { value: 'icons/sub/a.blp' });
      converter.getPath.mockReturnValue('/data/icons/sub/a.blp');
      await page.pick('folder-input', [file]);
      expect(converter.scanFolder).toHaveBeenCalledWith('/data/icons', expect.any(Function));

      await page.pick('folder-input', []);
      await page.settle();
      expect(converter.scanFolder).toHaveBeenCalledTimes(1);
      expect(page.text('info')).toBe('no files picked');
    });
  });

  describe('folder', () => {
    it('shows the scan progress, then a message when the folder has no files', async () => {
      const { page, converter, show } = setup();
      converter.isDirectory.mockResolvedValue(true);
      let finish!: (value: unknown) => void;
      converter.scanFolder.mockImplementation((async (_folder: string, onProgress: (n: number) => void) => {
        onProgress(3);
        await new Promise((resolve) => (finish = resolve));
        return { folder: '/data/empty', blpFiles: [], imageFiles: [] };
      }) as never);

      await dropFolder(page, 'empty');
      expect(page.text('scanning')).toBe('scanning 3');

      finish(undefined);
      await new Promise((resolve) => setTimeout(resolve));
      await page.settle();
      expect(page.has('scanning')).toBe(false);
      expect(page.text('info')).toBe('no files in /data/empty');
      expect(show).not.toHaveBeenCalled();
    });

    it('refuses a file system root, which has no folder next to it for the output', async () => {
      const { page, converter } = setup();
      converter.isDirectory.mockResolvedValue(true);
      converter.getPath.mockReturnValue('/');
      converter.isRootFolder.mockReturnValue(true);
      await dropFolder(page, '');
      expect(page.text('error')).toBe('root /');
      expect(converter.scanFolder).not.toHaveBeenCalled();
    });

    it('shows an error when the folder cannot be read', async () => {
      const { page, converter } = setup();
      converter.isDirectory.mockResolvedValue(true);
      converter.scanFolder.mockRejectedValue(new Error('EACCES'));
      await dropFolder(page, 'root');
      expect(page.text('error')).toBe('cannot read /data/root: EACCES');
    });

    function pendingScan(converter: ReturnType<typeof setup>['converter']) {
      converter.isDirectory.mockResolvedValue(true);
      const scanned: { report: (n: number) => void; finish: (value: unknown) => void; fail: (error: Error) => void } = {} as never;
      converter.scanFolder.mockImplementation(
        ((_folder: string, onProgress: (n: number) => void) =>
          new Promise((resolve, reject) => Object.assign(scanned, { report: onProgress, finish: resolve, fail: reject }))) as never,
      );
      return scanned;
    }

    it('drops the result of a scan when another file is picked meanwhile', async () => {
      const { page, converter, show } = setup();
      const scanned = pendingScan(converter);

      await dropFolder(page, 'icons');
      await page.pick('file-input', [fileOf('art.png')]);
      expect(page.has('scanning')).toBe(false);
      scanned.report(5);
      scanned.finish(scan);
      await page.settle();

      expect(show).not.toHaveBeenCalled();
      expect(page.has('scanning')).toBe(false);
      expect(page.has('image-view')).toBe(true);
    });

    it('drops the error of a scan when another file is picked meanwhile', async () => {
      const { page, converter } = setup();
      const scanned = pendingScan(converter);

      await dropFolder(page, 'icons');
      await page.pick('file-input', [fileOf('art.png')]);
      scanned.fail(new Error('EACCES'));
      await page.settle();

      expect(page.has('error')).toBe(false);
    });

    it('does not open the batch modal once the screen is left', async () => {
      const { fixture, page, converter, show } = setup();
      const scanned = pendingScan(converter);

      await dropFolder(page, 'icons');
      fixture.destroy();
      scanned.finish(scan);
      await new Promise((resolve) => setTimeout(resolve));

      expect(show).not.toHaveBeenCalled();
    });
  });

  describe('BLP file', () => {
    async function openBlp(options = {}) {
      const result = setup(options);
      await result.page.pick('file-input', [fileOf('icon.blp')]);
      await result.page.settle();
      return result;
    }

    it('shows the info and the preview', async () => {
      const { page, codec } = await openBlp();

      expect(page.text('info-version')).toBe('BLP2');
      expect(page.text('info-size')).toBe('64×32');
      expect(page.text('info-encoding')).toBe('BLP_CONVERTER.ENCODINGS.palette');
      expect(page.text('info-alpha')).toBe('8');
      expect(page.text('info-mips')).toBe('2');
      expect(codec.encodePng).toHaveBeenCalledWith(blpImage.mipmaps[0]);
      expect(page.byTestId<HTMLImageElement>('preview').getAttribute('src')).toBe('blob:1');
      expect(page.byTestId('preview').style.width).toBe('64px');
    });

    it('zooms and selects the mip level', async () => {
      const { page, codec, revokeObjectURL } = await openBlp();

      await page.click('zoom-4');
      expect(page.byTestId('preview').style.width).toBe('256px');
      expect(page.byTestId('zoom-4').classList).toContain('btn-primary');
      expect(page.byTestId('zoom-1').classList).toContain('btn-outline-primary');

      await page.change('mip-select', '1');
      expect(codec.encodePng).toHaveBeenLastCalledWith(blpImage.mipmaps[1]);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:1');
      expect(page.byTestId('preview').style.height).toBe('64px');
    });

    it('exports PNG next to the source file', async () => {
      const { page, converter, codec, toastr } = await openBlp();

      await page.click('export-png');

      expect(page.byTestId<HTMLInputElement>('output-name').value).toBe('icon.png');
      expect(codec.toPng).toHaveBeenCalledWith(new Uint8Array([120]), undefined);
      expect(converter.siblingPath).toHaveBeenCalledWith('/data/icon.blp', 'icon.png');
      expect(converter.writeFiles).toHaveBeenCalledWith('/data/icon.png', new Uint8Array([2]), []);
      expect(toastr.success).toHaveBeenCalledWith('saved /data/icon.png');
    });

    it('exports JPEG with the chosen quality, asking before replacing an existing file', async () => {
      const { page, converter, codec, show } = await openBlp();
      converter.existingFiles.mockResolvedValue(['/data/icon.jpg']);

      await page.change('jpeg-quality', '75');
      await page.click('export-jpeg');

      expect(codec.toJpeg).toHaveBeenCalledWith(new Uint8Array([120]), 75, undefined);
      expect(show).toHaveBeenCalledWith(ModalConfirmComponent, {
        initialState: { title: 'BLP_CONVERTER.OVERWRITE_TITLE', content: 'replace /data/icon.jpg?' },
        ignoreBackdropClick: true,
        keyboard: false,
      });
      expect(converter.writeFiles).toHaveBeenCalledWith('/data/icon.jpg', new Uint8Array([3]), []);
      expect(page.byTestId<HTMLInputElement>('output-name').value).toBe('icon.jpg');
    });

    it('does not replace an existing file when the user says no', async () => {
      const { page, converter, show } = await openBlp();
      converter.existingFiles.mockResolvedValue(['/data/icon.png']);
      show.mockReturnValue({ content: { onClose: of(false) } } as never);

      await page.click('export-png');

      expect(converter.writeFiles).not.toHaveBeenCalled();
    });

    it('downloads the export in the web build', async () => {
      const { page, converter } = await openBlp({ isElectron: false });
      await page.click('export-png');
      expect(converter.download).toHaveBeenCalledWith('icon.png', new Uint8Array([2]), 'image/png');
      expect(converter.writeFiles).not.toHaveBeenCalled();
    });

    it('saves under the name typed by the user, fixing its extension', async () => {
      const { page, converter } = await openBlp();

      await page.change('output-name', ' custom ');
      await page.click('export-png');
      expect(converter.writeFiles).toHaveBeenLastCalledWith('/data/custom.png', new Uint8Array([2]), []);

      await page.click('export-jpeg');
      expect(converter.writeFiles).toHaveBeenLastCalledWith('/data/custom.jpg', new Uint8Array([3]), []);
    });

    it('refuses an empty name or one with a folder in it', async () => {
      const { page } = await openBlp();

      await page.change('output-name', 'sub/icon.png');
      expect(page.text('output-name-error')).toBe('bad name');
      expect(page.byTestId<HTMLButtonElement>('export-png').disabled).toBe(true);
      expect(page.byTestId<HTMLButtonElement>('export-jpeg').disabled).toBe(true);

      await page.change('output-name', '.png');
      expect(page.has('output-name-error')).toBe(true);

      await page.change('output-name', 'icon');
      expect(page.has('output-name-error')).toBe(false);
      expect(page.byTestId<HTMLButtonElement>('export-png').disabled).toBe(false);
    });

    it('reports a failed export', async () => {
      const { page, codec, toastr } = await openBlp();
      codec.toPng.mockImplementation(() => {
        throw new Error('boom');
      });
      await page.click('export-png');
      expect(toastr.error).toHaveBeenCalledWith('save error boom');
    });

    it('shows the error of a file that cannot be decoded', async () => {
      const { page, codec } = setup();
      codec.decode.mockImplementation(() => {
        throw new Error('Not a BLP file');
      });
      await page.pick('file-input', [fileOf('bad.blp')]);
      await page.settle();
      expect(page.text('error')).toBe('cannot read bad.blp: Not a BLP file');
      expect(page.has('blp-view')).toBe(false);
    });

    it('disables the exports while a save is running', async () => {
      const { page, converter } = await openBlp();
      let finish!: () => void;
      converter.writeFiles.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));

      await page.click('export-png');
      expect(page.byTestId<HTMLButtonElement>('export-png').disabled).toBe(true);
      expect(page.byTestId<HTMLButtonElement>('export-jpeg').disabled).toBe(true);

      finish();
      await page.settle();
      expect(page.byTestId<HTMLButtonElement>('export-png').disabled).toBe(false);
    });

    it('shows an error when a dropped file cannot be read, even when its path cannot be inspected', async () => {
      const { page, converter } = setup();
      converter.isDirectory.mockRejectedValue(new Error('ENOENT'));
      const gone = pendingFile('gone.blp');
      gone.reject(new Error('file is gone'));

      await page.drop({ files: [gone.file] as unknown as FileList, items: [] as unknown as DataTransferItemList });

      expect(page.text('error')).toBe('cannot read gone.blp: file is gone');
    });

    it('drops a file still being read when another one is picked', async () => {
      const { page } = setup();
      const first = pendingFile('first.blp');
      const second = pendingFile('second.blp');

      await page.pick('file-input', [first.file]);
      await page.pick('file-input', [second.file]);
      await page.pick('file-input', [fileOf('art.png')]);
      first.resolve(new ArrayBuffer(1));
      second.reject(new Error('file is gone'));
      await page.settle();

      expect(page.has('blp-view')).toBe(false);
      expect(page.has('error')).toBe(false);
      expect(page.byTestId<HTMLInputElement>('output-name').value).toBe('art.blp');
    });

    it('revokes the preview URL when destroyed', async () => {
      const { fixture, revokeObjectURL } = await openBlp();
      fixture.destroy();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:1');
    });
  });

  describe('PNG/JPEG file', () => {
    it('previews the image and saves it as BLP with the chosen encoding', async () => {
      const { page, converter, codec } = setup();
      await page.pick('file-input', [fileOf('icon.jpg')]);
      await page.settle();

      expect(page.text('image-size')).toContain('64×64');
      expect(page.has('npot-warning')).toBe(false);
      expect(page.byTestId<HTMLImageElement>('preview').getAttribute('src')).toBe('blob:1');

      await page.change('blp-encoding', 'dxt1');
      await page.click('save-blp');

      expect(page.byTestId<HTMLInputElement>('output-name').value).toBe('icon.blp');
      expect(codec.imageToBlp).toHaveBeenCalledWith(new Uint8Array([120]), 'image/jpeg', 2, 'dxt1');
      expect(converter.writeFiles).toHaveBeenCalledWith('/data/icon.blp', new Uint8Array([4]), []);
    });

    it('warns about images that are not power-of-two sized', async () => {
      const { page, codec } = setup();
      codec.decodeImage.mockReturnValue({ width: 30, height: 64, data: new Uint8Array(1) });
      await page.pick('file-input', [fileOf('icon.png')]);
      await page.settle();
      expect(page.text('npot-warning')).toBe('npot 30x64');
    });

    it('downloads the BLP in the web build', async () => {
      const { page, converter } = setup({ isElectron: false });
      await page.pick('file-input', [fileOf('icon.png')]);
      await page.settle();
      await page.click('save-blp');
      expect(converter.download).toHaveBeenCalledWith('icon.blp', new Uint8Array([4]), 'application/octet-stream');
    });
  });

  describe('BLP0 file', () => {
    const level = (width: number, height: number) => ({ width, height, data: new Uint8Array(1) });
    const blp0Image = (mipmaps: unknown[]) => ({ ...blpImage, version: 0, width: 4, height: 2, mipCount: 3, mipmaps });
    const bytes = (value: number) => new Uint8Array([value]);

    function setupBlp0(options = {}) {
      const result = setup(options);
      result.codec.readInfo.mockReturnValue({ version: 0, mipCount: 3 });
      result.codec.decode.mockImplementation((_bytes, externalMips) =>
        blp0Image((externalMips as unknown[]).map((mip, i) => mip && level(4 >> i, Math.max(1, 2 >> i)))),
      );
      return result;
    }

    it('reads the mip files next to the BLP on disk, and warns about the missing ones', async () => {
      const { page, converter, codec } = setupBlp0();
      converter.readExternalMips.mockResolvedValue({ mips: [bytes(0), undefined, bytes(2)], missing: ['icon.b01'] });

      await page.pick('file-input', [fileOf('icon.blp')]);
      await page.settle();

      expect(converter.readExternalMips).toHaveBeenCalledWith('/data/icon.blp', 3);
      expect(codec.decode).toHaveBeenCalledWith(new Uint8Array([120]), [bytes(0), undefined, bytes(2)]);
      expect(page.text('warning')).toBe('missing mips icon.b01');
      const options = Array.from(page.byTestId<HTMLSelectElement>('mip-select').options);
      expect(options.map((option) => option.textContent?.trim())).toEqual(['0 (4×2)', '1 (2×1) (missing)', '2 (1×1)']);
      expect(options.map((option) => option.disabled)).toEqual([false, true, false]);

      await page.click('export-png');
      expect(codec.toPng).toHaveBeenCalledWith(new Uint8Array([120]), [bytes(0), undefined, bytes(2)]);
      await page.click('export-jpeg');
      expect(codec.toJpeg).toHaveBeenCalledWith(new Uint8Array([120]), 90, [bytes(0), undefined, bytes(2)]);
    });

    it('uses the mip files picked with the BLP, matching their names case-insensitively', async () => {
      const { page, converter, codec } = setupBlp0({ isElectron: false });

      await page.pick('file-input', [fileOf('ICON.B01', 'b'), fileOf('icon.blp'), fileOf('icon.b00', 'a'), fileOf('icon.b02', 'c')]);

      expect(page.byTestId<HTMLInputElement>('file-input').multiple).toBe(true);
      expect(page.byTestId<HTMLInputElement>('file-input').accept).toContain('.b00');
      expect(converter.readExternalMips).not.toHaveBeenCalled();
      expect(codec.decode).toHaveBeenCalledWith(new Uint8Array([120]), [bytes(97), bytes(98), bytes(99)]);
      expect(page.has('warning')).toBe(false);
      expect(page.has('blp-view')).toBe(true);
    });

    it('fills the mip files not dropped with the ones found on disk', async () => {
      const { page, converter, codec } = setupBlp0();
      converter.readExternalMips.mockResolvedValue({ mips: [bytes(0), bytes(1), bytes(2)], missing: [] });

      await page.drop({ files: [fileOf('icon.blp'), fileOf('icon.b00', 'a')] as unknown as FileList, items: [] as never });

      expect(codec.decode).toHaveBeenCalledWith(new Uint8Array([120]), [bytes(97), bytes(1), bytes(2)]);
    });

    it('names the missing .b00 file, which holds the full-size image', async () => {
      const { page, converter, codec } = setupBlp0();
      converter.readExternalMips.mockResolvedValue({ mips: [undefined, bytes(1), bytes(2)], missing: ['icon.b00'] });

      await page.pick('file-input', [fileOf('icon.blp')]);
      await page.settle();

      expect(page.text('error')).toBe('no icon.b00 next to icon.blp');
      expect(codec.decode).not.toHaveBeenCalled();
      expect(page.has('blp-view')).toBe(false);
    });

    it('asks to pick the .b00 file with the BLP in the web build', async () => {
      const { page } = setupBlp0({ isElectron: false });
      await page.pick('file-input', [fileOf('icon.blp'), fileOf('icon.b01')]);
      await page.settle();
      expect(page.text('error')).toBe('pick icon.b00 with icon.blp');
    });

    it('drops a BLP0 whose mip files are still being read when another file is picked', async () => {
      const { page, converter } = setupBlp0();
      let finish!: (value: unknown) => void;
      converter.readExternalMips.mockReturnValue(new Promise((resolve) => (finish = resolve)));

      await page.pick('file-input', [fileOf('icon.blp')]);
      await page.pick('file-input', [fileOf('art.png')]);
      finish({ mips: [bytes(0), bytes(1), bytes(2)], missing: [] });
      await page.settle();

      expect(page.has('blp-view')).toBe(false);
      expect(page.has('image-view')).toBe(true);
      expect(page.byTestId<HTMLInputElement>('output-name').value).toBe('art.blp');
    });

    it('refuses mip files dropped without their BLP', async () => {
      const { page } = setupBlp0();
      await page.pick('file-input', [fileOf('icon.b00')]);
      await page.settle();
      expect(page.text('error')).toBe('unsupported icon.b00');
    });
  });

  describe('BLP version', () => {
    async function openImage(options = {}) {
      const result = setup(options);
      await result.page.pick('file-input', [fileOf('icon.png')]);
      await result.page.settle();
      return result;
    }
    const encodingOptions = (page: BlpConverterPage) =>
      Array.from(page.byTestId<HTMLSelectElement>('blp-encoding').options).map((option) => option.value);
    async function pickVersion(page: BlpConverterPage, version: number) {
      await page.click('blp-version-toggle');
      // ngx-bootstrap renders the dropdown menu in a later task, outside what whenStable() waits for
      const item = await vi.waitUntil(() => page.byTestId(`blp-version-${version}`, false));
      page.clickElement(item);
      await page.settle();
    }

    it('defaults to BLP2, and limits the encodings to what each version can write', async () => {
      const { page } = await openImage();
      expect(page.text('blp-version-toggle')).toBe('BLP2 · WoW');
      expect(encodingOptions(page)).toEqual(['palette', 'dxt1', 'dxt3', 'dxt5', 'bgra']);

      await page.change('blp-encoding', 'dxt5');
      await pickVersion(page, 1);
      expect(page.text('blp-version-toggle')).toBe('BLP1 · WC3');
      expect(encodingOptions(page)).toEqual(['palette', 'jpeg']);
      expect(page.byTestId<HTMLSelectElement>('blp-encoding').value).toBe('palette');

      await page.change('blp-encoding', 'jpeg');
      await pickVersion(page, 0);
      expect(page.byTestId<HTMLSelectElement>('blp-encoding').value).toBe('jpeg');
    });

    it('writes BLP0 with its mip files under the chosen name, asking before replacing them', async () => {
      const { page, codec, converter, toastr, show } = await openImage();
      codec.imageToBlp.mockReturnValue({ blp: new Uint8Array([4]), externalMips: [new Uint8Array([5]), new Uint8Array([6])] });
      converter.existingFiles.mockResolvedValue(['/data/wc3.blp', 'C:\\data\\wc3.b00']);

      await pickVersion(page, 0);
      await page.change('output-name', 'wc3.png');
      await page.click('save-blp');

      expect(codec.imageToBlp).toHaveBeenCalledWith(new Uint8Array([120]), 'image/png', 0, 'palette');
      expect(converter.existingFiles).toHaveBeenCalledWith('/data/wc3.blp', 2);
      expect(show).toHaveBeenCalledWith(ModalConfirmComponent, {
        initialState: { title: 'BLP_CONVERTER.OVERWRITE_TITLE', content: 'replace wc3.blp, wc3.b00 in /data?' },
        ignoreBackdropClick: true,
        keyboard: false,
      });
      expect(converter.writeFiles).toHaveBeenCalledWith('/data/wc3.blp', new Uint8Array([4]), [new Uint8Array([5]), new Uint8Array([6])]);
      expect(toastr.success).toHaveBeenCalledWith('saved /data/wc3.blp + 2');
    });

    it('downloads BLP0 mip files with the chosen name in the web build', async () => {
      const { page, codec, converter } = await openImage({ isElectron: false });
      codec.imageToBlp.mockReturnValue({ blp: new Uint8Array([4]), externalMips: [new Uint8Array([5])] });

      await pickVersion(page, 0);
      await page.change('output-name', 'wc3');
      await page.click('save-blp');

      expect(codec.imageToBlp).toHaveBeenCalledWith(new Uint8Array([120]), 'image/png', 0, 'palette');
      expect(converter.download).toHaveBeenCalledWith('wc3.blp', new Uint8Array([4]), 'application/octet-stream');
      expect(converter.download).toHaveBeenCalledWith('wc3.b00', new Uint8Array([5]), 'application/octet-stream');
    });
  });

  it('opens the first supported file among the picked ones', async () => {
    const { page } = setup();
    await page.pick('file-input', [fileOf('notes.txt'), fileOf('icon.png')]);
    expect(page.has('error')).toBe(false);
    expect(page.has('image-view')).toBe(true);
  });

  it('refuses files that are not BLP, PNG or JPEG', async () => {
    const { page, codec } = setup();
    await page.pick('file-input', [fileOf('notes.txt')]);
    await page.settle();
    expect(page.text('error')).toBe('unsupported notes.txt');
    expect(codec.decode).not.toHaveBeenCalled();
    expect(codec.decodeImage).not.toHaveBeenCalled();
  });
});
