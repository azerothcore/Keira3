/**
 * Messages between the renderer and the MPQ utility process (`mpq-worker.main.ts`), exchanged over a MessagePort
 * that the main process hands to both sides. Every StormLib call runs in that process, so neither a multi-GB
 * archive nor a synchronous StormLib write can freeze the UI.
 *
 * This file is also compiled for the utility process (`tsconfig-worker.json`): it may only import from this folder.
 */

export interface MpqFileEntry {
  /** Path inside the archive, with backslashes (e.g. `DBFilesClient\Spell.dbc`). */
  name: string;
  size: number;
  compressedSize: number;
  /** StormLib `MPQ_FILE_*` bits. */
  flags: number;
}

export interface MpqArchiveInfo {
  handle: number;
  path: string;
  writable: boolean;
  maxFileCount: number;
  /** Without the `(listfile)`, `(attributes)` and `(signature)` files StormLib maintains. */
  files: MpqFileEntry[];
}

/** A file on disk and the name it gets in the archive. */
export interface MpqAddEntry {
  source: string;
  name: string;
}

export type MpqSourceKind = 'mpq' | 'folder';

/** An input of a merge: an MPQ, or a loose folder whose contents map to the archive root. */
export interface MpqSource {
  kind: MpqSourceKind;
  path: string;
}

export interface MpqExtractResult {
  extracted: number;
  failed: string[];
  cancelled: boolean;
}

export interface MpqAddResult {
  archive: MpqArchiveInfo;
  added: number;
  cancelled: boolean;
  /** Why the add stopped early. The files added before the failure stay in `archive`. */
  error?: MpqErrorInfo;
}

export interface MpqMergeResult {
  path: string;
  files: number;
  conflicts: number;
  cancelled: boolean;
}

export interface MpqMethods {
  /** Answers `null`, or `STORMLIB_UNAVAILABLE` when StormLib could not load on this system. */
  ping: { params: Record<string, never>; result: null };
  open: { params: { path: string; writable: boolean }; result: MpqArchiveInfo };
  create: { params: { path: string }; result: MpqArchiveInfo };
  close: { params: { handle: number }; result: null };
  read: { params: { handle: number; name: string }; result: Uint8Array };
  extract: { params: { handle: number; names: string[]; destination: string }; result: MpqExtractResult };
  /** The names whose extracted file would replace one already in `destination`. */
  existing: { params: { names: string[]; destination: string }; result: string[] };
  add: { params: { handle: number; files: MpqAddEntry[] }; result: MpqAddResult };
  remove: { params: { handle: number; names: string[] }; result: MpqArchiveInfo };
  rename: { params: { handle: number; from: string; to: string }; result: MpqArchiveInfo };
  compact: { params: { handle: number }; result: MpqArchiveInfo };
  addListFile: { params: { handle: number; path: string }; result: MpqArchiveInfo };
  scanFolder: { params: { folder: string }; result: MpqAddEntry[] };
  /** The in-archive names each source holds, in the order given. */
  listSources: { params: { sources: MpqSource[] }; result: string[][] };
  merge: { params: { sources: MpqSource[]; output: string }; result: MpqMergeResult };
}

export type MpqMethod = keyof MpqMethods;
export type MpqParams<M extends MpqMethod> = MpqMethods[M]['params'];
export type MpqResult<M extends MpqMethod> = MpqMethods[M]['result'];

export interface MpqRequest<M extends MpqMethod = MpqMethod> {
  id: number;
  method: M;
  params: MpqParams<M>;
}

/** Stops the request with the same id between two files; what was done so far is kept (a merge deletes its output). */
export interface MpqCancel {
  id: number;
  cancel: true;
}

export interface MpqProgress {
  done: number;
  total: number;
  name: string;
}

/**
 * `codeName` is a StormLib error name (`ERROR_DISK_FULL`, …), which unlike the numeric code is the same on every OS,
 * or `UNKNOWN`. The renderer translates it; `message` is the technical detail.
 */
export interface MpqErrorInfo {
  codeName: string;
  message: string;
}

export type MpqResponse = { id: number; result: unknown } | { id: number; error: MpqErrorInfo } | { id: number; progress: MpqProgress };

/** IPC channels between the renderer and the main process. */
export const MPQ_CHANNELS = {
  /** renderer → main: asks for a port to the utility process. */
  connect: 'mpq:connect',
  /** main → renderer: carries the port. */
  port: 'mpq:port',
  /** main → renderer: the utility process exited; its open archives are gone. */
  exit: 'mpq:exit',
} as const;

/**
 * main → utility process, when the app quits: stop the running requests, close every archive, then exit. `main.ts`
 * spells it out, as it cannot import this file.
 */
export const MPQ_QUIT = 'quit';

/** Backslashes, no leading/trailing or doubled separators: `a//b\\c/` → `a\b\c`. */
export function normalizeArchiveName(name: string): string {
  return name
    .trim()
    .replace(/[\\/]+/g, '\\')
    .replace(/^\\|\\$/g, '');
}
