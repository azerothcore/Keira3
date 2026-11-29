import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import * as path from 'path';
import { ElectronService } from '@keira/shared/common-services';
import { BlpCodecService } from './blp-codec.service';
import { BatchOptions, ScannedFile } from './blp-converter.model';
import { BlpConverterService, isBlp, mimeOf, targetExtension, withExtension } from './blp-converter.service';

describe('BlpConverterService', () => {
  const dirent = (parentPath: string, name: string, isFile = true) => ({ parentPath, name, isFile: () => isFile });

  function setup(isElectron = true) {
    const fs = {
      promises: {
        readdir: vi.fn(),
        readFile: vi.fn((file: string) => Promise.resolve(new Uint8Array(file.length))),
        stat: vi.fn(),
        access: vi.fn((_path: string) => Promise.reject(new Error('ENOENT'))),
        mkdir: vi.fn(() => Promise.resolve()),
        writeFile: vi.fn(() => Promise.resolve()),
      },
    };
    const electronService = {
      isElectron: () => isElectron,
      fs,
      path,
      webUtils: { getPathForFile: vi.fn(() => '/data/a.blp') },
    };
    const codec = {
      readInfo: vi.fn(() => ({ width: 64, height: 64 })),
      imageSize: vi.fn(() => ({ width: 30, height: 64 })),
      isPowerOfTwo: vi.fn((w: number, h: number) => w === 64 && h === 64),
      toPng: vi.fn(() => new Uint8Array([1])),
      toJpeg: vi.fn(() => new Uint8Array([2])),
      imageToBlp: vi.fn(() => new Uint8Array([3])),
      errorMessage: vi.fn((e: Error) => e.message),
    };
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: ElectronService, useValue: electronService },
        { provide: BlpCodecService, useValue: codec },
      ],
    });
    return { service: TestBed.inject(BlpConverterService), fs, codec, electronService };
  }

  const options = (overrides: Partial<BatchOptions> = {}): BatchOptions => ({
    target: 'png',
    jpegQuality: 80,
    blpEncoding: 'palette',
    overwrite: false,
    ...overrides,
  });
  const file = (relativePath: string, powerOfTwo?: boolean): ScannedFile => ({
    path: path.join('/data/icons', relativePath),
    relativePath,
    size: 10,
    powerOfTwo,
  });

  describe('file name helpers', () => {
    it('match the extensions case-insensitively', () => {
      expect(isBlp('INV_Sword.BLP')).toBe(true);
      expect(isBlp('a.png')).toBe(false);
      expect(mimeOf('a.PNG')).toBe('image/png');
      expect(mimeOf('a.Jpg')).toBe('image/jpeg');
      expect(mimeOf('a.jpeg')).toBe('image/jpeg');
      expect(mimeOf('a.blp')).toBeUndefined();
    });

    it('withExtension() replaces only the extension of the file name', () => {
      expect(withExtension('/a.b/icon.blp', '.png')).toBe('/a.b/icon.png');
      expect(withExtension('C:\\a.b\\icon', '.png')).toBe('C:\\a.b\\icon.png');
      expect(targetExtension('jpeg')).toBe('.jpg');
    });
  });

  it('getPath() asks Electron for the path, and returns "" in the web build', () => {
    const file = new File([], 'a.blp');
    expect(setup().service.getPath(file)).toBe('/data/a.blp');
    TestBed.resetTestingModule();
    expect(setup(false).service.getPath(file)).toBe('');
  });

  it('isDirectory(), exists(), writeFile() and siblingPath() use the file system', async () => {
    const { service, fs } = setup();
    fs.promises.stat.mockResolvedValue({ isDirectory: () => true });

    expect(await service.isDirectory('/data')).toBe(true);
    expect(await service.exists('/data/x')).toBe(false);
    fs.promises.access.mockResolvedValue(undefined);
    expect(await service.exists('/data/x')).toBe(true);
    await service.writeFile('/data/x', new Uint8Array([1]));
    expect(fs.promises.writeFile).toHaveBeenCalledWith('/data/x', new Uint8Array([1]));
    expect(service.siblingPath('/data/x.blp', '.png')).toBe('/data/x.png');
  });

  it('download() clicks a link to a blob URL', () => {
    const { service } = setup(false);
    const createObjectURL = vi.fn(() => 'blob:url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    service.download('a.png', new Uint8Array([1]), 'image/png');

    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('a.png');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:url');
    vi.unstubAllGlobals();
  });

  describe('scanFolder()', () => {
    it('walks the folder recursively, matching extensions case-insensitively', async () => {
      const { service, fs, codec } = setup();
      fs.promises.readdir.mockResolvedValue([
        dirent('/data/icons', 'A.BLP'),
        dirent('/data/icons/sub', 'b.blp'),
        dirent('/data/icons', 'c.PNG'),
        dirent('/data/icons', 'd.jpeg'),
        dirent('/data/icons', 'notes.txt'),
        dirent('/data/icons', 'folder.blp', false),
        dirent('/data/icons', 'broken.blp'),
      ]);
      codec.readInfo.mockImplementation(((bytes: Uint8Array) => {
        if (bytes.length === '/data/icons/broken.blp'.length) {
          throw new Error('bad');
        }
        return { width: 64, height: 64 };
      }) as never);
      codec.imageSize.mockReturnValueOnce({ width: 30, height: 64 }).mockReturnValueOnce(undefined as never);
      const onProgress = vi.fn();

      const scan = await service.scanFolder('/data/icons', onProgress);

      expect(fs.promises.readdir).toHaveBeenCalledWith('/data/icons', { recursive: true, withFileTypes: true });
      expect(scan.folder).toBe('/data/icons');
      expect(scan.blpFiles).toEqual([
        { path: '/data/icons/A.BLP', relativePath: 'A.BLP', size: 17, powerOfTwo: true },
        { path: '/data/icons/sub/b.blp', relativePath: path.join('sub', 'b.blp'), size: 21, powerOfTwo: true },
        { path: '/data/icons/broken.blp', relativePath: 'broken.blp', size: 22 },
      ]);
      expect(scan.imageFiles).toEqual([
        { path: '/data/icons/c.PNG', relativePath: 'c.PNG', size: 17, powerOfTwo: false },
        { path: '/data/icons/d.jpeg', relativePath: 'd.jpeg', size: 18, powerOfTwo: undefined },
      ]);
      expect(codec.imageSize).toHaveBeenCalledWith(expect.any(Uint8Array), 'image/png');
      expect(codec.imageSize).toHaveBeenCalledWith(expect.any(Uint8Array), 'image/jpeg');
      expect(onProgress).toHaveBeenLastCalledWith(5);
    });

    it('works without a progress callback', async () => {
      const { service, fs } = setup();
      fs.promises.readdir.mockResolvedValue([dirent('/data', 'a.blp')]);
      expect((await service.scanFolder('/data')).blpFiles.length).toBe(1);
    });
  });

  it('builds the mirrored output paths', () => {
    const { service } = setup();
    expect(service.outputFolder('/data/icons/', 'png')).toBe('/data/icons-png');
    expect(service.outputPath('/data/icons', file('sub/a.BLP'), 'jpeg')).toBe('/data/icons-jpeg/sub/a.jpg');
    expect(service.outputPath('/data/icons', file('a.png'), 'blp')).toBe('/data/icons-blp/a.blp');
  });

  it('countExisting() counts the output files that already exist', async () => {
    const { service, fs } = setup();
    fs.promises.access.mockImplementation(
      (p: string) => (p.endsWith('a.png') ? Promise.resolve() : Promise.reject(new Error('ENOENT'))) as never,
    );

    expect(await service.countExisting('/data/icons', [file('a.blp'), file('b.blp')], 'png')).toBe(1);
  });

  it('convert() calls the codec for each target', () => {
    const { service, codec } = setup();
    const bytes = new Uint8Array([9]);

    expect(service.convert(bytes, 'a.blp', options())).toEqual(new Uint8Array([1]));
    expect(service.convert(bytes, 'a.blp', options({ target: 'jpeg' }))).toEqual(new Uint8Array([2]));
    expect(codec.toJpeg).toHaveBeenCalledWith(bytes, 80);
    expect(service.convert(bytes, 'a.JPG', options({ target: 'blp', blpEncoding: 'dxt5' }))).toEqual(new Uint8Array([3]));
    expect(codec.imageToBlp).toHaveBeenCalledWith(bytes, 'image/jpeg', 'dxt5');
  });

  describe('runBatch()', () => {
    it('converts every file, skips existing ones, records failures and non-power-of-two files', async () => {
      const { service, fs, codec } = setup();
      fs.promises.access.mockImplementation(
        (p: string) => (p.endsWith('exists.png') ? Promise.resolve() : Promise.reject(new Error('ENOENT'))) as never,
      );
      codec.toPng.mockImplementation(((bytes: Uint8Array) => {
        if (bytes.length === '/data/icons/bad.blp'.length) {
          throw new Error('Not a BLP file');
        }
        return new Uint8Array([1]);
      }) as never);
      const onProgress = vi.fn();
      const files = [file('sub/a.blp', true), file('exists.blp', true), file('bad.blp'), file('npot.blp', false)];

      const result = await service.runBatch('/data/icons', files, options(), onProgress, new AbortController().signal);

      expect(result).toEqual({
        converted: 2,
        skipped: 1,
        failed: [{ file: 'bad.blp', message: 'Not a BLP file' }],
        warned: ['npot.blp'],
        cancelled: false,
      });
      expect(fs.promises.mkdir).toHaveBeenCalledWith('/data/icons-png/sub', { recursive: true });
      expect(fs.promises.writeFile).toHaveBeenCalledWith('/data/icons-png/sub/a.png', new Uint8Array([1]));
      expect(fs.promises.writeFile).toHaveBeenCalledTimes(2);
      expect(onProgress).toHaveBeenCalledWith({ done: 0, total: 4, current: 'sub/a.blp' });
      expect(onProgress).toHaveBeenLastCalledWith({ done: 4, total: 4, current: '' });
    });

    it('overwrites existing files when asked to', async () => {
      const { service, fs } = setup();
      fs.promises.access.mockResolvedValue(undefined);

      const result = await service.runBatch(
        '/data/icons',
        [file('a.blp')],
        options({ overwrite: true }),
        vi.fn(),
        new AbortController().signal,
      );

      expect(result.converted).toBe(1);
      expect(fs.promises.access).not.toHaveBeenCalled();
      expect(fs.promises.writeFile).toHaveBeenCalledWith('/data/icons-png/a.png', new Uint8Array([1]));
    });

    it('stops when cancelled', async () => {
      const { service, fs } = setup();
      const abort = new AbortController();
      fs.promises.writeFile.mockImplementation(() => Promise.resolve(abort.abort()));

      const result = await service.runBatch('/data/icons', [file('a.blp'), file('b.blp'), file('c.blp')], options(), vi.fn(), abort.signal);

      expect(result).toEqual(expect.objectContaining({ converted: 1, cancelled: true }));
      expect(fs.promises.writeFile).toHaveBeenCalledTimes(1);
    });
  });
});
