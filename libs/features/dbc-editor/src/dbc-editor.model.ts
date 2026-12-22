import type { Column, DbcTable, TableSchema } from '@helias32/dbc-ts';

export interface DbcBuild {
  /** Full client build, e.g. `3.3.5.12340`. */
  id: string;
  label: string;
  load: () => Promise<{ definitions: Readonly<Record<string, TableSchema>> }>;
}

/** The client builds whose WoWDBDefs layouts `dbc-ts` bundles. Each `import()` is a chunk of its own, loaded when needed. */
export const DBC_BUILDS: readonly DbcBuild[] = [
  { id: '1.12.1.5875', label: '1.12.1 (Vanilla)', load: () => import('@helias32/dbc-ts/definitions/1.12.1.5875') },
  { id: '2.4.3.8606', label: '2.4.3 (The Burning Crusade)', load: () => import('@helias32/dbc-ts/definitions/2.4.3.8606') },
  { id: '3.3.5.12340', label: '3.3.5a (Wrath of the Lich King)', load: () => import('@helias32/dbc-ts/definitions/3.3.5.12340') },
  { id: '4.3.4.15595', label: '4.3.4 (Cataclysm)', load: () => import('@helias32/dbc-ts/definitions/4.3.4.15595') },
  { id: '5.4.8.18414', label: '5.4.8 (Mists of Pandaria)', load: () => import('@helias32/dbc-ts/definitions/5.4.8.18414') },
  { id: '6.2.4.21742', label: '6.2.4 (Warlords of Draenor)', load: () => import('@helias32/dbc-ts/definitions/6.2.4.21742') },
  { id: '7.3.5.26972', label: '7.3.5 (Legion)', load: () => import('@helias32/dbc-ts/definitions/7.3.5.26972') },
  { id: '8.3.7.35662', label: '8.3.7 (Battle for Azeroth)', load: () => import('@helias32/dbc-ts/definitions/8.3.7.35662') },
  { id: '9.2.7.45745', label: '9.2.7 (Shadowlands)', load: () => import('@helias32/dbc-ts/definitions/9.2.7.45745') },
  { id: '10.2.7.55664', label: '10.2.7 (Dragonflight)', load: () => import('@helias32/dbc-ts/definitions/10.2.7.55664') },
  { id: '11.2.7.65299', label: '11.2.7 (The War Within)', load: () => import('@helias32/dbc-ts/definitions/11.2.7.65299') },
  { id: '12.1.7.71087', label: '12.1.7 (Midnight)', load: () => import('@helias32/dbc-ts/definitions/12.1.7.71087') },
  { id: '1.15.8.67156', label: '1.15.8 (Classic Era)', load: () => import('@helias32/dbc-ts/definitions/1.15.8.67156') },
  { id: '2.5.5.68575', label: '2.5.5 (Burning Crusade Classic)', load: () => import('@helias32/dbc-ts/definitions/2.5.5.68575') },
  { id: '3.4.5.61934', label: '3.4.5 (Wrath Classic)', load: () => import('@helias32/dbc-ts/definitions/3.4.5.61934') },
  { id: '4.4.2.60895', label: '4.4.2 (Cataclysm Classic)', load: () => import('@helias32/dbc-ts/definitions/4.4.2.60895') },
  { id: '5.5.4.71089', label: '5.5.4 (Mists of Pandaria Classic)', load: () => import('@helias32/dbc-ts/definitions/5.5.4.71089') },
];

export const DEFAULT_DBC_BUILD = '3.3.5.12340';
export const DBC_BUILD_STORAGE_KEY = 'dbcEditorBuild';

/** The 2.x and 3.x clients have 12 locales; the last 4 `locstring` slots are unused. */
export const MAX_LOCALE_COUNT = 12;
export const SEARCH_DELAY = 250;

export const ROW_HEIGHT = 28;
export const HEADER_HEIGHT = 30;

export const WIDTH_BY_TYPE: Record<Column['type'], number> = {
  int8: 90,
  uint8: 90,
  int16: 90,
  uint16: 90,
  int32: 110,
  uint32: 110,
  int64: 170,
  uint64: 170,
  float: 110,
  string: 220,
  locstring: 260,
};

/** Why a file opened with raw number columns. */
export type DbcFallback = 'no-definition' | 'definition-mismatch';

export interface OpenedDbc {
  table: DbcTable;
  /** Build whose definitions were used, or searched in vain; unset when no build knows the layout hash of the file. */
  build?: string;
  /** Whether the file itself told its build. */
  detected: boolean;
  /** Name of the definition the file was read with. */
  definition?: string;
  /** Whether the definition comes from a `.dbd` file of the user. */
  loadedDefinition?: boolean;
  fallback?: DbcFallback;
  /** Editing would damage the file, see `DbcCodecService`. */
  readOnly?: boolean;
}

/** A file as it was read from the disk, kept to read it again with another definition. */
export interface DbcSource {
  name: string;
  /** Absolute path on disk, or '' when the file has none (web build). */
  sourcePath: string;
  bytes: Uint8Array;
}

export interface LoadedDbc extends OpenedDbc, Omit<DbcSource, 'bytes'> {}

/** A definition read from a `.dbd` file for one build. */
export interface LoadedDefinition {
  build: string;
  schema: TableSchema;
}

/** One grid column: a table column, or one element of an array column. */
export interface GridColumn {
  key: string;
  label: string;
  column: Column;
  /** Element of an array column. */
  index?: number;
  width: number;
  /** Left edge in the grid, in px. */
  left: number;
  numeric: boolean;
}

export interface CellPosition {
  row: number;
  /** Index in the grid columns. */
  col: number;
}

export interface CellEdit {
  /** Row of the table (not of the filtered view). */
  row: number;
  column: GridColumn;
  text: string;
}
