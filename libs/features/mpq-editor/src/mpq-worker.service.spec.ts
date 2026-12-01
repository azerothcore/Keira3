import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ElectronService } from '@keira/shared/common-services';
import { MpqError } from './mpq-editor.model';
import { MpqWorkerService } from './mpq-worker.service';
import { MpqResponse } from './worker/mpq-protocol';

describe('MpqWorkerService', () => {
  /** `answerConnect` false: the port arrives only when the test calls `answer()`. */
  function setup(answerConnect = true) {
    const ports: { postMessage: ReturnType<typeof vi.fn>; onmessage: ((event: { data: MpqResponse }) => void) | null }[] = [];
    const listeners = new Map<string, (event: unknown) => void>();
    // The main process answers a connect with a new port.
    const answer = () => {
      const port = { postMessage: vi.fn(), onmessage: null };
      ports.push(port);
      listeners.get('mpq:port')?.({ ports: [port] });
    };
    const ipcRenderer = {
      once: vi.fn((channel: string, listener: (event: unknown) => void) => listeners.set(channel, listener)),
      on: vi.fn((channel: string, listener: (event: unknown) => void) => listeners.set(channel, listener)),
      send: vi.fn(() => answerConnect && answer()),
    };
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: ElectronService, useValue: { ipcRenderer } }],
    });
    const service = TestBed.inject(MpqWorkerService);
    const respond = (response: MpqResponse, port = ports[ports.length - 1]) => port.onmessage?.({ data: response });
    const exit = () => listeners.get('mpq:exit')?.({});
    return { service, ipcRenderer, ports, respond, exit, answer };
  }

  it('connects once, sends requests with increasing ids and resolves them with their result', async () => {
    const { service, ipcRenderer, ports, respond } = setup();

    const first = service.call('open', { path: '/a.MPQ', writable: false });
    const second = service.call('close', { handle: 1 });
    await Promise.resolve();
    await Promise.resolve();

    expect(ipcRenderer.send).toHaveBeenCalledTimes(1);
    expect(ipcRenderer.send).toHaveBeenCalledWith('mpq:connect');
    expect(ports[0].postMessage.mock.calls).toEqual([
      [{ id: 1, method: 'open', params: { path: '/a.MPQ', writable: false } }],
      [{ id: 2, method: 'close', params: { handle: 1 } }],
    ]);
    respond({ id: 2, result: null });
    respond({ id: 1, result: 'archive' });
    respond({ id: 7, result: 'unknown ids are ignored' });
    expect(await first).toBe('archive');
    expect(await second).toBeNull();
  });

  it('rejects with an MpqError carrying the error name', async () => {
    const { service, respond } = setup();

    const call = service.call('read', { handle: 1, name: 'x' });
    await Promise.resolve();
    await Promise.resolve();
    respond({ id: 1, error: { codeName: 'ERROR_FILE_NOT_FOUND', message: 'gone' } });

    await expect(call).rejects.toEqual(expect.objectContaining({ codeName: 'ERROR_FILE_NOT_FOUND', message: 'gone' }));
    await expect(call).rejects.toBeInstanceOf(MpqError);
  });

  it('reports progress and sends a cancel when aborted', async () => {
    const { service, ports, respond } = setup();
    const onProgress = vi.fn();
    const abort = new AbortController();

    const call = service.call('extract', { handle: 1, names: ['a'], destination: '/out' }, { onProgress, signal: abort.signal });
    await Promise.resolve();
    await Promise.resolve();
    respond({ id: 1, progress: { done: 0, total: 1, name: 'a' } });
    abort.abort();
    respond({ id: 1, result: { extracted: 0, failed: [], cancelled: true } });

    expect(onProgress).toHaveBeenCalledWith({ done: 0, total: 1, name: 'a' });
    expect(ports[0].postMessage).toHaveBeenLastCalledWith({ id: 1, cancel: true });
    expect(await call).toEqual({ extracted: 0, failed: [], cancelled: true });
  });

  it('sends a cancel for a signal aborted while connecting', async () => {
    const { service, ports, answer } = setup(false);
    const abort = new AbortController();

    const call = service.call('merge', { sources: [], output: '/out.MPQ' }, { signal: abort.signal });
    abort.abort();
    answer();
    await Promise.resolve();
    await Promise.resolve();

    expect(ports[0].postMessage.mock.calls).toEqual([
      [{ id: 1, method: 'merge', params: { sources: [], output: '/out.MPQ' } }],
      [{ id: 1, cancel: true }],
    ]);
    ports[0].onmessage?.({ data: { id: 1, result: 'cancelled' } });
    expect(await call).toBe('cancelled');
  });

  it('keeps using a port that arrives after an exit: it comes from the new utility process', async () => {
    const { service, ipcRenderer, ports, respond, exit, answer } = setup(false);

    const open = service.call('open', { path: '/a.MPQ', writable: false });
    exit();
    answer();
    await Promise.resolve();
    await Promise.resolve();
    respond({ id: 1, result: 'archive' });
    expect(await open).toBe('archive');

    const read = service.call('read', { handle: 1, name: 'x' });
    await Promise.resolve();
    await Promise.resolve();

    expect(ipcRenderer.send).toHaveBeenCalledTimes(1);
    expect(ports).toHaveLength(1);
    respond({ id: 2, result: 'bytes' });
    expect(await read).toBe('bytes');
  });

  it('ignores progress without a listener', async () => {
    const { service, respond } = setup();

    const call = service.call('compact', { handle: 1 });
    await Promise.resolve();
    await Promise.resolve();
    respond({ id: 1, progress: { done: 1, total: 2, name: 'a' } });
    respond({ id: 1, result: 'done' });

    expect(await call).toBe('done');
  });

  it('when the utility process exits, rejects pending calls, notifies, and reconnects on the next call', async () => {
    const { service, ipcRenderer, ports, respond, exit } = setup();
    const exited = vi.fn();
    service.exited$.subscribe(exited);

    const pending = service.call('open', { path: '/a.MPQ', writable: false });
    await Promise.resolve();
    await Promise.resolve();
    exit();

    await expect(pending).rejects.toEqual(expect.objectContaining({ codeName: 'WORKER_EXITED' }));
    expect(exited).toHaveBeenCalledTimes(1);

    const next = service.call('close', { handle: 1 });
    await Promise.resolve();
    await Promise.resolve();
    expect(ipcRenderer.send).toHaveBeenCalledTimes(2);
    expect(ipcRenderer.on).toHaveBeenCalledTimes(1);
    respond({ id: 2, result: null }, ports[1]);
    expect(await next).toBeNull();
  });
});
