import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { posix as path } from 'path';
import { ElectronService } from '@keira/shared/common-services';
import { BlpCodecService } from './blp-codec.service';
import { BatchOptions, ScannedFile } from './blp-converter.model';
import {
  BlpConverterService,
  externalMipName,
  isBlp,
  isExternalMip,
  matchExternalMips,
  mimeOf,
  outputFileName,
  targetExtension,
  withExtension,
} from './blp-converter.service';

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
        writeFile: vi.fn((_path: string, _bytes: Uint8Array) => Promise.resolve()),
        rm: vi.fn((_path: string, _options: unknown) => Promise.resolve()),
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
      imageToBlp: vi.fn(() => ({ blp: new Uint8Array([3]), externalMips: [] as Uint8Array[] })),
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
    blpVersion: 2,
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

    it('name the BLP0 mip files and recognise them case-insensitively', () => {
      expect(externalMipName('/a/Icon.blp', 0)).toBe('/a/Icon.b00');
      expect(externalMipName('Icon.BLP', 15)).toBe('Icon.b15');
      expect(isExternalMip('ICON.B07')).toBe(true);
      expect(isExternalMip('icon.b1')).toBe(false);
      expect(isExternalMip('icon.blp')).toBe(false);
    });

    it('matchExternalMips() finds each level by name, case-insensitively, and lists the missing ones', () => {
      expect(matchExternalMips('icon.blp', 3, ['ICON.B00', 'other.b01', 'icon.b02', 'icon.blp'], (name) => name)).toEqual({
        found: ['ICON.B00', undefined, 'icon.b02'],
        missing: ['icon.b01'],
      });
    });

    it('matchExternalMips() prefers the mip file whose name matches exactly', () => {
      const names = ['Icon.b00', 'icon.b00', 'ICON.B00'];
      expect(matchExternalMips('icon.blp', 1, names, (name) => name).found).toEqual(['icon.b00']);
      expect(matchExternalMips('Icon.blp', 1, names, (name) => name).found).toEqual(['Icon.b00']);
      expect(matchExternalMips('iCoN.blp', 1, names, (name) => name).found).toEqual(['ICON.B00']);
    });

    it('outputFileName() adds or fixes the extension and refuses names that are not plain file names', () => {
      expect(outputFileName(' icon ', '.png')).toBe('icon.png');
      expect(outputFileName('icon.blp', '.png')).toBe('icon.png');
      expect(outputFileName('icon.PNG', '.png')).toBe('icon.PNG');
      expect(outputFileName('icon.jpeg', '.jpg')).toBe('icon.jpeg');
      expect(outputFileName('icon.jpeg', '.png')).toBe('icon.png');
      expect(outputFileName('v1.2', '.blp')).toBe('v1.2.blp');
      expect(outputFileName('', '.png')).toBeUndefined();
      expect(outputFileName('  .png', '.png')).toBeUndefined();
      expect(outputFileName('sub/icon', '.png')).toBeUndefined();
      expect(outputFileName('sub\\icon', '.png')).toBeUndefined();
      expect(outputFileName('a:b', '.png')).toBeUndefined();
    });
  });

  it('getPath() asks Electron for the path, and returns "" in the web build', () => {
    const file = new File([], 'a.blp');
    expect(setup().service.getPath(file)).toBe('/data/a.blp');
    TestBed.resetTestingModule();
    expect(setup(false).service.getPath(file)).toBe('');
  });

  it('isDirectory(), exists(), writeFiles() and siblingPath() use the file system', async () => {
    const { service, fs } = setup();
    fs.promises.stat.mockResolvedValue({ isDirectory: () => true });

    expect(await service.isDirectory('/data')).toBe(true);
    expect(await service.exists('/data/x')).toBe(false);
    fs.promises.access.mockResolvedValue(undefined);
    expect(await service.exists('/data/x')).toBe(true);
    await service.writeFiles('/data/x', new Uint8Array([1]));
    expect(fs.promises.writeFile).toHaveBeenCalledWith('/data/x', new Uint8Array([1]));
    expect(service.siblingPath('/data/x.blp', 'y.png')).toBe('/data/y.png');
  });

  it('writeFiles() writes the BLP0 mip files next to the BLP', async () => {
    const { service, fs } = setup();
    await service.writeFiles('/data/w.blp', new Uint8Array([1]), [new Uint8Array([2]), new Uint8Array([3])]);
    expect(fs.promises.writeFile.mock.calls).toEqual([
      ['/data/w.blp', new Uint8Array([1])],
      ['/data/w.b00', new Uint8Array([2])],
      ['/data/w.b01', new Uint8Array([3])],
    ]);
  });

  it('writeFiles() removes the files it created when a write fails, keeping the ones that were already there', async () => {
    const { service, fs } = setup();
    fs.promises.access.mockImplementation(
      (p: string) => (p.endsWith('.b00') ? Promise.resolve() : Promise.reject(new Error('ENOENT'))) as never,
    );
    fs.promises.writeFile.mockImplementation((p: string) => (p.endsWith('.b01') ? Promise.reject(new Error('ENOSPC')) : Promise.resolve()));
    fs.promises.rm.mockImplementation((p: string) => (p.endsWith('.b01') ? Promise.reject(new Error('EPERM')) : Promise.resolve()));

    await expect(
      service.writeFiles('/data/w.blp', new Uint8Array([1]), [new Uint8Array([2]), new Uint8Array([3]), new Uint8Array([4])]),
    ).rejects.toThrow('ENOSPC');

    expect(fs.promises.writeFile).toHaveBeenCalledTimes(3);
    expect(fs.promises.rm.mock.calls).toEqual([
      ['/data/w.blp', { force: true }],
      ['/data/w.b01', { force: true }],
    ]);
  });

  it('existingFiles() lists which of the file and its mip files exist', async () => {
    const { service, fs } = setup();
    fs.promises.access.mockImplementation(
      (p: string) => (p.endsWith('.b01') ? Promise.resolve() : Promise.reject(new Error('ENOENT'))) as never,
    );
    expect(await service.existingFiles('/data/w.blp', 3)).toEqual(['/data/w.b01']);
    expect(await service.existingFiles('/data/w.blp')).toEqual([]);
  });

  it('readExternalMips() reads the sibling mip files of a BLP0, case-insensitively', async () => {
    const { service, fs } = setup();
    fs.promises.readdir.mockResolvedValue(['w.blp', 'W.B00', 'w.b02', 'notes.txt']);

    expect(await service.readExternalMips('/data/w.blp', 3)).toEqual({
      mips: [new Uint8Array('/data/W.B00'.length), undefined, new Uint8Array('/data/w.b02'.length)],
      missing: ['w.b01'],
    });
    expect(fs.promises.readdir).toHaveBeenCalledWith('/data');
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

    it('attaches the sibling mip files to BLP0 files instead of listing them', async () => {
      const { service, fs, codec } = setup();
      fs.promises.readdir.mockResolvedValue([
        dirent('/data/icons', 'w.blp'),
        dirent('/data/icons', 'W.B00'),
        dirent('/data/icons', 'w.b01'),
        dirent('/data/icons', 'x.blp'),
        dirent('/data/icons', 'x.b01'),
        dirent('/data/icons/sub', 'y.blp'),
        dirent('/data/icons', 'y.b00'),
        dirent('/data/icons', 'z.b00', false),
      ]);
      codec.readInfo.mockReturnValue({ version: 0, width: 64, height: 64, mipCount: 2 } as never);

      const scan = await service.scanFolder('/data/icons');

      expect(scan.blpFiles.map((f) => f.relativePath)).toEqual(['w.blp', 'x.blp', path.join('sub', 'y.blp')]);
      expect(scan.imageFiles).toEqual([]);
      expect(scan.blpFiles[0]).toEqual(
        expect.objectContaining({ externalMips: ['/data/icons/W.B00', '/data/icons/w.b01'], missingMips: [] }),
      );
      expect(scan.blpFiles[1]).toEqual(expect.objectContaining({ externalMips: [undefined, '/data/icons/x.b01'], missingMips: ['x.b00'] }));
      expect(scan.blpFiles[2]).toEqual(expect.objectContaining({ externalMips: [undefined, undefined], missingMips: ['y.b00', 'y.b01'] }));
    });

    it('lists a file it cannot read instead of failing the whole scan', async () => {
      const { service, fs } = setup();
      fs.promises.readdir.mockResolvedValue([dirent('/data', 'locked.blp'), dirent('/data', 'b.blp')]);
      fs.promises.readFile.mockRejectedValueOnce(new Error('EACCES'));

      const scan = await service.scanFolder('/data');

      expect(scan.blpFiles).toEqual([
        { path: '/data/locked.blp', relativePath: 'locked.blp', size: 0 },
        { path: '/data/b.blp', relativePath: 'b.blp', size: 11, powerOfTwo: true },
      ]);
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

  it('isRootFolder() is true only for a file system root', () => {
    const { service } = setup();
    expect(service.isRootFolder('/')).toBe(true);
    expect(service.isRootFolder('/data')).toBe(false);
    expect(service.isRootFolder('/data/')).toBe(false);
  });

  it('countExisting() counts the output files that already exist', async () => {
    const { service, fs } = setup();
    fs.promises.access.mockImplementation(
      (p: string) => (p.endsWith('a.png') ? Promise.resolve() : Promise.reject(new Error('ENOENT'))) as never,
    );

    expect(await service.countExisting('/data/icons', [file('a.blp'), file('b.blp')], 'png', 2)).toBe(1);
  });

  it('countExisting() also counts a BLP0 output whose .b00 exists', async () => {
    const { service, fs } = setup();
    fs.promises.access.mockImplementation(
      (p: string) => (p.endsWith('a.b00') ? Promise.resolve() : Promise.reject(new Error('ENOENT'))) as never,
    );

    expect(await service.countExisting('/data/icons', [file('a.png'), file('b.png')], 'blp', 0)).toBe(1);
    expect(await service.countExisting('/data/icons', [file('a.png'), file('b.png')], 'blp', 1)).toBe(0);
  });

  it('convert() calls the codec for each target', () => {
    const { service, codec } = setup();
    const bytes = new Uint8Array([9]);

    const mips = [new Uint8Array([8])];

    expect(service.convert(bytes, 'a.blp', options(), mips)).toEqual({ blp: new Uint8Array([1]), externalMips: [] });
    expect(codec.toPng).toHaveBeenCalledWith(bytes, mips);
    expect(service.convert(bytes, 'a.blp', options({ target: 'jpeg' }))).toEqual({ blp: new Uint8Array([2]), externalMips: [] });
    expect(codec.toJpeg).toHaveBeenCalledWith(bytes, 80, undefined);
    expect(service.convert(bytes, 'a.JPG', options({ target: 'blp', blpVersion: 1, blpEncoding: 'jpeg' }))).toEqual({
      blp: new Uint8Array([3]),
      externalMips: [],
    });
    expect(codec.imageToBlp).toHaveBeenCalledWith(bytes, 'image/jpeg', 1, 'jpeg');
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
        missingMips: [],
        cancelled: false,
      });
      expect(fs.promises.mkdir).toHaveBeenCalledWith('/data/icons-png/sub', { recursive: true });
      expect(fs.promises.writeFile).toHaveBeenCalledWith('/data/icons-png/sub/a.png', new Uint8Array([1]));
      expect(fs.promises.writeFile).toHaveBeenCalledTimes(2);
      expect(onProgress).toHaveBeenCalledWith({ done: 0, total: 4, current: 'sub/a.blp' });
      expect(onProgress).toHaveBeenLastCalledWith({ done: 4, total: 4, current: '' });
    });

    it.each([
      ['linux', ['a.jpg']],
      ['win32', ['a.jpg', 'A.jpeg']],
      ['darwin', ['a.jpg', 'A.jpeg']],
    ])('does not convert a file whose output an earlier file of the batch already has, on %s', async (platform, duplicates) => {
      const { service, fs } = setup();
      const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform') as PropertyDescriptor;
      Object.defineProperty(process, 'platform', { value: platform });
      const result = await service
        .runBatch(
          '/data/icons',
          [file('a.png'), file('a.jpg'), file('A.jpeg')],
          options({ target: 'blp', overwrite: true }),
          vi.fn(),
          new AbortController().signal,
        )
        .finally(() => Object.defineProperty(process, 'platform', realPlatform));

      expect(result.failed).toEqual(
        duplicates.map((duplicate) => ({ file: duplicate, message: 'Same output file as a.png', sameOutputAs: 'a.png' })),
      );
      expect(result.converted).toBe(3 - duplicates.length);
      expect(fs.promises.writeFile).toHaveBeenCalledTimes(3 - duplicates.length);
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

      expect(result).toEqual(expect.objectContaining({ converted: 1, skipped: 0 }));
      expect(fs.promises.writeFile).toHaveBeenCalledWith('/data/icons-png/a.png', new Uint8Array([1]));
    });

    it('passes the .b00 of BLP0 files, and reports those with missing mip files', async () => {
      const { service, codec } = setup();
      const files: ScannedFile[] = [
        { ...file('w.blp'), externalMips: ['/data/icons/w.b00', undefined], missingMips: ['w.b01'] },
        { ...file('x.blp'), externalMips: [undefined, '/data/icons/x.b01'], missingMips: ['x.b00'] },
        { ...file('y.blp'), externalMips: ['/data/icons/y.b00'], missingMips: [] },
      ];

      const result = await service.runBatch('/data/icons', files, options(), vi.fn(), new AbortController().signal);

      expect(codec.toPng).toHaveBeenCalledWith(new Uint8Array('/data/icons/w.blp'.length), [new Uint8Array('/data/icons/w.b00'.length)]);
      expect(codec.toPng).toHaveBeenCalledTimes(2);
      expect(result).toEqual(
        expect.objectContaining({
          converted: 2,
          failed: [{ file: 'x.blp', message: 'x.b00 not found', missingFile: 'x.b00' }],
          missingMips: [
            { file: 'w.blp', missing: ['w.b01'] },
            { file: 'x.blp', missing: ['x.b00'] },
          ],
        }),
      );
    });

    it('writes BLP0 output with its mip files, and skips it when its .b00 already exists', async () => {
      const { service, fs, codec } = setup();
      codec.imageToBlp.mockReturnValue({ blp: new Uint8Array([3]), externalMips: [new Uint8Array([4]), new Uint8Array([5])] });
      fs.promises.access.mockImplementation(
        (p: string) => (p.endsWith('old.b00') ? Promise.resolve() : Promise.reject(new Error('ENOENT'))) as never,
      );

      const result = await service.runBatch(
        '/data/icons',
        [file('a.png'), file('old.png')],
        options({ target: 'blp', blpVersion: 0 }),
        vi.fn(),
        new AbortController().signal,
      );

      expect(result).toEqual(expect.objectContaining({ converted: 1, skipped: 1 }));
      expect(fs.promises.writeFile.mock.calls).toEqual([
        ['/data/icons-blp/a.blp', new Uint8Array([3])],
        ['/data/icons-blp/a.b00', new Uint8Array([4])],
        ['/data/icons-blp/a.b01', new Uint8Array([5])],
      ]);
    });

    it('skips a BLP0 output when one of its other mip files already exists, unless asked to overwrite', async () => {
      const { service, fs, codec } = setup();
      codec.imageToBlp.mockReturnValue({ blp: new Uint8Array([3]), externalMips: [new Uint8Array([4]), new Uint8Array([5])] });
      fs.promises.access.mockImplementation(
        (p: string) => (p.endsWith('a.b01') ? Promise.resolve() : Promise.reject(new Error('ENOENT'))) as never,
      );
      const run = (overwrite: boolean) =>
        service.runBatch(
          '/data/icons',
          [file('a.png')],
          options({ target: 'blp', blpVersion: 0, overwrite }),
          vi.fn(),
          new AbortController().signal,
        );

      expect(await run(false)).toEqual(expect.objectContaining({ converted: 0, skipped: 1 }));
      expect(fs.promises.writeFile).not.toHaveBeenCalled();

      expect(await run(true)).toEqual(expect.objectContaining({ converted: 1, skipped: 0 }));
      expect(fs.promises.writeFile).toHaveBeenCalledTimes(3);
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
