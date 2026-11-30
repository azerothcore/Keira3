import type { CellValue, Column, DbcTable, LocString, ScalarValue } from '@helias32/dbc-ts';
import { GridColumn } from './dbc-editor.model';

export const ROW_HEIGHT = 28;
export const HEADER_HEIGHT = 30;

const WIDTH_BY_TYPE: Record<Column['type'], number> = {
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

/** Array columns are split into one grid column per element, laid out left to right. */
export function gridColumns(columns: readonly Column[]): GridColumn[] {
  const result: GridColumn[] = [];
  let left = 0;
  for (const column of columns) {
    const width = WIDTH_BY_TYPE[column.type];
    const numeric = column.type !== 'string' && column.type !== 'locstring';
    const indexes: (number | undefined)[] = column.isArray ? Array.from({ length: column.arraySize }, (_, i) => i) : [undefined];
    for (const index of indexes) {
      const label = index === undefined ? column.name : `${column.name}[${index}]`;
      result.push({ key: label, label, column, index, width, left, numeric });
      left += width;
    }
  }
  return result;
}

export function totalWidth(columns: readonly GridColumn[]): number {
  const last = columns[columns.length - 1];
  return last ? last.left + last.width : 0;
}

/** The value of a cell as text; a `locstring` shows the string of one locale. */
export function formatCell(value: CellValue, locale: number): string {
  if (typeof value === 'object') {
    return (value as LocString).values[locale];
  }
  return String(value);
}

export function cellText(table: DbcTable, row: number, column: GridColumn, locale: number): string {
  return formatCell(table.getValue(row, column.column.name, column.index), locale);
}

export class CellParseError extends Error {}

/**
 * The value to store for the text typed in a cell. Range checks are left to `dbc-ts`, which rejects a value that does
 * not fit its column. A `locstring` only changes the string of `locale`: the other locales and the flags are kept.
 */
export function parseCell(text: string, column: GridColumn, previous: CellValue, locale: number): ScalarValue {
  switch (column.column.type) {
    case 'string':
      return text;
    case 'locstring': {
      const { values, flags } = previous as LocString;
      return { values: values.map((value, i) => (i === locale ? text : value)), flags };
    }
    case 'int64':
    case 'uint64':
      if (!/^\s*-?\d+\s*$/.test(text)) {
        throw new CellParseError(`${column.column.type} expected`);
      }
      return BigInt(text.trim());
    case 'float': {
      const value = Number(text);
      if (text.trim() === '' || !Number.isFinite(value)) {
        throw new CellParseError(`${column.column.type} expected`);
      }
      return value;
    }
    default: {
      const value = Number(text);
      if (text.trim() === '' || !Number.isInteger(value)) {
        throw new CellParseError(`${column.column.type} expected`);
      }
      return value;
    }
  }
}

export function allRows(table: DbcTable): number[] {
  return Array.from({ length: table.rowCount }, (_, row) => row);
}

/**
 * Rows (in table order) where a cell contains `query`, ignoring case. `column` limits the search to one grid column;
 * without it every grid column is searched. An empty query keeps every row.
 */
export function filterRows(
  table: DbcTable,
  columns: readonly GridColumn[],
  query: string,
  column: GridColumn | undefined,
  locale: number,
): number[] {
  const needle = query.trim().toLowerCase();
  const rows = allRows(table);
  if (!needle) {
    return rows;
  }
  const searched = column ? [column] : columns;
  return rows.filter((row) => searched.some((candidate) => cellText(table, row, candidate, locale).toLowerCase().includes(needle)));
}

/** After a row is deleted, the rows after it move up by one. */
export function rowsAfterDelete(rows: readonly number[], deleted: number): number[] {
  return rows.filter((row) => row !== deleted).map((row) => (row > deleted ? row - 1 : row));
}

/** First and last (exclusive) index of the visible rows, with `overscan` extra rows on each side. */
export function visibleRows(scrollTop: number, viewportHeight: number, count: number, overscan = 5): [number, number] {
  const first = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - overscan);
  const last = Math.min(count, Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + overscan);
  return [first, Math.max(first, last)];
}

/** First and last (exclusive) index of the columns that overlap `[scrollLeft, scrollLeft + viewportWidth)`. */
export function visibleColumns(columns: readonly GridColumn[], scrollLeft: number, viewportWidth: number): [number, number] {
  const first = lastColumnStartingBefore(columns, scrollLeft);
  let last = first;
  while (last < columns.length && columns[last].left < scrollLeft + viewportWidth) {
    last++;
  }
  return [first, last];
}

/** Index of the last column whose left edge is at or before `x` (binary search), 0 when none is. */
function lastColumnStartingBefore(columns: readonly GridColumn[], x: number): number {
  let low = 0;
  let high = columns.length - 1;
  let found = 0;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (columns[mid].left <= x) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

/** Tooltip of a column header: its type, array size, foreign key and whether WoWDBDefs is sure of its name. */
export function columnTooltip(column: GridColumn, unverifiedLabel: string): string {
  const { type, foreignKey, verified, isArray, arraySize, comment } = column.column;
  const parts = [isArray ? `${type}[${arraySize}]` : type];
  if (foreignKey) {
    parts.push(`→ ${foreignKey.table}.${foreignKey.column}`);
  }
  if (!verified) {
    parts.push(unverifiedLabel);
  }
  if (comment) {
    parts.push(comment);
  }
  return parts.join(' · ');
}
