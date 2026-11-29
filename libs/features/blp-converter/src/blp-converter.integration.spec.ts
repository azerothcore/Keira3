import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { posix as path } from 'path';
import { decodePng, encodeBlp, encodePng, readBlpInfo } from '@helias32/blp-ts';
import { ToastrService } from 'ngx-toastr';
import { ElectronService } from '@keira/shared/common-services';
import { closeModalsAfterEach, PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { BlpConverterComponent } from './blp-converter.component';

class BlpConverterPage extends PageObject<BlpConverterComponent> {
  byTestId<T extends HTMLElement>(id: string, assert = true): T {
    return document.querySelector<T>(`[data-testid="${id}"]`) ?? (assert ? this.query<T>(`[data-testid="${id}"]`) : (null as unknown as T));
  }
  text(id: string): string {
    return this.byTestId(id).textContent?.trim() ?? '';
  }
  async settle(): Promise<void> {
    for (let i = 0; i < 5; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      await this.whenStable();
      this.fixture.detectChanges();
    }
  }
  async click(id: string): Promise<void> {
    this.byTestId(id).click();
    await this.settle();
  }
  async drop(...files: File[]): Promise<void> {
    const event = new Event('drop', { cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { files, items: [] } });
    this.byTestId('drop-zone').dispatchEvent(event);
    await this.settle();
  }
}

/** Real `blp-ts` and converter services; only the Electron file system is faked, in memory. */
describe('BlpConverter integration', () => {
  const opaque = (width: number, height: number) => ({ width, height, data: new Uint8Array(width * height * 4).fill(200) });
  const blpBytes = encodeBlp(opaque(8, 8), { version: 2, encoding: 'palette' });
  const blp0 = encodeBlp(opaque(4, 4), { version: 0, encoding: 'palette' });
  const blp0Files = (base: string) =>
    Object.fromEntries([[`${base}.blp`, blp0.blp], ...blp0.externalMips.map((mip, level) => [`${base}.b0${level}`, mip])]);

  closeModalsAfterEach();

  function setup(initialFiles: Record<string, Uint8Array> = {}) {
    const files = new Map<string, Uint8Array>(Object.entries(initialFiles));
    const fs = {
      promises: {
        stat: vi.fn((p: string) => Promise.resolve({ isDirectory: () => [...files.keys()].some((f) => f.startsWith(`${p}/`)) })),
        access: vi.fn((p: string) => (files.has(p) ? Promise.resolve() : Promise.reject(new Error('ENOENT')))),
        readFile: vi.fn((p: string) => Promise.resolve(files.get(p) as Uint8Array)),
        writeFile: vi.fn((p: string, bytes: Uint8Array) => Promise.resolve(void files.set(p, bytes))),
        mkdir: vi.fn(() => Promise.resolve()),
        readdir: vi.fn((folder: string, options?: { recursive: boolean }) => {
          const inside = [...files.keys()].filter((p) => (options?.recursive ? p.startsWith(`${folder}/`) : path.dirname(p) === folder));
          return Promise.resolve(
            options?.recursive
              ? inside.map((p) => ({ parentPath: path.dirname(p), name: path.basename(p), isFile: () => true }))
              : inside.map((p) => path.basename(p)),
          );
        }),
      },
    };
    const electronService = { isElectron: () => true, fs, path, webUtils: { getPathForFile: (file: File) => `/data/${file.name}` } };
    const toastr = { success: vi.fn(), error: vi.fn() };
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }));

    TestBed.configureTestingModule({
      imports: [BlpConverterComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: ElectronService, useValue: electronService },
        { provide: ToastrService, useValue: toastr },
      ],
    });
    const fixture = TestBed.createComponent(BlpConverterComponent);
    fixture.detectChanges();
    return { page: new BlpConverterPage(fixture), files, toastr };
  }

  afterEach(() => vi.unstubAllGlobals());

  it('previews a dropped BLP and exports it to PNG next to it', async () => {
    const { page, files, toastr } = setup();

    await page.drop(new File([blpBytes as Uint8Array<ArrayBuffer>], 'icon.blp'));

    expect(page.text('info-size')).toBe('8×8');
    expect(page.text('info-mips')).toBe('4');
    await page.click('export-png');
    expect(decodePng(files.get('/data/icon.png') as Uint8Array)).toEqual(opaque(8, 8));
    expect(toastr.success).toHaveBeenCalled();
  });

  it('saves a dropped PNG as a palette BLP and warns when it is not power-of-two sized', async () => {
    const { page, files } = setup();

    await page.drop(new File([encodePng(opaque(6, 8)) as Uint8Array<ArrayBuffer>], 'odd.png'));

    expect(page.byTestId('npot-warning')).toBeTruthy();
    await page.click('save-blp');
    expect(readBlpInfo(files.get('/data/odd.blp') as Uint8Array)).toEqual(
      expect.objectContaining({ encoding: 'palette', width: 6, height: 8 }),
    );
  });

  it('opens a BLP0 with the mip files found next to it, and exports it to PNG', async () => {
    const { page, files } = setup(blp0Files('/data/wc3'));

    await page.drop(new File([blp0.blp as Uint8Array<ArrayBuffer>], 'wc3.blp'));

    expect(page.text('info-version')).toBe('BLP0');
    expect(page.byTestId<HTMLSelectElement>('mip-select').options.length).toBe(3);
    expect(page.byTestId('warning', false)).toBeNull();
    await page.click('export-png');
    expect(decodePng(files.get('/data/wc3.png') as Uint8Array)).toEqual(opaque(4, 4));
  });

  it('saves a PNG as BLP0 under a chosen name, then opens the result again', async () => {
    const { page, files } = setup();
    await page.drop(new File([encodePng(opaque(4, 4)) as Uint8Array<ArrayBuffer>], 'art.png'));

    await page.click('blp-version-toggle');
    // ngx-bootstrap renders the dropdown menu in a later task, outside what whenStable() waits for
    await vi.waitUntil(() => page.byTestId('blp-version-0', false));
    await page.click('blp-version-0');
    page.setInputValue(page.byTestId<HTMLInputElement>('output-name'), 'custom');
    await page.click('save-blp');

    expect([...files.keys()].sort()).toEqual(['/data/custom.b00', '/data/custom.b01', '/data/custom.b02', '/data/custom.blp']);
    await page.drop(new File([files.get('/data/custom.blp') as Uint8Array<ArrayBuffer>], 'custom.blp'));
    expect(page.text('info-version')).toBe('BLP0');
    expect(page.text('info-size')).toBe('4×4');
  });

  it('converts the BLP0 files of a folder, reporting the missing mip files', async () => {
    const all = blp0Files('/data/wc3/a');
    const partial = blp0Files('/data/wc3/b');
    delete partial['/data/wc3/b.b00'];
    const { page, files } = setup({ ...all, ...partial });

    await page.drop(new File([], 'wc3'));
    await page.click('convert');

    expect(page.text('summary-converted')).toBe('1');
    expect(page.text('summary-failed')).toBe('1');
    expect(page.text('summary-missing-mips')).toBe('1');
    expect(page.text('missing-mips')).toContain('b.b00');
    expect(decodePng(files.get('/data/wc3-png/a.png') as Uint8Array)).toEqual(opaque(4, 4));
  });

  it('converts a dropped folder through the batch modal', async () => {
    const { page, files } = setup({
      '/data/icons/a.blp': blpBytes,
      '/data/icons/sub/B.BLP': encodeBlp(opaque(6, 4), { version: 2, encoding: 'dxt1' }),
      '/data/icons/broken.blp': new Uint8Array([1, 2, 3, 4]),
      '/data/icons-png/a.png': new Uint8Array([0]),
    });

    await page.drop(new File([], 'icons'));

    expect(page.text('found')).toBe('BLP_CONVERTER.BATCH.FOUND');
    expect(page.text('output-folder')).toBe('/data/icons-png');
    expect(page.byTestId('existing')).toBeTruthy();
    expect(page.byTestId('warn-count')).toBeTruthy();

    await page.click('convert');

    expect(page.text('summary-converted')).toBe('1');
    expect(page.text('summary-skipped')).toBe('1');
    expect(page.text('summary-failed')).toBe('1');
    expect(page.text('summary-warned')).toBe('1');
    expect(page.text('failures')).toContain('Not a BLP file');
    expect(decodePng(files.get('/data/icons-png/sub/B.png') as Uint8Array).width).toBe(6);
    expect(files.get('/data/icons-png/a.png')).toEqual(new Uint8Array([0]));
  });
});
