import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { TranslateService } from '@ngx-translate/core';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { BatchProgress, BatchResult, FolderScan, ScannedFile } from '../blp-converter.model';
import { BlpConverterService } from '../blp-converter.service';
import { BlpBatchModalComponent } from './blp-batch-modal.component';

class BlpBatchModalPage extends PageObject<BlpBatchModalComponent> {
  byTestId<T extends HTMLElement>(id: string, assert = true): T {
    return this.query<T>(`[data-testid="${id}"]`, assert);
  }
  text(id: string): string {
    return this.byTestId(id).textContent?.trim() ?? '';
  }
  has(id: string): boolean {
    return !!this.byTestId(id, false);
  }
  async click(id: string): Promise<void> {
    this.clickElement(this.byTestId(id));
    await this.whenStable();
    this.fixture.detectChanges();
  }
  async change(id: string, value: string): Promise<void> {
    this.setInputValue(this.byTestId<HTMLInputElement>(id), value);
    await this.whenStable();
  }
  /** Starts the batch without waiting for it, so that a test can look at it while it runs. */
  startConvert(): void {
    this.clickElement(this.byTestId('convert'));
  }
  async pickVersion(version: number): Promise<void> {
    await this.click('blp-version-toggle');
    // ngx-bootstrap renders the dropdown menu in a later task, outside what whenStable() waits for
    this.clickElement(await vi.waitUntil(() => this.byTestId(`blp-version-${version}`, false)));
    await this.whenStable();
    this.fixture.detectChanges();
  }
}

describe('BlpBatchModalComponent', () => {
  const file = (relativePath: string, powerOfTwo?: boolean): ScannedFile => ({
    path: `/data/icons/${relativePath}`,
    relativePath,
    size: 1024 * 1024,
    powerOfTwo,
  });
  const blpFiles = [file('a.blp', true), file('b.blp', false)];
  const imageFiles = [file('c.png', false), file('d.jpg', false), file('e.png')];

  function setup(scan: Partial<FolderScan>, countExisting: () => Promise<number> = () => Promise.resolve(0)) {
    const converter = {
      outputFolder: vi.fn((folder: string, target: string) => `${folder}-${target}`),
      countExisting: vi.fn(countExisting),
      runBatch: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [BlpBatchModalComponent, TranslateTestingModule],
      providers: [provideZonelessChangeDetection(), BsModalRef, { provide: BlpConverterService, useValue: converter }],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      BLP_CONVERTER: {
        BATCH: {
          FOUND: 'count={{count}} size={{size}} folder={{folder}}',
          EXISTING: 'existing={{count}}',
          WARN_COUNT: 'warn={{count}}',
          MISSING_MIPS_COUNT: 'missing-mips={{count}}',
          MISSING_FILE: 'no {{file}}',
          SAME_OUTPUT: 'same as {{file}}',
          CONVERTING: 'done={{done}} total={{total}}',
        },
      },
    });
    translate.use('en');
    const fixture = TestBed.createComponent(BlpBatchModalComponent);
    fixture.componentInstance.scan = { folder: '/data/icons', blpFiles: [], imageFiles: [], ...scan };
    const hide = vi.spyOn(TestBed.inject(BsModalRef), 'hide').mockImplementation(() => undefined);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, page: new BlpBatchModalPage(fixture), converter, hide };
  }

  it('asks for the direction when the folder holds both BLPs and images', async () => {
    const { page, converter } = setup({ blpFiles, imageFiles });

    expect(page.has('found')).toBe(false);
    expect(page.byTestId<HTMLButtonElement>('convert').disabled).toBe(true);

    await page.click('direction-image');

    expect(page.text('found')).toContain('count=3');
    expect(page.text('found')).toContain('size=3.0');
    expect(page.has('batch-blp-encoding')).toBe(true);
    expect(page.text('output-folder')).toBe('/data/icons-blp');
    expect(page.text('warn-count')).toContain('warn=2');
    expect(converter.countExisting).toHaveBeenCalledWith('/data/icons', imageFiles, 'blp', 2);
  });

  it('can choose BLP to image in a mixed folder', async () => {
    const { page } = setup({ blpFiles, imageFiles });
    await page.click('direction-blp');
    expect(page.byTestId<HTMLInputElement>('target-png').checked).toBe(true);
  });

  it('offers PNG and JPEG for a BLP folder, with the JPEG quality', async () => {
    const { page, converter } = setup({ blpFiles });
    await page.whenStable();

    expect(page.has('direction-blp')).toBe(false);
    expect(page.has('batch-jpeg-quality')).toBe(false);
    expect(page.text('warn-count')).toContain('warn=1');

    await page.click('target-jpeg');
    expect(page.text('output-folder')).toBe('/data/icons-jpeg');
    expect(converter.countExisting).toHaveBeenLastCalledWith('/data/icons', blpFiles, 'jpeg', 2);

    await page.change('batch-jpeg-quality', '150');
    expect(page.byTestId<HTMLInputElement>('batch-jpeg-quality').value).toBe('100');
    await page.change('batch-jpeg-quality', 'abc');
    expect(page.byTestId<HTMLInputElement>('batch-jpeg-quality').value).toBe('90');
    await page.change('batch-jpeg-quality', '0.2');
    expect(page.byTestId<HTMLInputElement>('batch-jpeg-quality').value).toBe('90');
    await page.change('batch-jpeg-quality', '-5');
    expect(page.byTestId<HTMLInputElement>('batch-jpeg-quality').value).toBe('1');

    await page.click('target-png');
    expect(page.text('output-folder')).toBe('/data/icons-png');
  });

  it('shows the existing files with skip as the default, and passes the options to the batch', async () => {
    const { page, converter } = setup({ imageFiles: [file('a.png', true)] }, () => Promise.resolve(4));
    await page.change('batch-blp-encoding', 'dxt1');
    await page.whenStable();
    page.fixture.detectChanges();

    expect(page.text('existing')).toContain('existing=4');
    expect(page.byTestId<HTMLInputElement>('existing-skip').checked).toBe(true);
    expect(page.has('warn-count')).toBe(false);

    await page.click('existing-overwrite');
    await page.click('existing-skip');
    await page.click('existing-overwrite');
    converter.runBatch.mockResolvedValue({ converted: 1, skipped: 0, failed: [], warned: [], missingMips: [], cancelled: false });
    await page.click('convert');

    expect(converter.runBatch).toHaveBeenCalledWith(
      '/data/icons',
      [file('a.png', true)],
      { target: 'blp', jpegQuality: 90, blpVersion: 2, blpEncoding: 'dxt1', overwrite: true },
      expect.any(Function),
      expect.any(AbortSignal),
    );
  });

  it('falls back to skip when the target changes, before its existing files are counted', async () => {
    const { page, converter } = setup({ blpFiles }, () => Promise.resolve(3));
    await page.whenStable();
    page.fixture.detectChanges();
    await page.click('existing-overwrite');

    await page.click('target-jpeg');
    expect(page.byTestId<HTMLInputElement>('existing-skip').checked).toBe(true);
    converter.runBatch.mockResolvedValue({ converted: 0, skipped: 2, failed: [], warned: [], missingMips: [], cancelled: false });
    await page.click('convert');

    expect(converter.runBatch).toHaveBeenCalledWith(
      '/data/icons',
      blpFiles,
      expect.objectContaining({ target: 'jpeg', overwrite: false }),
      expect.any(Function),
      expect.any(AbortSignal),
    );
  });

  it('picks the BLP version, limiting the encodings and counting the existing files again', async () => {
    const { page, converter } = setup({ imageFiles });
    await page.whenStable();
    const encodings = () => Array.from(page.byTestId<HTMLSelectElement>('batch-blp-encoding').options).map((option) => option.value);
    expect(encodings()).toEqual(['palette', 'dxt1', 'dxt3', 'dxt5', 'bgra']);
    await page.change('batch-blp-encoding', 'bgra');

    await page.pickVersion(0);

    expect(encodings()).toEqual(['palette', 'jpeg']);
    expect(page.byTestId<HTMLSelectElement>('batch-blp-encoding').value).toBe('palette');
    expect(converter.countExisting).toHaveBeenLastCalledWith('/data/icons', imageFiles, 'blp', 0);

    await page.change('batch-blp-encoding', 'jpeg');
    await page.pickVersion(1);
    expect(page.byTestId<HTMLSelectElement>('batch-blp-encoding').value).toBe('jpeg');
  });

  it('warns about BLP0 files with missing mip files', async () => {
    const { page } = setup({
      blpFiles: [{ ...file('w.blp'), missingMips: ['w.b01'] }, { ...file('x.blp'), missingMips: [] }, file('y.blp')],
    });
    await page.whenStable();
    expect(page.text('missing-mips-count')).toBe('missing-mips=1');
  });

  it('keeps only the latest existing-file count', async () => {
    let resolveFirst!: (n: number) => void;
    const counts = [new Promise<number>((resolve) => (resolveFirst = resolve)), Promise.resolve(2)];
    const { page } = setup({ blpFiles }, () => counts.shift() as Promise<number>);
    expect(page.has('checking-existing')).toBe(true);

    await page.click('target-jpeg');
    resolveFirst(7);
    await page.whenStable();
    page.fixture.detectChanges();

    expect(page.text('existing')).toContain('existing=2');
  });

  it('shows the progress while running, then the summary', async () => {
    const { page, converter, hide } = setup({ blpFiles });
    let report!: (progress: BatchProgress) => void;
    let finish!: (result: BatchResult) => void;
    converter.runBatch.mockImplementation(
      (_folder: string, _files: ScannedFile[], _options: unknown, onProgress: (p: BatchProgress) => void) =>
        new Promise<BatchResult>((resolve) => {
          report = onProgress;
          finish = resolve;
        }),
    );

    page.startConvert();
    page.fixture.detectChanges();
    expect(page.byTestId('progress-bar').style.width).toBe('0%');

    report({ done: 1, total: 2, current: 'b.blp' });
    page.fixture.detectChanges();
    expect(page.text('converting')).toContain('done=1');
    expect(page.byTestId('progress-bar').style.width).toBe('50%');
    expect(page.text('current-file')).toBe('b.blp');
    expect(page.has('convert')).toBe(false);

    finish({
      converted: 1,
      skipped: 0,
      failed: [{ file: 'b.blp', message: 'Not a BLP file' }],
      warned: ['a.blp'],
      missingMips: [],
      cancelled: false,
    });
    await page.whenStable();
    page.fixture.detectChanges();

    expect(page.has('progress-bar')).toBe(false);
    expect(page.text('summary-converted')).toBe('1');
    expect(page.text('summary-skipped')).toBe('0');
    expect(page.text('summary-failed')).toBe('1');
    expect(page.text('summary-warned')).toBe('1');
    expect(page.text('failures')).toContain('b.blp');
    expect(page.text('failures')).toContain('Not a BLP file');
    expect(page.text('warnings')).toContain('a.blp');
    expect(page.has('cancelled')).toBe(false);
    expect(page.has('missing-mips-count')).toBe(false);
    expect(page.has('summary-missing-mips')).toBe(false);
    expect(page.has('missing-mips')).toBe(false);

    await page.click('close');
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('lists the BLP0 files with missing mip files in the summary', async () => {
    const { page, converter } = setup({ blpFiles });
    converter.runBatch.mockResolvedValue({
      converted: 1,
      skipped: 0,
      failed: [
        { file: 'x.blp', message: 'x.b00 not found', missingFile: 'x.b00' },
        { file: 'a.jpg', message: 'Same output file as a.png', sameOutputAs: 'a.png' },
      ],
      warned: [],
      missingMips: [
        { file: 'w.blp', missing: ['w.b01', 'w.b02'] },
        { file: 'x.blp', missing: ['x.b00'] },
      ],
      cancelled: false,
    });

    await page.click('convert');

    expect(page.text('summary-missing-mips')).toBe('2');
    expect(page.text('failures')).toContain('no x.b00');
    expect(page.text('failures')).toContain('same as a.png');
    expect(page.text('missing-mips')).toContain('w.blp');
    expect(page.text('missing-mips')).toContain('w.b01, w.b02');
  });

  it('cancel stops a running batch, and closes the modal otherwise', async () => {
    const { page, converter, hide } = setup({ blpFiles });
    let signal!: AbortSignal;
    let finish!: (result: BatchResult) => void;
    converter.runBatch.mockImplementation(
      (_folder: string, _files: ScannedFile[], _options: unknown, _onProgress: unknown, abortSignal: AbortSignal) =>
        new Promise<BatchResult>((resolve) => {
          signal = abortSignal;
          finish = resolve;
        }),
    );

    page.startConvert();
    page.fixture.detectChanges();
    await page.click('cancel');
    expect(signal.aborted).toBe(true);
    expect(hide).not.toHaveBeenCalled();

    finish({ converted: 0, skipped: 0, failed: [], warned: [], missingMips: [], cancelled: true });
    await page.whenStable();
    page.fixture.detectChanges();
    expect(page.has('cancelled')).toBe(true);
    expect(page.has('failures')).toBe(false);
    expect(page.has('warnings')).toBe(false);

    await page.click('close-x');
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('the cancel button closes the modal before the batch starts, and destroying it aborts the batch', async () => {
    const { page, converter, hide } = setup({ blpFiles });
    await page.click('cancel');
    expect(hide).toHaveBeenCalledTimes(1);

    let signal!: AbortSignal;
    converter.runBatch.mockImplementation(
      (_folder: string, _files: ScannedFile[], _options: unknown, _onProgress: unknown, abortSignal: AbortSignal) => {
        signal = abortSignal;
        return new Promise<BatchResult>(() => undefined);
      },
    );
    page.startConvert();
    page.fixture.destroy();
    expect(signal.aborted).toBe(true);
  });

  it('destroying the modal before a batch does nothing', () => {
    const { fixture } = setup({ blpFiles });
    expect(() => fixture.destroy()).not.toThrow();
  });
});
