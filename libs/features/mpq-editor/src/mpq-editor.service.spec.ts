import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { ElectronService } from '@keira/shared/common-services';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { Subject } from 'rxjs';
import { MpqError } from './mpq-editor.model';
import { MpqEditorService } from './mpq-editor.service';
import { MpqCallOptions, MpqWorkerService } from './mpq-worker.service';
import { MpqArchiveInfo } from './worker/mpq-protocol';

describe('MpqEditorService', () => {
  const archive = (handle = 1, files: string[] = []): MpqArchiveInfo => ({
    handle,
    path: `/data/${handle}.MPQ`,
    writable: true,
    maxFileCount: 1024,
    files: files.map((name) => ({ name, size: 1, compressedSize: 1, flags: 0 })),
  });

  function setup({ isElectron = true } = {}) {
    const exited = new Subject<void>();
    const call = vi.fn((_method: string, _params: unknown, _options?: MpqCallOptions): Promise<unknown> => Promise.resolve(null));
    TestBed.configureTestingModule({
      imports: [TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        { provide: MpqWorkerService, useValue: { call, exited$: exited } },
        { provide: ElectronService, useValue: { isElectron: () => isElectron } },
      ],
    });
    return { service: TestBed.inject(MpqEditorService), call, exited };
  }

  it('knows whether it runs in Electron', () => {
    expect(setup().service.isElectron()).toBe(true);
    TestBed.resetTestingModule();
    expect(setup({ isElectron: false }).service.isElectron()).toBe(false);
  });

  it('opens an archive, closing the one open before, and shows busy meanwhile', async () => {
    const { service, call } = setup();
    call.mockResolvedValueOnce(archive(1));
    await service.open('/data/1.MPQ', false);
    expect(service.archive()?.handle).toBe(1);

    let resolve!: (value: unknown) => void;
    call.mockImplementation((method) => (method === 'open' ? new Promise((res) => (resolve = res)) : Promise.resolve(null)));
    const opening = service.open('/data/2.MPQ', true);
    await Promise.resolve();
    await Promise.resolve();

    expect(call).toHaveBeenCalledWith('close', { handle: 1 });
    expect(service.archive()).toBeUndefined();
    expect(service.busy()).toEqual({ label: 'MPQ_EDITOR.BUSY.OPENING', abort: undefined });
    resolve(archive(2));
    await opening;
    expect(call).toHaveBeenLastCalledWith('open', { path: '/data/2.MPQ', writable: true });
    expect(service.archive()?.handle).toBe(2);
    expect(service.busy()).toBeUndefined();
  });

  it('creates a patch', async () => {
    const { service, call } = setup();
    call.mockResolvedValue(archive(3));

    await service.create('/data/patch-4.MPQ');

    expect(call).toHaveBeenCalledWith('create', { path: '/data/patch-4.MPQ' });
    expect(service.archive()?.handle).toBe(3);
  });

  it('clears busy when an operation fails', async () => {
    const { service, call } = setup();
    call.mockRejectedValue(new MpqError({ codeName: 'ERROR_BAD_FORMAT', message: 'bad' }));

    await expect(service.open('/x', false)).rejects.toBeInstanceOf(MpqError);
    expect(service.busy()).toBeUndefined();
  });

  describe('with an open archive', () => {
    async function opened() {
      const context = setup();
      context.call.mockResolvedValueOnce(archive(5, ['a.txt']));
      await context.service.open('/data/5.MPQ', true);
      return context;
    }

    it('reads a file', async () => {
      const { service, call } = await opened();
      call.mockResolvedValue(new Uint8Array([1]));

      expect(await service.read('a.txt')).toEqual(new Uint8Array([1]));
      expect(call).toHaveBeenLastCalledWith('read', { handle: 5, name: 'a.txt' });
    });

    it('extracts with progress and can be cancelled', async () => {
      const { service, call } = await opened();
      let options!: MpqCallOptions;
      let resolve!: (value: unknown) => void;
      call.mockImplementation((_method, _params, callOptions) => {
        options = callOptions as MpqCallOptions;
        return new Promise((res) => (resolve = res));
      });

      const extracting = service.extract(['a.txt'], '/out');
      options.onProgress?.({ done: 0, total: 1, name: 'a.txt' });
      expect(service.busy()).toEqual({
        label: 'MPQ_EDITOR.BUSY.EXTRACTING',
        abort: expect.any(AbortController),
        progress: { done: 0, total: 1, name: 'a.txt' },
      });
      service.cancel();
      expect(options.signal?.aborted).toBe(true);
      resolve({ extracted: 0, failed: [], cancelled: true });

      expect(await extracting).toEqual({ extracted: 0, failed: [], cancelled: true });
      expect(call).toHaveBeenCalledWith('extract', { handle: 5, names: ['a.txt'], destination: '/out' }, expect.anything());
      service.cancel(); // nothing running: no-op
    });

    it.each([
      [
        'add',
        (s: MpqEditorService) => s.add([{ source: '/b', name: 'b.txt' }]),
        'add',
        { handle: 5, files: [{ source: '/b', name: 'b.txt' }] },
      ],
      ['remove', (s: MpqEditorService) => s.remove(['a.txt']), 'remove', { handle: 5, names: ['a.txt'] }],
      ['rename', (s: MpqEditorService) => s.rename('a.txt', 'b.txt'), 'rename', { handle: 5, from: 'a.txt', to: 'b.txt' }],
      ['compact', (s: MpqEditorService) => s.compact(), 'compact', { handle: 5 }],
      ['addListFile', (s: MpqEditorService) => s.addListFile('/list.txt'), 'addListFile', { handle: 5, path: '/list.txt' }],
    ])('%s updates the archive', async (_name, run, method, params) => {
      const { service, call } = await opened();
      const updated = archive(5, ['b.txt']);
      call.mockResolvedValue(method === 'add' ? { archive: updated, added: 1, cancelled: false } : updated);

      await run(service);

      expect(call).toHaveBeenCalledWith(method, params, ...(method === 'add' ? [expect.anything()] : []));
      expect(service.archive()).toEqual(updated);
    });

    it('lists the files an extraction would replace', async () => {
      const { service, call } = await opened();
      call.mockResolvedValue(['a.txt']);

      expect(await service.existing(['a.txt', 'b.txt'], '/out')).toEqual(['a.txt']);
      expect(call).toHaveBeenLastCalledWith('existing', { names: ['a.txt', 'b.txt'], destination: '/out' });
    });

    it('lists the files an add wrote before it failed, then reports the failure', async () => {
      const { service, call } = await opened();
      const updated = archive(5, ['a.txt', 'b.txt']);
      call.mockResolvedValue({ archive: updated, added: 1, cancelled: false, error: { codeName: 'ERROR_FILE_NOT_FOUND', message: '/c' } });

      await expect(service.add([])).rejects.toEqual(expect.objectContaining({ codeName: 'ERROR_FILE_NOT_FOUND', message: '/c' }));
      expect(service.archive()).toEqual(updated);
    });

    it('forgets the archive when the utility process exits', async () => {
      const { service, exited } = await opened();

      exited.next();

      expect(service.archive()).toBeUndefined();
      expect(service.busy()).toBeUndefined();
    });
  });

  it('scans folders, lists and merges sources', async () => {
    const { service, call } = setup();
    const sources = [{ kind: 'mpq' as const, path: '/a.MPQ' }];

    call.mockResolvedValueOnce([{ source: '/f/a', name: 'a' }]);
    expect(await service.scanFolder('/f')).toEqual([{ source: '/f/a', name: 'a' }]);
    call.mockResolvedValueOnce([['a']]);
    expect(await service.listSources(sources)).toEqual([['a']]);
    call.mockResolvedValueOnce({ path: '/m.MPQ', files: 1, conflicts: 0, cancelled: false });
    expect((await service.merge(sources, '/m.MPQ')).path).toBe('/m.MPQ');
    expect(call).toHaveBeenCalledWith('merge', { sources, output: '/m.MPQ' }, expect.objectContaining({ signal: expect.anything() }));
  });

  describe('checkAvailable', () => {
    it('stays available when the utility process answers, and asks only once', async () => {
      const { service, call } = setup();

      await service.checkAvailable();
      await service.checkAvailable();

      expect(call).toHaveBeenCalledTimes(1);
      expect(call).toHaveBeenCalledWith('ping', {});
      expect(service.unavailable()).toBeUndefined();
    });

    it('keeps the translated reason when StormLib cannot load', async () => {
      const { service, call } = setup();
      const instant = vi.spyOn(TestBed.inject(TranslateService), 'instant').mockImplementation((key) => `t(${key})`);
      call.mockRejectedValueOnce(new MpqError({ codeName: 'STORMLIB_UNAVAILABLE', message: 'GLIBC_2.33 not found' }));

      await service.checkAvailable();

      expect(service.unavailable()).toBe('t(MPQ_EDITOR.ERRORS.STORMLIB_UNAVAILABLE)');
      expect(instant).toHaveBeenCalledWith('MPQ_EDITOR.ERRORS.STORMLIB_UNAVAILABLE', { message: 'GLIBC_2.33 not found' });
    });

    it.each([new MpqError({ codeName: 'WORKER_EXITED', message: 'exited' }), new Error('other')])(
      'ignores any other failure: %s',
      async (error) => {
        const { service, call } = setup();
        call.mockRejectedValueOnce(error);

        await service.checkAvailable();

        expect(service.unavailable()).toBeUndefined();
      },
    );
  });

  it('closing with nothing open does nothing', async () => {
    const { service, call } = setup();

    await service.close();

    expect(call).not.toHaveBeenCalled();
  });

  it('translates errors by their name, falling back to the raw message', () => {
    const { service } = setup();
    const instant = vi.spyOn(TestBed.inject(TranslateService), 'instant').mockImplementation((key) => `t(${key})`);

    expect(service.errorMessage(new MpqError({ codeName: 'ERROR_DISK_FULL', message: 'm' }))).toBe('t(MPQ_EDITOR.ERRORS.ERROR_DISK_FULL)');
    expect(instant).toHaveBeenLastCalledWith('MPQ_EDITOR.ERRORS.ERROR_DISK_FULL', { message: 'm' });
    service.errorMessage(new MpqError({ codeName: 'ERROR_NEGATIVE_SEEK', message: 'seek' }));
    expect(instant).toHaveBeenLastCalledWith('MPQ_EDITOR.ERRORS.UNKNOWN', { message: 'seek' });
    service.errorMessage(new Error('plain'));
    expect(instant).toHaveBeenLastCalledWith('MPQ_EDITOR.ERRORS.UNKNOWN', { message: 'Error: plain' });
  });
});
