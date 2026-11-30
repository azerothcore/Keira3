import { vi } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import { createRequire } from 'module';
import * as path from 'path';
import * as stormlib from '@jamiephan/stormlib';
import { extractPath, loadStormLib, MIN_FILE_COUNT, MpqWorker, MpqWorkerError, toErrorInfo, UnavailableMpqWorker } from './mpq-worker';
import { MpqErrorInfo, MpqFileEntry, MpqMethod, MpqParams, MpqResponse, MpqResult } from './mpq-protocol';

// Runs the real StormLib binding (a prebuilt N-API module) on archives in a temporary folder.
describe('MpqWorker', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keira-mpq-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const at = (...parts: string[]) => path.join(dir, ...parts);
  const write = (name: string, content: string | Buffer) => {
    fs.mkdirSync(path.dirname(at(name)), { recursive: true });
    fs.writeFileSync(at(name), content);
    return at(name);
  };
  const names = (archive: { files: MpqFileEntry[] }) => archive.files.map((file) => file.name).sort((a, b) => a.localeCompare(b));
  /** Compresses well: if only the first 4 KB sector were compressed, most of it would be stored raw. */
  const longText = (seed: string) => `${seed}\n`.repeat(20_000);

  function setup(storm: typeof stormlib = stormlib, fileSystem: typeof fs = fs) {
    const responses: MpqResponse[] = [];
    const worker = new MpqWorker(storm, fileSystem, path, (response) => responses.push(response));
    let nextId = 0;

    const start = <M extends MpqMethod>(method: M, params: MpqParams<M>) => {
      const id = ++nextId;
      const done = worker.handle({ id, method, params }).then(() => {
        const response = responses.find((candidate) => candidate.id === id && !('progress' in candidate)) as MpqResponse;
        return response;
      });
      return { id, done };
    };
    const call = async <M extends MpqMethod>(method: M, params: MpqParams<M>): Promise<MpqResult<M>> => {
      const response = await start(method, params).done;
      if ('error' in response) {
        throw response.error;
      }
      return (response as { result: MpqResult<M> }).result;
    };
    const fail = async <M extends MpqMethod>(method: M, params: MpqParams<M>): Promise<MpqErrorInfo> => {
      const response = await start(method, params).done;
      return (response as { error: MpqErrorInfo }).error;
    };
    const cancel = (id: number) => worker.handle({ id, cancel: true });
    const progress = (id: number) => responses.filter((response) => response.id === id && 'progress' in response);

    return { worker, call, fail, start, cancel, progress };
  }

  /** A new patch with the given files (name → content), closed again. */
  async function patch(name: string, files: Record<string, string>) {
    const { call } = setup();
    const archive = await call('create', { path: at(name) });
    const entries = Object.entries(files).map(([file, content], i) => ({ source: write(`src-${name}/${i}`, content), name: file }));
    await call('add', { handle: archive.handle, files: entries });
    await call('close', { handle: archive.handle });
    return at(name);
  }

  describe('create', () => {
    it('writes an empty v2 archive with room for at least MIN_FILE_COUNT files', async () => {
      const { call } = setup();

      const archive = await call('create', { path: at('patch-4.MPQ') });

      expect(archive).toEqual({ handle: 1, path: at('patch-4.MPQ'), writable: true, maxFileCount: expect.any(Number), files: [] });
      expect(archive.maxFileCount).toBeGreaterThanOrEqual(MIN_FILE_COUNT);
      await call('close', { handle: archive.handle });
      const header = fs.readFileSync(at('patch-4.MPQ'));
      expect(header.subarray(0, 4).toString('latin1')).toBe('MPQ\x1a');
      expect(header.readUInt16LE(12)).toBe(1); // format version 1 = MPQ v2
    });

    it('never replaces an existing file', async () => {
      const { fail } = setup();
      write('patch-4.MPQ', 'keep me');

      expect(await fail('create', { path: at('patch-4.MPQ') })).toEqual({ codeName: 'ERROR_ALREADY_EXISTS', message: at('patch-4.MPQ') });
      expect(fs.readFileSync(at('patch-4.MPQ'), 'utf8')).toBe('keep me');
    });
  });

  describe('add, read, rename, remove, compact', () => {
    it('adds files zlib-compressed on every sector and unencrypted, reporting progress', async () => {
      const { call, start, progress } = setup();
      const { handle } = await call('create', { path: at('p.MPQ') });

      const { id, done } = start('add', {
        handle,
        files: [
          { source: write('in/Spell.dbc', longText('spell')), name: 'DBFilesClient/Spell.dbc' },
          { source: write('in/readme.txt', 'hello'), name: 'readme.txt' },
        ],
      });
      const response = (await done) as { result: MpqResult<'add'> };

      expect(response.result.added).toBe(2);
      expect(response.result.cancelled).toBe(false);
      const byName = (name: string) => response.result.archive.files.find((file) => file.name === name);
      const dbc = byName('DBFilesClient\\Spell.dbc') as MpqFileEntry;
      expect(dbc).toEqual({
        name: 'DBFilesClient\\Spell.dbc',
        size: 120_000,
        compressedSize: expect.any(Number),
        flags: expect.any(Number),
      });
      expect(dbc.compressedSize).toBeLessThan(5_000);
      expect(dbc.flags & stormlib.MPQ_FILE_COMPRESS).toBeTruthy();
      expect(dbc.flags & stormlib.MPQ_FILE_ENCRYPTED).toBe(0);
      expect(byName('readme.txt')).toBeTruthy();
      expect(progress(id)[0]).toEqual({ id, progress: { done: 0, total: 2, name: 'DBFilesClient/Spell.dbc' } });
      expect(Buffer.from(await call('read', { handle, name: 'DBFilesClient\\Spell.dbc' })).toString()).toBe(longText('spell'));
    });

    it('replaces a file added again, whatever the case of its name', async () => {
      const { call } = setup();
      const { handle } = await call('create', { path: at('p.MPQ') });
      await call('add', { handle, files: [{ source: write('a', 'old'), name: 'Dir\\File.txt' }] });

      const { archive } = await call('add', { handle, files: [{ source: write('b', 'new'), name: 'DIR\\FILE.TXT' }] });

      expect(archive.files).toHaveLength(1);
      expect(Buffer.from(await call('read', { handle, name: 'dir\\file.txt' })).toString()).toBe('new');
    });

    it.each(['', '  /  ', '(listfile)', '(ATTRIBUTES)'])('rejects the file name %j', async (name) => {
      const { call } = setup();
      const { handle } = await call('create', { path: at('p.MPQ') });

      expect((await call('add', { handle, files: [{ source: write('a', 'x'), name }] })).error).toEqual({
        codeName: 'ERROR_INVALID_PARAMETER',
        message: `Invalid file name: "${name}"`,
      });
    });

    it('stops at the first file it cannot add, listing the files added before it', async () => {
      const { call } = setup();
      const { handle } = await call('create', { path: at('p.MPQ') });

      const result = await call('add', {
        handle,
        files: [
          { source: write('a', 'a'), name: 'a.txt' },
          { source: at('missing'), name: 'b.txt' },
          { source: write('c', 'c'), name: 'c.txt' },
        ],
      });

      expect(result).toEqual({ archive: expect.any(Object), added: 1, cancelled: false, error: expect.any(Object) });
      expect(names(result.archive)).toEqual(['a.txt']);
    });

    it('renames, refusing to overwrite another file but allowing a change of case', async () => {
      const { call, fail } = setup();
      const { handle } = await call('create', { path: at('p.MPQ') });
      await call('add', {
        handle,
        files: [
          { source: write('a', 'a'), name: 'a.txt' },
          { source: write('b', 'b'), name: 'b.txt' },
        ],
      });

      expect(names(await call('rename', { handle, from: 'a.txt', to: 'Sub/c.txt' }))).toEqual(['b.txt', 'Sub\\c.txt']);
      expect(await fail('rename', { handle, from: 'Sub\\c.txt', to: 'B.TXT' })).toEqual({
        codeName: 'ERROR_ALREADY_EXISTS',
        message: 'B.TXT',
      });
      expect(names(await call('rename', { handle, from: 'b.txt', to: 'B.txt' }))).toEqual(['B.txt', 'Sub\\c.txt']);
      expect(Buffer.from(await call('read', { handle, name: 'B.txt' })).toString()).toBe('b');
    });

    it('removes files, keeps the change after reopening, and compacts', async () => {
      const { call } = setup();
      const { handle } = await call('create', { path: at('p.MPQ') });
      await call('add', {
        handle,
        files: [
          { source: write('big', crypto.getRandomValues(new Uint8Array(60_000)).join(',')), name: 'big.bin' },
          { source: write('small', 'small'), name: 'small.txt' },
        ],
      });

      expect((await call('remove', { handle, names: ['big.bin'] })).files.map((f) => f.name)).toEqual(['small.txt']);
      const before = fs.statSync(at('p.MPQ')).size;
      expect((await call('compact', { handle })).files).toHaveLength(1);
      expect(fs.statSync(at('p.MPQ')).size).toBeLessThan(before);

      await call('close', { handle });
      const reopened = await call('open', { path: at('p.MPQ'), writable: false });
      expect(reopened.files.map((f) => f.name)).toEqual(['small.txt']);
    });
  });

  it('answers a ping', async () => {
    expect(await setup().call('ping', {})).toBeNull();
  });

  describe('open', () => {
    it('opens read-only by default: every change is refused and the file is untouched', async () => {
      const archivePath = await patch('p.MPQ', { 'a.txt': 'a' });
      const before = fs.readFileSync(archivePath);
      const { call, fail } = setup();

      const archive = await call('open', { path: archivePath, writable: false });

      expect(archive.writable).toBe(false);
      expect(archive.files.map((file) => file.name)).toEqual(['a.txt']); // no (listfile) nor (attributes)
      const denied = { codeName: 'ERROR_ACCESS_DENIED', message: `${archivePath} is open read-only` };
      expect(await fail('add', { handle: archive.handle, files: [{ source: write('b', 'b'), name: 'b.txt' }] })).toEqual(denied);
      expect(await fail('remove', { handle: archive.handle, names: ['a.txt'] })).toEqual(denied);
      expect(await fail('rename', { handle: archive.handle, from: 'a.txt', to: 'c.txt' })).toEqual(denied);
      expect(await fail('compact', { handle: archive.handle })).toEqual(denied);
      await call('close', { handle: archive.handle });
      expect(fs.readFileSync(archivePath).equals(before)).toBe(true);
    });

    it('opens an existing archive for writing when asked', async () => {
      const archivePath = await patch('p.MPQ', { 'a.txt': 'a' });
      const { call } = setup();

      const { handle } = await call('open', { path: archivePath, writable: true });
      await call('add', { handle, files: [{ source: write('b', 'b'), name: 'b.txt' }] });
      await call('close', { handle });

      expect(names(await call('open', { path: archivePath, writable: false }))).toEqual(['a.txt', 'b.txt']);
    });

    it('reports a file that is not an MPQ, a missing file and an unknown handle', async () => {
      const { fail } = setup();

      expect((await fail('open', { path: write('x.MPQ', 'not an archive'), writable: false })).codeName).toBe('ERROR_BAD_FORMAT');
      expect((await fail('open', { path: at('missing.MPQ'), writable: false })).codeName).toBe('ERROR_FILE_NOT_FOUND');
      expect(await fail('read', { handle: 42, name: 'a' })).toEqual({
        codeName: 'ERROR_INVALID_HANDLE',
        message: 'No open archive with handle 42',
      });
    });

    it('adds the names of an external listfile, and reports one it cannot read', async () => {
      const archivePath = await patch('p.MPQ', { 'a.txt': 'a' });
      const { call, fail } = setup();
      const { handle } = await call('open', { path: archivePath, writable: false });

      expect((await call('addListFile', { handle, path: write('list.txt', 'a.txt\r\n') })).files).toHaveLength(1);
      expect(await fail('addListFile', { handle, path: at('missing.txt') })).toEqual({
        codeName: 'UNKNOWN',
        message: expect.stringContaining(`Could not read the listfile ${at('missing.txt')}`),
      });
    });
  });

  describe('extract', () => {
    it('keeps the in-archive folders and reports the files it could not extract', async () => {
      const archivePath = await patch('p.MPQ', { 'Interface\\Icons\\a.txt': 'icon', 'b.txt': 'b', '..\\evil.txt': 'evil' });
      const { call } = setup();
      const { handle } = await call('open', { path: archivePath, writable: false });

      const result = await call('extract', {
        handle,
        names: ['Interface\\Icons\\a.txt', 'b.txt', 'missing.txt', '..\\evil.txt'],
        destination: at('out'),
      });

      expect(result).toEqual({ extracted: 2, failed: ['missing.txt', '..\\evil.txt'], cancelled: false });
      expect(fs.readFileSync(at('out', 'Interface', 'Icons', 'a.txt'), 'utf8')).toBe('icon');
      expect(fs.readFileSync(at('out', 'b.txt'), 'utf8')).toBe('b');
      expect(fs.existsSync(at('evil.txt'))).toBe(false);
    });

    it('lists the names whose file already exists in the destination', async () => {
      const { call } = setup();
      write('out/Interface/a.blp', 'old');

      expect(
        await call('existing', { names: ['Interface\\a.blp', 'Interface\\b.blp', '..\\out\\Interface\\a.blp'], destination: at('out') }),
      ).toEqual(['Interface\\a.blp']);
    });

    it('stops between two files when cancelled', async () => {
      const archivePath = await patch('p.MPQ', { 'a.txt': 'a', 'b.txt': 'b' });
      const { call, start, cancel } = setup();
      const { handle } = await call('open', { path: archivePath, writable: false });

      const { id, done } = start('extract', { handle, names: ['a.txt', 'b.txt'], destination: at('out') });
      await cancel(id);

      expect(await done).toEqual({ id, result: { extracted: 0, failed: [], cancelled: true } });
    });
  });

  it('stops adding when cancelled, keeping the archive valid', async () => {
    const { call, start, cancel } = setup();
    const { handle } = await call('create', { path: at('p.MPQ') });

    const { id, done } = start('add', { handle, files: [{ source: write('a', 'a'), name: 'a.txt' }] });
    await cancel(id);

    expect(await done).toEqual({ id, result: { archive: expect.objectContaining({ files: [] }), added: 0, cancelled: true } });
  });

  it('ignores a cancel for a request that is not running', async () => {
    const { worker, cancel } = setup();

    await cancel(99);

    await expect(worker.dispose()).resolves.toBeUndefined();
  });

  describe('folders and merge', () => {
    it('lists a folder with in-archive names, skipping internal file names', async () => {
      write('loose/DBFilesClient/Spell.dbc', 'dbc');
      write('loose/b.txt', 'b');
      write('loose/a.txt', 'a');
      write('loose/(listfile)', 'x');
      const { call } = setup();

      expect(await call('scanFolder', { folder: at('loose') })).toEqual([
        { source: at('loose', 'DBFilesClient', 'Spell.dbc'), name: 'DBFilesClient\\Spell.dbc' },
        { source: at('loose', 'a.txt'), name: 'a.txt' },
        { source: at('loose', 'b.txt'), name: 'b.txt' },
      ]);
    });

    it('lists the names of MPQ and folder sources', async () => {
      const archivePath = await patch('a.MPQ', { 'x.txt': 'x' });
      write('loose/y.txt', 'y');
      const { call } = setup();

      expect(
        await call('listSources', {
          sources: [
            { kind: 'mpq', path: archivePath },
            { kind: 'folder', path: at('loose') },
          ],
        }),
      ).toEqual([['x.txt'], ['y.txt']]);
    });

    it('merges sources into a new archive, a later source overriding an earlier one', async () => {
      const first = await patch('a.MPQ', { 'Interface\\one.txt': 'from A', 'only-a.txt': longText('a') });
      write('loose/INTERFACE/ONE.txt', 'from the folder');
      write('loose/only-folder.txt', 'folder');
      const third = await patch('c.MPQ', { 'interface\\one.txt': 'from C' });
      const { call, start, progress } = setup();

      const { id, done } = start('merge', {
        sources: [
          { kind: 'mpq', path: first },
          { kind: 'folder', path: at('loose') },
          { kind: 'mpq', path: third },
        ],
        output: at('merged.MPQ'),
      });

      expect(await done).toEqual({ id, result: { path: at('merged.MPQ'), files: 3, conflicts: 1, cancelled: false } });
      expect(progress(id)).not.toHaveLength(0);
      const { handle, files } = await call('open', { path: at('merged.MPQ'), writable: false });
      expect(files.map((file) => file.name).sort()).toEqual(['interface\\one.txt', 'only-a.txt', 'only-folder.txt']);
      expect(Buffer.from(await call('read', { handle, name: 'Interface\\One.txt' })).toString()).toBe('from C');
      expect(Buffer.from(await call('read', { handle, name: 'only-a.txt' })).toString()).toBe(longText('a'));
      expect(Buffer.from(await call('read', { handle, name: 'only-folder.txt' })).toString()).toBe('folder');
      // sources are closed: they can be removed (Windows would refuse an open file)
      fs.rmSync(first);
      fs.rmSync(third);
    });

    it('never replaces an existing output', async () => {
      const first = await patch('a.MPQ', { 'x.txt': 'x' });
      const { fail } = setup();

      expect((await fail('merge', { sources: [{ kind: 'mpq', path: first }], output: first })).codeName).toBe('ERROR_ALREADY_EXISTS');
      expect(fs.existsSync(first)).toBe(true);
    });

    it('deletes the output when cancelled', async () => {
      const first = await patch('a.MPQ', { 'x.txt': 'x' });
      const { start, cancel } = setup();

      const { id, done } = start('merge', { sources: [{ kind: 'mpq', path: first }], output: at('merged.MPQ') });
      await cancel(id);

      expect(await done).toEqual({ id, result: { path: at('merged.MPQ'), files: 0, conflicts: 0, cancelled: true } });
      expect(fs.existsSync(at('merged.MPQ'))).toBe(false);
    });

    it('writes no output when cancelled while reading empty sources', async () => {
      fs.mkdirSync(at('empty'));
      const { start, cancel } = setup();

      const { id, done } = start('merge', { sources: [{ kind: 'folder', path: at('empty') }], output: at('merged.MPQ') });
      await cancel(id);

      expect(await done).toEqual({ id, result: { path: at('merged.MPQ'), files: 0, conflicts: 0, cancelled: true } });
      expect(fs.existsSync(at('merged.MPQ'))).toBe(false);
    });

    it('stops a running merge and deletes its output when the renderer goes away', async () => {
      const first = await patch('a.MPQ', { 'x.txt': 'x' });
      const { worker, start } = setup();

      const { id, done } = start('merge', { sources: [{ kind: 'mpq', path: first }], output: at('merged.MPQ') });
      await worker.dispose();

      expect(await done).toEqual({ id, result: { path: at('merged.MPQ'), files: 0, conflicts: 0, cancelled: true } });
      expect(fs.existsSync(at('merged.MPQ'))).toBe(false);
    });

    it('takes a file and its name from the same entry when a folder has names that differ only in case', async () => {
      write('loose/A.txt', 'upper');
      write('loose/a.txt', 'lower');
      if (fs.readdirSync(at('loose')).length < 2) {
        return; // a case-insensitive file system (macOS, Windows) holds only one of them
      }
      const { call } = setup();

      await call('merge', { sources: [{ kind: 'folder', path: at('loose') }], output: at('merged.MPQ') });
      const merged = await call('open', { path: at('merged.MPQ'), writable: false });

      expect(names(merged)).toEqual(['A.txt']);
      expect(Buffer.from(await call('read', { handle: merged.handle, name: 'A.txt' })).toString()).toBe('upper');
    });
  });

  describe('with a fake binding', () => {
    const diskFull = Object.assign(new Error('full'), { code: 28, codeName: 'ERROR_DISK_FULL' });

    function fakeArchive(files: { name: string }[] = []) {
      return {
        findFiles: vi.fn(() => files.map((file) => ({ ...file, fileSize: 1, compSize: 1, fileFlags: 0 }))),
        getMaxFileCount: vi.fn(() => 8),
        setMaxFileCount: vi.fn(),
        addFileEx: vi.fn(),
        addBuffer: vi.fn(),
        readFile: vi.fn(() => Buffer.from('data')),
        flush: vi.fn(),
        close: vi.fn(),
      };
    }

    function fakeStorm(archive: ReturnType<typeof fakeArchive>, source = fakeArchive([{ name: 'a.txt' }])) {
      return {
        ...stormlib,
        Archive: { create: vi.fn(() => archive), open: vi.fn(() => source) },
      } as unknown as typeof stormlib;
    }

    it('grows the hash table before adding more files than it holds', async () => {
      const archive = fakeArchive();
      const { call } = setup(fakeStorm(archive));
      const { handle } = await call('create', { path: at('p.MPQ') });
      const files = Array.from({ length: 6 }, (_, i) => ({ source: 'src', name: `f${i}` }));

      await call('add', { handle, files });

      expect(archive.setMaxFileCount).toHaveBeenCalledWith(MIN_FILE_COUNT);
      expect(archive.addFileEx).toHaveBeenCalledTimes(6);
    });

    it('grows a full hash table and retries the file (StormLib reports it as ERROR_DISK_FULL)', async () => {
      const archive = fakeArchive();
      archive.addFileEx.mockImplementationOnce(() => {
        throw diskFull;
      });
      const { call } = setup(fakeStorm(archive));
      const { handle } = await call('create', { path: at('p.MPQ') });

      expect((await call('add', { handle, files: [{ source: 'src', name: 'a' }] })).added).toBe(1);
      expect(archive.setMaxFileCount).toHaveBeenCalledWith(16);
      expect(archive.addFileEx).toHaveBeenCalledTimes(2);
    });

    it('reports other write errors, flushing what was added before', async () => {
      const archive = fakeArchive();
      archive.addFileEx.mockImplementationOnce(() => {
        throw Object.assign(new Error('nope'), { codeName: 'ERROR_FILE_NOT_FOUND' });
      });
      const { call } = setup(fakeStorm(archive));
      const { handle } = await call('create', { path: at('p.MPQ') });

      expect((await call('add', { handle, files: [{ source: 'src', name: 'a' }] })).error).toEqual({
        codeName: 'ERROR_FILE_NOT_FOUND',
        message: 'nope',
      });
      expect(archive.flush).toHaveBeenCalled();
    });

    it('deletes the merge output when writing its tables fails (close() would hide it)', async () => {
      const target = fakeArchive();
      target.flush.mockImplementation(() => {
        throw new Error('tables');
      });
      const rmSync = vi.fn();
      const { fail } = setup(fakeStorm(target), { ...fs, rmSync } as typeof fs);
      const output = at('merged.MPQ');

      expect(await fail('merge', { sources: [{ kind: 'mpq', path: 'a.MPQ' }], output })).toEqual({
        codeName: 'UNKNOWN',
        message: 'tables',
      });
      expect(target.close).toHaveBeenCalled();
      expect(rmSync).toHaveBeenCalledWith(output, { force: true });
    });

    it('lets a running add stop and flush before dispose closes its archive', async () => {
      const archive = fakeArchive();
      const { worker, call, start } = setup(fakeStorm(archive));
      const { handle } = await call('create', { path: at('a.MPQ') });

      const { done } = start('add', { handle, files: [{ source: 'src', name: 'a' }] });
      await worker.dispose();

      expect(await done).toEqual({ id: 2, result: expect.objectContaining({ added: 0, cancelled: true }) });
      expect(archive.flush.mock.invocationCallOrder[0]).toBeLessThan(archive.close.mock.invocationCallOrder[0]);
      expect(archive.close).toHaveBeenCalledTimes(1);
    });

    it('deletes a half-written merge output when adding a file fails', async () => {
      const target = fakeArchive();
      target.addBuffer.mockImplementation(() => {
        throw new Error('broken');
      });
      const source = fakeArchive([{ name: 'a.txt' }]);
      const rmSync = vi.fn();
      const { fail } = setup(fakeStorm(target, source), { ...fs, rmSync } as typeof fs);
      const output = at('merged.MPQ');

      expect(await fail('merge', { sources: [{ kind: 'mpq', path: 'a.MPQ' }], output })).toEqual({
        codeName: 'UNKNOWN',
        message: 'broken',
      });
      expect(target.close).toHaveBeenCalled();
      expect(source.close).toHaveBeenCalled();
      expect(rmSync).toHaveBeenCalledWith(output, { force: true });
    });

    it('closes every archive on dispose', async () => {
      const archive = fakeArchive();
      const source = fakeArchive();
      const { worker, call, fail } = setup(fakeStorm(archive, source));
      await call('create', { path: at('a.MPQ') });
      await call('open', { path: at('b.MPQ'), writable: false });

      await Promise.all([worker.dispose(), worker.dispose()]);

      expect(archive.close).toHaveBeenCalledTimes(1);
      expect(source.close).toHaveBeenCalledTimes(1);
      expect((await fail('read', { handle: 1, name: 'a' })).codeName).toBe('ERROR_INVALID_HANDLE');
    });
  });
});

describe('loadStormLib', () => {
  it('returns the binding when it loads', () => {
    expect(loadStormLib(() => stormlib)).toBe(stormlib);
  });

  it('returns why a native module that cannot load failed, instead of throwing', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keira-mpq-'));
    try {
      const binding = path.join(dir, 'stormlib.node');
      fs.writeFileSync(binding, 'not a shared library');
      const error = loadStormLib(() => createRequire(import.meta.url)(binding)) as MpqErrorInfo;

      expect(error.codeName).toBe('STORMLIB_UNAVAILABLE');
      expect(error.message).toContain(binding);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('trims the reason', () => {
    expect(
      loadStormLib(() => {
        throw new Error('No native build was found for platform=linux arch=riscv64\n');
      }),
    ).toEqual({ codeName: 'STORMLIB_UNAVAILABLE', message: 'No native build was found for platform=linux arch=riscv64' });
  });
});

describe('UnavailableMpqWorker', () => {
  const error = { codeName: 'STORMLIB_UNAVAILABLE', message: 'GLIBC_2.33 not found' };

  it('answers every request with the reason and ignores cancels', async () => {
    const responses: MpqResponse[] = [];
    const worker = new UnavailableMpqWorker(error, (response) => responses.push(response));

    worker.handle({ id: 1, method: 'ping', params: {} });
    worker.handle({ id: 2, method: 'open', params: { path: '/a.MPQ', writable: false } });
    worker.handle({ id: 2, cancel: true });
    await worker.dispose();

    expect(responses).toEqual([
      { id: 1, error },
      { id: 2, error },
    ]);
  });
});

describe('toErrorInfo', () => {
  it.each([
    [new MpqWorkerError('ERROR_ACCESS_DENIED', 'read-only'), { codeName: 'ERROR_ACCESS_DENIED', message: 'read-only' }],
    [Object.assign(new Error('no such file'), { code: 'ENOENT' }), { codeName: 'ERROR_FILE_NOT_FOUND', message: 'no such file' }],
    [Object.assign(new Error('no space'), { code: 'ENOSPC' }), { codeName: 'ERROR_DISK_FULL', message: 'no space' }],
    [Object.assign(new Error('odd'), { code: 'EODD' }), { codeName: 'UNKNOWN', message: 'odd' }],
    [Object.assign(new Error('numeric'), { code: 5 }), { codeName: 'UNKNOWN', message: 'numeric' }],
    ['plain text', { codeName: 'UNKNOWN', message: 'plain text' }],
    [null, { codeName: 'UNKNOWN', message: 'null' }],
  ])('%#', (error, expected) => {
    expect(toErrorInfo(error)).toEqual(expected);
  });
});

describe('extractPath', () => {
  const root = path.resolve('/out');

  it.each([
    ['Interface\\Icons\\a.blp', path.join(root, 'Interface', 'Icons', 'a.blp')],
    ['.\\a.txt', path.join(root, 'a.txt')],
    ['..\\a.txt', undefined],
    ['C:\\a.txt', undefined],
    ['', undefined],
    ['.', undefined],
  ])('%j', (name, expected) => {
    expect(extractPath(path, root, name)).toBe(expected);
  });

  it('extracts into the root of a file system or drive', () => {
    expect(extractPath(path.posix, '/', 'Interface\\a.blp')).toBe('/Interface/a.blp');
    expect(extractPath(path.win32, 'C:\\', 'Interface\\a.blp')).toBe('C:\\Interface\\a.blp');
  });

  it('refuses a Windows drive-relative name that would leave the folder', () => {
    expect(extractPath(path.win32, 'C:\\out', 'D:x\\a.txt')).toBeUndefined();
  });
});
