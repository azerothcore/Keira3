import { inject, Service, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { ElectronService } from '@keira/shared/common-services';
import { MpqBusy, MpqError, TRANSLATED_ERRORS } from './mpq-editor.model';
import { MpqCallOptions, MpqWorkerService } from './mpq-worker.service';
import { MpqAddEntry, MpqAddResult, MpqArchiveInfo, MpqExtractResult, MpqMergeResult, MpqSource } from './worker/mpq-protocol';

/**
 * The archive open in the MPQ editor and the operations on it. Provided in root, so the archive stays open while the
 * user visits other screens. At most one long operation runs at a time: the UI is disabled while `busy` is set.
 */
@Service()
export class MpqEditorService {
  private readonly worker = inject(MpqWorkerService);
  private readonly electronService = inject(ElectronService);
  private readonly translateService = inject(TranslateService);

  readonly archive = signal<MpqArchiveInfo | undefined>(undefined);
  readonly busy = signal<MpqBusy | undefined>(undefined);
  /** Why StormLib cannot load on this system, translated; while set, the editor offers no action. */
  readonly unavailable = signal<string | undefined>(undefined);
  private checked = false;

  constructor() {
    this.worker.exited$.subscribe(() => {
      this.archive.set(undefined);
      this.busy.set(undefined);
    });
  }

  isElectron(): boolean {
    return !!this.electronService.isElectron();
  }

  /** Asks the utility process, once, whether StormLib loaded, so the editor can say so before any action fails. */
  async checkAvailable(): Promise<void> {
    if (this.checked) {
      return;
    }
    this.checked = true;
    try {
      await this.worker.call('ping', {});
    } catch (error) {
      if (error instanceof MpqError && error.codeName === 'STORMLIB_UNAVAILABLE') {
        this.unavailable.set(this.errorMessage(error));
      }
    }
  }

  /** Read-only unless `writable`: the client's own archives must never be changed by accident. */
  async open(path: string, writable: boolean): Promise<void> {
    await this.close();
    this.archive.set(await this.run('MPQ_EDITOR.BUSY.OPENING', () => this.worker.call('open', { path, writable })));
  }

  /** A new, empty patch archive, open for writing. Fails if `path` exists. */
  async create(path: string): Promise<void> {
    await this.close();
    this.archive.set(await this.run('MPQ_EDITOR.BUSY.CREATING', () => this.worker.call('create', { path })));
  }

  async close(): Promise<void> {
    const archive = this.archive();
    if (archive) {
      this.archive.set(undefined);
      await this.worker.call('close', { handle: archive.handle });
    }
  }

  read(name: string): Promise<Uint8Array> {
    return this.worker.call('read', { handle: this.handle(), name });
  }

  extract(names: string[], destination: string): Promise<MpqExtractResult> {
    return this.run(
      'MPQ_EDITOR.BUSY.EXTRACTING',
      (options) => this.worker.call('extract', { handle: this.handle(), names, destination }, options),
      true,
    );
  }

  /** The names whose extracted file would replace one already in `destination`. */
  existing(names: string[], destination: string): Promise<string[]> {
    return this.run('MPQ_EDITOR.BUSY.EXTRACTING', () => this.worker.call('existing', { names, destination }));
  }

  /** Fails when a file could not be added, after listing those added before it. */
  async add(files: MpqAddEntry[]): Promise<MpqAddResult> {
    const result = await this.run(
      'MPQ_EDITOR.BUSY.ADDING',
      (options) => this.worker.call('add', { handle: this.handle(), files }, options),
      true,
    );
    this.archive.set(result.archive);
    if (result.error) {
      throw new MpqError(result.error);
    }
    return result;
  }

  async remove(names: string[]): Promise<void> {
    this.archive.set(await this.run('MPQ_EDITOR.BUSY.REMOVING', () => this.worker.call('remove', { handle: this.handle(), names })));
  }

  async rename(from: string, to: string): Promise<void> {
    this.archive.set(await this.run('MPQ_EDITOR.BUSY.RENAMING', () => this.worker.call('rename', { handle: this.handle(), from, to })));
  }

  async compact(): Promise<void> {
    this.archive.set(await this.run('MPQ_EDITOR.BUSY.COMPACTING', () => this.worker.call('compact', { handle: this.handle() })));
  }

  async addListFile(path: string): Promise<void> {
    this.archive.set(await this.run('MPQ_EDITOR.BUSY.LISTFILE', () => this.worker.call('addListFile', { handle: this.handle(), path })));
  }

  scanFolder(folder: string): Promise<MpqAddEntry[]> {
    return this.run('MPQ_EDITOR.BUSY.SCANNING', () => this.worker.call('scanFolder', { folder }));
  }

  listSources(sources: MpqSource[]): Promise<string[][]> {
    return this.run('MPQ_EDITOR.BUSY.READING_SOURCES', () => this.worker.call('listSources', { sources }));
  }

  merge(sources: MpqSource[], output: string): Promise<MpqMergeResult> {
    return this.run('MPQ_EDITOR.BUSY.MERGING', (options) => this.worker.call('merge', { sources, output }, options), true);
  }

  cancel(): void {
    this.busy()?.abort?.abort();
  }

  /** The translated message of a failed request. */
  errorMessage(error: unknown): string {
    const { codeName, message } = error instanceof MpqError ? error : { codeName: 'UNKNOWN', message: String(error) };
    const key = TRANSLATED_ERRORS.includes(codeName) ? codeName : 'UNKNOWN';
    return this.translateService.instant(`MPQ_EDITOR.ERRORS.${key}`, { message });
  }

  private handle(): number {
    return (this.archive() as MpqArchiveInfo).handle;
  }

  private async run<T>(label: string, call: (options: MpqCallOptions) => Promise<T>, cancellable = false): Promise<T> {
    const abort = cancellable ? new AbortController() : undefined;
    this.busy.set({ label, abort });
    try {
      return await call({ signal: abort?.signal, onProgress: (progress) => this.busy.set({ label, abort, progress }) });
    } finally {
      this.busy.set(undefined);
    }
  }
}
