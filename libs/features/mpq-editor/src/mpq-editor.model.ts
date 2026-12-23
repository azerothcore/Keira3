import { MpqErrorInfo, MpqFileEntry, MpqProgress } from './worker/mpq-protocol';

export interface MpqFolder {
  /** In-archive path with a trailing backslash (`Interface\Icons\`), '' for the root. */
  path: string;
  name: string;
  folders: MpqFolder[];
  files: MpqFileEntry[];
  /** Files in this folder and all its subfolders. */
  fileCount: number;
}

/** A row of the folder tree as displayed: only folders whose parents are all expanded. */
export interface MpqTreeRow {
  folder: MpqFolder;
  depth: number;
  expanded: boolean;
}

export type MpqSortColumn = 'name' | 'size' | 'compressedSize';

export interface MpqSort {
  column: MpqSortColumn;
  descending: boolean;
}

/** A long operation in progress, shown with a progress bar. */
export interface MpqBusy {
  /** Translation key of what is being done. */
  label: string;
  progress?: MpqProgress;
  /** Set when the operation can be cancelled between two files. */
  abort?: AbortController;
}

export type MpqPreview =
  | { kind: 'text'; name: string; text: string; truncated: boolean }
  | { kind: 'image'; name: string; url: string; width: number; height: number }
  | { kind: 'audio'; name: string; url: string }
  | { kind: 'too-big'; name: string }
  | { kind: 'error'; name: string; message: string };

/** A failed worker request; `codeName` picks the translated message (`MPQ_EDITOR.ERRORS.*`). */
export class MpqError extends Error {
  readonly codeName: string;

  constructor({ codeName, message }: MpqErrorInfo) {
    super(message);
    this.codeName = codeName;
  }
}

/** The StormLib errors with a message of their own; any other falls back to `UNKNOWN`, which shows the raw message. */
export const TRANSLATED_ERRORS = [
  'ERROR_FILE_NOT_FOUND',
  'ERROR_ACCESS_DENIED',
  'ERROR_INVALID_HANDLE',
  'ERROR_NOT_ENOUGH_MEMORY',
  'ERROR_NOT_SUPPORTED',
  'ERROR_INVALID_PARAMETER',
  'ERROR_DISK_FULL',
  'ERROR_ALREADY_EXISTS',
  'ERROR_BAD_FORMAT',
  'ERROR_HANDLE_EOF',
  'ERROR_CAN_NOT_COMPLETE',
  'ERROR_FILE_CORRUPT',
  'WORKER_EXITED',
  'STORMLIB_UNAVAILABLE',
];

/** `MPQ_FILE_*` bits shown in the file list, with their translation key under `MPQ_EDITOR.FLAGS`. */
export const FILE_FLAGS: readonly { bit: number; key: string }[] = [
  { bit: 0x00000100, key: 'IMPLODE' },
  { bit: 0x00000200, key: 'COMPRESS' },
  { bit: 0x00010000, key: 'ENCRYPTED' },
  { bit: 0x00020000, key: 'FIX_KEY' },
  { bit: 0x00100000, key: 'PATCH_FILE' },
  { bit: 0x01000000, key: 'SINGLE_UNIT' },
  { bit: 0x02000000, key: 'DELETE_MARKER' },
  { bit: 0x04000000, key: 'SECTOR_CRC' },
];

export const MPQ_FILTERS = [{ name: 'MPQ', extensions: ['mpq', 'MPQ'] }];

/** Extensions other Blizzard games give to files that are MPQ archives. */
const MPQ_BASED_EXTENSIONS = [
  // StarCraft
  'scm',
  'scx',
  // Warcraft III
  'w3m',
  'w3x',
  'w3n',
  // StarCraft II
  'SC2Map',
  'SC2Maps',
  'SC2Mod',
  'SC2Campaign',
  'SC2Archive',
  'SC2Assets',
  'SC2Data',
  'SC2Interface',
  'SC2Replay',
  'SC2Save',
  's2ma',
  // Heroes of the Storm
  'StormReplay',
];

/** For opening only: new archives are always `.MPQ`. Each case is listed because Linux dialogs can be case-sensitive. */
export const MPQ_OPEN_FILTERS = [
  {
    name: 'MPQ',
    extensions: [
      ...MPQ_FILTERS[0].extensions,
      ...new Set(MPQ_BASED_EXTENSIONS.flatMap((extension) => [extension, extension.toLowerCase(), extension.toUpperCase()])),
    ],
  },
];

/** Files bigger than this are not read for a preview. */
export const MAX_PREVIEW_BYTES = 16 * 1024 * 1024;
/** Text previews show at most this many characters. */
export const MAX_PREVIEW_CHARS = 64 * 1024;

/** Audio the renderer can play, by extension. */
export const AUDIO_TYPES: Record<string, string> = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

/** Share of the side column the preview panel starts with, and the limits the splitter allows. */
export const DEFAULT_PREVIEW_RATIO = 0.5;
export const MIN_PREVIEW_RATIO = 0.15;
export const MAX_PREVIEW_RATIO = 0.85;

export const TEXT_EXTENSIONS = ['.txt', '.xml', '.lua', '.toc', '.wtf', '.ini', '.htm', '.html', '.json', '.csv', '.sql', '.log', '.xsd'];

/** The conflicts table lists at most this many rows. */
export const MAX_CONFLICT_ROWS = 500;
