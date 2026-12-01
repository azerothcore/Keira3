import { inject, Service } from '@angular/core';
import { ElectronService } from '@keira/shared/common-services';
import { Subject } from 'rxjs';
import { MpqError } from './mpq-editor.model';
import { MPQ_CHANNELS, MpqMethod, MpqParams, MpqProgress, MpqRequest, MpqResponse, MpqResult } from './worker/mpq-protocol';

export interface MpqCallOptions {
  onProgress?: (progress: MpqProgress) => void;
  /** Aborting asks the worker to stop between two files; the call still resolves with what was done. */
  signal?: AbortSignal;
}

interface Pending {
  resolve: (result: unknown) => void;
  reject: (error: MpqError) => void;
  onProgress?: (progress: MpqProgress) => void;
}

/** Renderer end of the MPQ utility process (see `main.ts`): typed requests over a MessagePort. Electron only. */
@Service()
export class MpqWorkerService {
  private readonly electronService = inject(ElectronService);

  private port?: Promise<MessagePort>;
  /** True while a port is on its way from the main process. */
  private connecting = false;
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private listeningForExit = false;
  private readonly exitSubject = new Subject<void>();
  /** Emits when the utility process died: the archives it had open are gone. */
  readonly exited$ = this.exitSubject.asObservable();

  async call<M extends MpqMethod>(method: M, params: MpqParams<M>, { onProgress, signal }: MpqCallOptions = {}): Promise<MpqResult<M>> {
    const port = await this.connect();
    const id = this.nextId++;
    return new Promise<MpqResult<M>>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (result: unknown) => void, reject, onProgress });
      port.postMessage({ id, method, params } satisfies MpqRequest<M>);
      const cancel = (): void => port.postMessage({ id, cancel: true });
      // The signal may have been aborted while waiting for the port: an abort event will not come again.
      if (signal?.aborted) {
        cancel();
      } else {
        signal?.addEventListener('abort', cancel, { once: true });
      }
    });
  }

  private connect(): Promise<MessagePort> {
    this.port ??= new Promise((resolve) => {
      const { ipcRenderer } = this.electronService;
      this.connecting = true;
      ipcRenderer.once(MPQ_CHANNELS.port, (event) => {
        this.connecting = false;
        const [port] = event.ports;
        port.onmessage = ({ data }: MessageEvent<MpqResponse>) => this.onResponse(data);
        resolve(port);
      });
      if (!this.listeningForExit) {
        this.listeningForExit = true;
        ipcRenderer.on(MPQ_CHANNELS.exit, () => this.onExit());
      }
      ipcRenderer.send(MPQ_CHANNELS.connect);
    });
    return this.port;
  }

  private onResponse(response: MpqResponse): void {
    const pending = this.pending.get(response.id);
    if (!pending) {
      return;
    }
    if ('progress' in response) {
      pending.onProgress?.(response.progress);
      return;
    }
    this.pending.delete(response.id);
    if ('error' in response) {
      pending.reject(new MpqError(response.error));
    } else {
      pending.resolve(response.result);
    }
  }

  /**
   * The next call starts a new utility process. A port still on its way is kept: the main process sends messages in
   * order, so one that arrives after this exit comes from the new process, and the call waiting for it may open an
   * archive on it that later calls must reach through the same port.
   */
  private onExit(): void {
    if (!this.connecting) {
      this.port = undefined;
    }
    const error = new MpqError({ codeName: 'WORKER_EXITED', message: 'The MPQ worker process exited' });
    this.pending.forEach((pending) => pending.reject(error));
    this.pending.clear();
    this.exitSubject.next();
  }
}
