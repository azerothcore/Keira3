/** Also compiled for the utility process (`tsconfig-worker.json`): it may only import from this folder. */
import type * as Fs from 'fs';
import type * as Path from 'path';
import type * as StormLib from '@jamiephan/stormlib';
import { planMerge } from './mpq-merge';
import {
  MpqAddEntry,
  MpqAddResult,
  MpqArchiveInfo,
  MpqCancel,
  MpqErrorInfo,
  MpqExtractResult,
  MpqFileEntry,
  MpqMergeResult,
  MpqMethod,
  MpqParams,
  MpqRequest,
  MpqResponse,
  MpqResult,
  MpqSource,
  normalizeArchiveName,
} from './mpq-protocol';

type Archive = StormLib.Archive;

interface OpenArchive {
  archive: Archive;
  path: string;
  writable: boolean;
}

/** Maintained by StormLib itself: hidden from listings and never copied by a merge. */
const INTERNAL_FILES = new Set(['(listfile)', '(attributes)', '(signature)']);

/** StormLib rounds the hash table up to a power of two once it has added its internal files. */
export const MIN_FILE_COUNT = 1024;

/** How often a long operation reports progress and lets a cancel message in. */
const PROGRESS_INTERVAL_MS = 50;

/** Node file system error codes mapped to the StormLib error the renderer already translates. */
const FS_ERRORS: Record<string, string> = {
  ENOENT: 'ERROR_FILE_NOT_FOUND',
  EACCES: 'ERROR_ACCESS_DENIED',
  EPERM: 'ERROR_ACCESS_DENIED',
  EROFS: 'ERROR_ACCESS_DENIED',
  ENOSPC: 'ERROR_DISK_FULL',
  EEXIST: 'ERROR_ALREADY_EXISTS',
};

export class MpqWorkerError extends Error {
  constructor(
    readonly codeName: string,
    message: string,
  ) {
    super(message);
  }
}

export function toErrorInfo(error: unknown): MpqErrorInfo {
  const { codeName, code, message } = (error ?? {}) as { codeName?: unknown; code?: unknown; message?: unknown };
  const text = typeof message === 'string' ? message : String(error);
  if (typeof codeName === 'string') {
    return { codeName, message: text };
  }
  return { codeName: (typeof code === 'string' && FS_ERRORS[code]) || 'UNKNOWN', message: text };
}

const isDiskFull = (error: unknown): boolean => toErrorInfo(error).codeName === 'ERROR_DISK_FULL';

/** Where `name` goes under `folder`, or undefined when it would escape it (`..`, drive letters, absolute paths). */
export function extractPath(path: typeof Path, folder: string, name: string): string | undefined {
  const parts = name.split(/[\\/]+/).filter((part) => part && part !== '.');
  if (!parts.length || parts.some((part) => part === '..' || /^[a-zA-Z]:$/.test(part))) {
    return undefined;
  }
  const root = path.resolve(folder);
  const target = path.resolve(root, ...parts);
  // Not a prefix check on `root + sep`: with `/` or `C:\` as the folder that would require a doubled separator.
  const relative = path.relative(root, target);
  return relative && relative.split(path.sep)[0] !== '..' && !path.isAbsolute(relative) ? target : undefined;
}

/**
 * Loads StormLib. Its native module fails to load where no prebuild matches the platform, or on Linux with a glibc
 * older than 2.33 or a libstdc++ older than GCC 14: the reason is then returned so that every request can report it,
 * instead of the process dying.
 */
export function loadStormLib(load: () => typeof StormLib): typeof StormLib | MpqErrorInfo {
  try {
    return load();
  } catch (error) {
    return { codeName: 'STORMLIB_UNAVAILABLE', message: toErrorInfo(error).message.trim() };
  }
}

/** Serves a renderer connection when StormLib could not load: every request fails with the reason. */
export class UnavailableMpqWorker {
  constructor(
    private readonly error: MpqErrorInfo,
    private readonly send: (response: MpqResponse) => void,
  ) {}

  handle(message: MpqRequest | MpqCancel): void {
    if (!('cancel' in message)) {
      this.send({ id: message.id, error: this.error });
    }
  }

  dispose(): Promise<void> {
    return Promise.resolve();
  }
}

class Task {
  private lastReport = 0;

  constructor(
    private readonly id: number,
    private readonly send: (response: MpqResponse) => void,
    readonly isCancelled: () => boolean,
  ) {}

  /** Reports progress and yields to the event loop, at most every PROGRESS_INTERVAL_MS. */
  async step(done: number, total: number, name: string): Promise<void> {
    const now = Date.now();
    if (now - this.lastReport >= PROGRESS_INTERVAL_MS) {
      this.lastReport = now;
      this.send({ id: this.id, progress: { done, total, name } });
      await new Promise((resolve) => setTimeout(resolve));
    }
  }
}

type Handlers = { [M in MpqMethod]: (params: MpqParams<M>, task: Task) => MpqResult<M> | Promise<MpqResult<M>> };

/**
 * Serves the requests of one renderer connection. Runs in an Electron utility process: StormLib's writes are
 * synchronous, and reads of multi-GB archives take seconds.
 */
export class MpqWorker {
  private readonly archives = new Map<number, OpenArchive>();
  private nextHandle = 1;
  private readonly running = new Set<number>();
  private readonly cancelled = new Set<number>();
  private readonly requests = new Set<Promise<void>>();
  /** Set once the renderer is gone: every running request stops at its next step. */
  private disposed?: Promise<void>;

  private readonly handlers: Handlers = {
    ping: () => null,
    open: ({ path, writable }) => this.open(path, writable),
    create: ({ path }) => this.create(path),
    close: ({ handle }) => this.close(handle),
    read: ({ handle, name }) => this.read(handle, name),
    extract: ({ handle, names, destination }, task) => this.extract(handle, names, destination, task),
    existing: ({ names, destination }) => this.existing(names, destination),
    add: ({ handle, files }, task) => this.add(handle, files, task),
    remove: ({ handle, names }) => this.remove(handle, names),
    rename: ({ handle, from, to }) => this.rename(handle, from, to),
    compact: ({ handle }) => this.write(handle, (archive) => archive.compact()),
    addListFile: ({ handle, path }) => this.addListFile(handle, path),
    scanFolder: ({ folder }) => this.scanFolder(folder),
    listSources: ({ sources }) => this.listSources(sources),
    merge: ({ sources, output }, task) => this.merge(sources, output, task),
  };

  constructor(
    private readonly storm: typeof StormLib,
    private readonly fs: typeof Fs,
    private readonly path: typeof Path,
    private readonly send: (response: MpqResponse) => void,
  ) {}

  async handle(message: MpqRequest | MpqCancel): Promise<void> {
    const { id } = message;
    if ('cancel' in message) {
      if (this.running.has(id)) {
        this.cancelled.add(id);
      }
      return;
    }
    this.running.add(id);
    const task = new Task(id, this.send, () => !!this.disposed || this.cancelled.has(id));
    const request = this.run(message, task);
    this.requests.add(request);
    await request;
    this.requests.delete(request);
  }

  /**
   * Stops the running requests and lets them finish their cleanup (an add flushes, a merge deletes its output), then
   * closes every archive, which writes out what StormLib still holds in memory. Safe to call more than once.
   */
  dispose(): Promise<void> {
    this.disposed ??= Promise.allSettled(this.requests).then(() => {
      for (const { archive } of this.archives.values()) {
        archive.close();
      }
      this.archives.clear();
    });
    return this.disposed;
  }

  private async run(message: MpqRequest, task: Task): Promise<void> {
    const { id } = message;
    try {
      const handler = this.handlers[message.method] as (params: unknown, task: Task) => unknown;
      this.send({ id, result: await handler(message.params, task) });
    } catch (error) {
      this.send({ id, error: toErrorInfo(error) });
    } finally {
      this.running.delete(id);
      this.cancelled.delete(id);
    }
  }

  private open(path: string, writable: boolean): MpqArchiveInfo {
    const archive = this.storm.Archive.open(path, { flags: writable ? 0 : this.storm.MPQ_OPEN_READ_ONLY });
    return this.register(archive, path, writable);
  }

  /** A new archive with the 3.3.5a patch defaults: v2, `(listfile)` and `(attributes)`, files zlib-compressed by `add`. */
  private create(path: string): MpqArchiveInfo {
    return this.register(this.createArchive(path, MIN_FILE_COUNT), path, true);
  }

  private createArchive(path: string, maxFileCount: number): Archive {
    // StormLib would refuse too, but only after the user picked the name in a save dialog that may have offered to replace it.
    if (this.fs.existsSync(path)) {
      throw new MpqWorkerError('ERROR_ALREADY_EXISTS', path);
    }
    const { MPQ_CREATE_ARCHIVE_V2, MPQ_CREATE_LISTFILE, MPQ_CREATE_ATTRIBUTES } = this.storm;
    return this.storm.Archive.create(path, { maxFileCount, flags: MPQ_CREATE_ARCHIVE_V2 | MPQ_CREATE_LISTFILE | MPQ_CREATE_ATTRIBUTES });
  }

  private register(archive: Archive, path: string, writable: boolean): MpqArchiveInfo {
    const handle = this.nextHandle++;
    this.archives.set(handle, { archive, path, writable });
    return this.info(handle);
  }

  private info(handle: number): MpqArchiveInfo {
    const { archive, path, writable } = this.get(handle);
    const files: MpqFileEntry[] = this.list(archive).map((file) => ({
      name: file.name,
      size: file.fileSize,
      compressedSize: file.compSize,
      flags: file.fileFlags,
    }));
    return { handle, path, writable, maxFileCount: archive.getMaxFileCount(), files };
  }

  private list(archive: Archive): StormLib.FileInfo[] {
    return (archive.findFiles('*') ?? []).filter((file) => !INTERNAL_FILES.has(file.name.toLowerCase()));
  }

  private get(handle: number): OpenArchive {
    const open = this.archives.get(handle);
    if (!open) {
      throw new MpqWorkerError('ERROR_INVALID_HANDLE', `No open archive with handle ${handle}`);
    }
    return open;
  }

  private writable(handle: number): Archive {
    const { archive, writable, path } = this.get(handle);
    if (!writable) {
      throw new MpqWorkerError('ERROR_ACCESS_DENIED', `${path} is open read-only`);
    }
    return archive;
  }

  /** Runs a change and flushes it, so that the archive on disk stays valid even if the app is killed afterwards. */
  private write(handle: number, change: (archive: Archive) => void): MpqArchiveInfo {
    const archive = this.writable(handle);
    change(archive);
    archive.flush();
    return this.info(handle);
  }

  private close(handle: number): null {
    this.get(handle).archive.close();
    this.archives.delete(handle);
    return null;
  }

  private read(handle: number, name: string): Uint8Array {
    const buffer = this.get(handle).archive.readFile(name);
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  }

  /** Keeps the in-archive folders. Existing files are overwritten. */
  private async extract(handle: number, names: string[], destination: string, task: Task): Promise<MpqExtractResult> {
    const { archive } = this.get(handle);
    const result: MpqExtractResult = { extracted: 0, failed: [], cancelled: false };
    for (const [index, name] of names.entries()) {
      await task.step(index, names.length, name);
      if (task.isCancelled()) {
        result.cancelled = true;
        break;
      }
      const target = extractPath(this.path, destination, name);
      try {
        if (!target) {
          throw new MpqWorkerError('ERROR_INVALID_PARAMETER', name);
        }
        this.fs.mkdirSync(this.path.dirname(target), { recursive: true });
        archive.extractFile(name, target);
        result.extracted++;
      } catch {
        result.failed.push(name);
      }
    }
    return result;
  }

  private existing(names: string[], destination: string): string[] {
    return names.filter((name) => {
      const target = extractPath(this.path, destination, name);
      return !!target && this.fs.existsSync(target);
    });
  }

  /**
   * Adds or replaces files. Stops at the first failure, which the result carries: the files added before it stay in
   * the archive, so the renderer still needs the new listing.
   */
  private async add(handle: number, files: MpqAddEntry[], task: Task): Promise<MpqAddResult> {
    const archive = this.writable(handle);
    let added = 0;
    let cancelled = false;
    let error: MpqErrorInfo | undefined;
    try {
      this.reserve(archive, this.list(archive).length + files.length);
      for (const [index, file] of files.entries()) {
        await task.step(index, files.length, file.name);
        if (task.isCancelled()) {
          cancelled = true;
          break;
        }
        this.addFile(archive, file.source, this.validName(file.name));
        added++;
      }
    } catch (caught) {
      error = toErrorInfo(caught);
    }
    archive.flush();
    return { archive: this.info(handle), added, cancelled, error };
  }

  private addFile(archive: Archive, source: string, name: string): void {
    const { MPQ_FILE_COMPRESS, MPQ_FILE_REPLACEEXISTING, MPQ_COMPRESSION_ZLIB, MPQ_COMPRESSION_NEXT_SAME } = this.storm;
    // Without MPQ_COMPRESSION_NEXT_SAME only the first sector would be compressed; the binding's default flags would encrypt.
    this.withRoom(archive, () =>
      archive.addFileEx(source, name, MPQ_FILE_COMPRESS | MPQ_FILE_REPLACEEXISTING, MPQ_COMPRESSION_ZLIB, MPQ_COMPRESSION_NEXT_SAME),
    );
  }

  private addBuffer(archive: Archive, name: string, data: ReturnType<Archive['readFile']>): void {
    const { MPQ_FILE_COMPRESS, MPQ_FILE_REPLACEEXISTING, MPQ_COMPRESSION_ZLIB } = this.storm;
    this.withRoom(archive, () =>
      archive.addBuffer(name, data, { flags: MPQ_FILE_COMPRESS | MPQ_FILE_REPLACEEXISTING, compression: MPQ_COMPRESSION_ZLIB }),
    );
  }

  /** Grows the hash table up front, so a big batch does not rebuild it many times. */
  private reserve(archive: Archive, fileCount: number): void {
    // + the internal files
    const needed = fileCount + INTERNAL_FILES.size;
    if (needed > archive.getMaxFileCount()) {
      archive.setMaxFileCount(Math.max(MIN_FILE_COUNT, needed * 2));
    }
  }

  /** StormLib reports a full hash table as ERROR_DISK_FULL: grow it once and retry. */
  private withRoom(archive: Archive, write: () => void): void {
    try {
      write();
    } catch (error) {
      if (!isDiskFull(error)) {
        throw error;
      }
      archive.setMaxFileCount(archive.getMaxFileCount() * 2);
      write();
    }
  }

  private validName(name: string): string {
    const normalized = normalizeArchiveName(name);
    if (!normalized || INTERNAL_FILES.has(normalized.toLowerCase())) {
      throw new MpqWorkerError('ERROR_INVALID_PARAMETER', `Invalid file name: "${name}"`);
    }
    return normalized;
  }

  private remove(handle: number, names: string[]): MpqArchiveInfo {
    return this.write(handle, (archive) => names.forEach((name) => archive.removeFile(name)));
  }

  private rename(handle: number, from: string, to: string): MpqArchiveInfo {
    return this.write(handle, (archive) => {
      const target = this.validName(to);
      if (target.toLowerCase() !== from.toLowerCase()) {
        if (archive.hasFile(target)) {
          throw new MpqWorkerError('ERROR_ALREADY_EXISTS', target);
        }
        archive.renameFile(from, target);
      } else {
        // Names are case-insensitive, so StormLib sees a change of case as a rename onto an existing file.
        const temporary = `${target}.keira-rename`;
        archive.renameFile(from, temporary);
        archive.renameFile(temporary, target);
      }
    });
  }

  /** Names come from an external listfile; nothing is written, so it works on read-only archives. */
  private addListFile(handle: number, path: string): MpqArchiveInfo {
    const code = this.get(handle).archive.addListFile(path);
    if (code !== 0) {
      throw new MpqWorkerError('UNKNOWN', `Could not read the listfile ${path} (error ${code})`);
    }
    return this.info(handle);
  }

  /** Every file under `folder`, named by its path relative to it. */
  private async scanFolder(folder: string): Promise<MpqAddEntry[]> {
    const entries = await this.fs.promises.readdir(folder, { recursive: true, withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const source = this.path.join(entry.parentPath, entry.name);
        return { source, name: normalizeArchiveName(this.path.relative(folder, source)) };
      })
      .filter((file) => !INTERNAL_FILES.has(file.name.toLowerCase()))
      .sort((a, b) => (a.name < b.name ? -1 : 1));
  }

  private async listSources(sources: MpqSource[]): Promise<string[][]> {
    const listings: string[][] = [];
    for (const source of sources) {
      if (source.kind === 'folder') {
        listings.push((await this.scanFolder(source.path)).map((file) => file.name));
      } else {
        const archive = this.storm.Archive.open(source.path, { flags: this.storm.MPQ_OPEN_READ_ONLY });
        try {
          listings.push(this.list(archive).map((file) => file.name));
        } finally {
          archive.close();
        }
      }
    }
    return listings;
  }

  /** Writes a new archive with the files of every source, a later source replacing the same file of an earlier one. */
  private async merge(sources: MpqSource[], output: string, task: Task): Promise<MpqMergeResult> {
    const archives: (Archive | undefined)[] = [];
    const folderFiles: Map<string, string>[] = [];
    let target: Archive | undefined;
    try {
      const listings: string[][] = [];
      for (const source of sources) {
        if (source.kind === 'folder') {
          const files = await this.scanFolder(source.path);
          // The first of the names that differ only in case (a case-sensitive file system), as planMerge keeps.
          folderFiles.push(new Map([...files].reverse().map((file) => [file.name.toLowerCase(), file.source])));
          archives.push(undefined);
          listings.push(files.map((file) => file.name));
        } else {
          const archive = this.storm.Archive.open(source.path, { flags: this.storm.MPQ_OPEN_READ_ONLY });
          archives.push(archive);
          folderFiles.push(new Map());
          listings.push(this.list(archive).map((file) => file.name));
        }
      }
      const plan = planMerge(listings);
      // The copy loop below checks too, but it has no iteration when the sources are empty.
      if (task.isCancelled()) {
        throw new MpqWorkerError('CANCELLED', 'Merge cancelled');
      }
      target = this.createArchive(output, Math.max(MIN_FILE_COUNT, plan.files.length * 2));
      for (const [index, { name, source }] of plan.files.entries()) {
        await task.step(index, plan.files.length, name);
        if (task.isCancelled()) {
          throw new MpqWorkerError('CANCELLED', 'Merge cancelled');
        }
        const archive = archives[source];
        if (archive) {
          this.addBuffer(target, name, archive.readFile(name));
        } else {
          this.addFile(target, folderFiles[source].get(name.toLowerCase()) as string, name);
        }
      }
      // close() ignores a failure to write the archive tables; flush() reports it.
      target.flush();
      target.close();
      target = undefined;
      return { path: output, files: plan.files.length, conflicts: plan.conflicts.length, cancelled: false };
    } catch (error) {
      if (target) {
        target.close();
        this.fs.rmSync(output, { force: true });
      }
      if (error instanceof MpqWorkerError && error.codeName === 'CANCELLED') {
        return { path: output, files: 0, conflicts: 0, cancelled: true };
      }
      throw error;
    } finally {
      archives.forEach((archive) => archive?.close());
    }
  }
}
