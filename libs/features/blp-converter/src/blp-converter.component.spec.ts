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
  async pick(id: 'file-input' | 'folder-input', files: File[]): Promise<void> {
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

  function setup({ isElectron = true } = {}) {
    const converter = {
      isElectron: vi.fn(() => isElectron),
      getPath: vi.fn((file: File) => (isElectron ? `/data/${file.name}` : '')),
      isDirectory: vi.fn(() => Promise.resolve(false)),
      scanFolder: vi.fn((_folder: string, onProgress: (n: number) => void) => {
        onProgress(1);
        return Promise.resolve(scan);
      }),
      siblingPath: vi.fn((path: string, ext: string) => path.replace(/\.[^.]+$/, ext)),
      exists: vi.fn(() => Promise.resolve(false)),
      writeFile: vi.fn(() => Promise.resolve()),
      download: vi.fn(),
    };
    const codec = {
      decode: vi.fn(() => blpImage),
      decodeImage: vi.fn(() => ({ width: 64, height: 64, data: new Uint8Array(1) })),
      isPowerOfTwo: vi.fn((w: number, h: number) => w === 64 && h === 64),
      encodePng: vi.fn(() => new Uint8Array([1])),
      toPng: vi.fn(() => new Uint8Array([2])),
      toJpeg: vi.fn(() => new Uint8Array([3])),
      imageToBlp: vi.fn(() => new Uint8Array([4])),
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
        LOAD_ERROR: 'cannot read {{name}}: {{error}}',
        SCANNING: 'scanning {{count}}',
        NO_FILES: 'no files in {{folder}}',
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
      expect(codec.decode).toHaveBeenCalledWith(new Uint8Array([120]));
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
      expect(converter.scanFolder).toHaveBeenCalledTimes(1);
    });
  });

  describe('folder', () => {
    it('shows the scan progress, then a message when the folder has no files', async () => {
      const { component, page, converter, show } = setup();
      let finish!: (value: unknown) => void;
      converter.scanFolder.mockImplementation((async (_folder: string, onProgress: (n: number) => void) => {
        onProgress(3);
        await new Promise((resolve) => (finish = resolve));
        return { folder: '/data/empty', blpFiles: [], imageFiles: [] };
      }) as never);

      const opening = component.openFolder('/data/empty');
      await page.settle();
      expect(page.text('scanning')).toBe('scanning 3');

      finish(undefined);
      await opening;
      await page.settle();
      expect(page.has('scanning')).toBe(false);
      expect(page.text('info')).toBe('no files in /data/empty');
      expect(show).not.toHaveBeenCalled();
    });

    it('shows an error when the folder cannot be read', async () => {
      const { component, page, converter } = setup();
      converter.scanFolder.mockRejectedValue(new Error('EACCES'));
      await component.openFolder('/root');
      await page.settle();
      expect(page.text('error')).toBe('cannot read /root: EACCES');
    });
  });

  describe('BLP file', () => {
    async function openBlp(options = {}) {
      const result = setup(options);
      await result.component.loadFile(fileOf('icon.blp'));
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

      expect(codec.toPng).toHaveBeenCalledWith(new Uint8Array([120]));
      expect(converter.writeFile).toHaveBeenCalledWith('/data/icon.png', new Uint8Array([2]));
      expect(toastr.success).toHaveBeenCalledWith('saved /data/icon.png');
    });

    it('exports JPEG with the chosen quality, asking before replacing an existing file', async () => {
      const { page, converter, codec, show } = await openBlp();
      converter.exists.mockResolvedValue(true);

      await page.change('jpeg-quality', '75');
      await page.click('export-jpeg');

      expect(codec.toJpeg).toHaveBeenCalledWith(new Uint8Array([120]), 75);
      expect(show).toHaveBeenCalledWith(ModalConfirmComponent, expect.objectContaining({ initialState: expect.any(Object) }));
      expect(converter.writeFile).toHaveBeenCalledWith('/data/icon.jpg', new Uint8Array([3]));
    });

    it('does not replace an existing file when the user says no', async () => {
      const { page, converter, show } = await openBlp();
      converter.exists.mockResolvedValue(true);
      show.mockReturnValue({ content: { onClose: of(false) } } as never);

      await page.click('export-png');

      expect(converter.writeFile).not.toHaveBeenCalled();
    });

    it('downloads the export in the web build', async () => {
      const { page, converter } = await openBlp({ isElectron: false });
      await page.click('export-png');
      expect(converter.download).toHaveBeenCalledWith('icon.png', new Uint8Array([2]), 'image/png');
      expect(converter.writeFile).not.toHaveBeenCalled();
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
      const { component, page, codec } = setup();
      codec.decode.mockImplementation(() => {
        throw new Error('Not a BLP file');
      });
      await component.loadFile(fileOf('bad.blp'));
      await page.settle();
      expect(page.text('error')).toBe('cannot read bad.blp: Not a BLP file');
      expect(page.has('blp-view')).toBe(false);
    });

    it('revokes the preview URL when destroyed', async () => {
      const { fixture, revokeObjectURL } = await openBlp();
      fixture.destroy();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:1');
    });
  });

  describe('PNG/JPEG file', () => {
    it('previews the image and saves it as BLP with the chosen encoding', async () => {
      const { component, page, converter, codec } = setup();
      await component.loadFile(fileOf('icon.jpg'));
      await page.settle();

      expect(page.text('image-size')).toContain('64×64');
      expect(page.has('npot-warning')).toBe(false);
      expect(page.byTestId<HTMLImageElement>('preview').getAttribute('src')).toBe('blob:1');

      await page.change('blp-encoding', 'dxt1');
      await page.click('save-blp');

      expect(codec.imageToBlp).toHaveBeenCalledWith(new Uint8Array([120]), 'image/jpeg', 'dxt1');
      expect(converter.writeFile).toHaveBeenCalledWith('/data/icon.blp', new Uint8Array([4]));
    });

    it('warns about images that are not power-of-two sized', async () => {
      const { component, page, codec } = setup();
      codec.decodeImage.mockReturnValue({ width: 30, height: 64, data: new Uint8Array(1) });
      await component.loadFile(fileOf('icon.png'));
      await page.settle();
      expect(page.text('npot-warning')).toBe('npot 30x64');
    });

    it('downloads the BLP in the web build', async () => {
      const { component, page, converter } = setup({ isElectron: false });
      await component.loadFile(fileOf('icon.png'));
      await page.settle();
      await page.click('save-blp');
      expect(converter.download).toHaveBeenCalledWith('icon.blp', new Uint8Array([4]), 'application/octet-stream');
    });
  });

  it('refuses files that are not BLP, PNG or JPEG', async () => {
    const { component, page, codec } = setup();
    await component.loadFile(fileOf('notes.txt'));
    await page.settle();
    expect(page.text('error')).toBe('unsupported notes.txt');
    expect(codec.decode).not.toHaveBeenCalled();
    expect(codec.decodeImage).not.toHaveBeenCalled();
  });
});
