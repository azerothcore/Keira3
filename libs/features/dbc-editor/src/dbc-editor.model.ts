import type { CellValue, Column, DbcTable } from '@helias32/dbc-ts';

/** The client build whose bundled WoWDBDefs layouts are used. */
export const DBC_BUILD = '3.3.5.12340';

/** Why a file opened with one raw `uint32` column per field. */
export type DbcFallback = 'no-definition' | 'definition-mismatch';

export interface OpenedDbc {
  table: DbcTable;
  /** Name of the bundled definition the file was read with. */
  definition?: string;
  fallback?: DbcFallback;
}

export interface LoadedDbc extends OpenedDbc {
  name: string;
  /** Absolute path on disk, or '' when the file has none (web build). */
  sourcePath: string;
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

export type { CellValue };
