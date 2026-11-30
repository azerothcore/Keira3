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
      signal?.addEventListener('abort', () => port.postMessage({ id, cancel: true }), { once: true });
      port.postMessage({ id, method, params } satisfies MpqRequest<M>);
    });
  }

  private connect(): Promise<MessagePort> {
    this.port ??= new Promise((resolve) => {
      const { ipcRenderer } = this.electronService;
      ipcRenderer.once(MPQ_CHANNELS.port, (event) => {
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

  /** The next call starts a new utility process. */
  private onExit(): void {
    this.port = undefined;
    const error = new MpqError({ codeName: 'WORKER_EXITED', message: 'The MPQ worker process exited' });
    this.pending.forEach((pending) => pending.reject(error));
    this.pending.clear();
    this.exitSubject.next();
  }
}
