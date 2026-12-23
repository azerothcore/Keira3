import type { CellValue, Column, DbcTable, LocString, ScalarValue } from '@helias32/dbc-ts';
import { DBC_BUILDS, DbcBuild, GridColumn, ROW_HEIGHT, WIDTH_BY_TYPE } from './dbc-editor.model';

/** `DBFilesClient\Spell.dbc` and `spell.dbd` are both the table `spell`. */
export function tableName(fileName: string): string {
  return (fileName.split(/[\\/]/).pop() as string).replace(/\.[^.]*$/, '').toLowerCase();
}

export function findBuild(id: string): DbcBuild {
  return DBC_BUILDS.find((build) => build.id === id) as DbcBuild;
}

function buildNumber({ id }: DbcBuild): number {
  return Number(id.split('.')[3]);
}

/** WDB2 clients, oldest first. Each one is the last patch of its expansion. */
const WDB2_BUILDS = ['4.3.4.15595', '5.4.8.18414', '6.2.4.21742'].map(findBuild);

/** The build of a WDB2 file, whose header holds only the last number of it: that build, or the one of its expansion. */
export function buildForWdb2(number: number): DbcBuild {
  return (
    DBC_BUILDS.find((build) => buildNumber(build) === number) ??
    WDB2_BUILDS.find((build) => number < buildNumber(build)) ??
    WDB2_BUILDS[WDB2_BUILDS.length - 1]
  );
}

/** Builds whose definitions have layout hashes (7.x and later, modern Classic): the selected one, then the newest first. */
export function buildsWithLayoutHashes(selected: string): DbcBuild[] {
  const lastWithoutHashes = buildNumber(WDB2_BUILDS[WDB2_BUILDS.length - 1]);
  return DBC_BUILDS.filter((build) => buildNumber(build) > lastWithoutHashes).sort(
    (a, b) => Number(b.id === selected) - Number(a.id === selected) || buildNumber(b) - buildNumber(a),
  );
}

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

/** The value of a cell as text; a `locstring` with several locales shows the string of one. */
export function formatCell(value: CellValue, { column }: GridColumn, locale: number): string {
  if (column.localized) {
    return (value as LocString).values[locale];
  }
  return String(value);
}

export function cellText(table: DbcTable, row: number, column: GridColumn, locale: number): string {
  return formatCell(table.getValue(row, column.column.name, column.index), column, locale);
}

export class CellParseError extends Error {}

/**
 * The value to store for the text typed in a cell. Range checks are left to `dbc-ts`, which rejects a value that does
 * not fit its column. A `locstring` with several locales only changes the string of `locale`: the others and the flags are
 * kept. From 4.x on it is a plain string.
 */
export function parseCell(text: string, column: GridColumn, previous: CellValue, locale: number): ScalarValue {
  switch (column.column.type) {
    case 'string':
      return text;
    case 'locstring': {
      if (!column.column.localized) {
        return text;
      }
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

/**
 * The ID for a new row when the file has encrypted rows that are not in the table: `dbc-ts` only looks at the rows it has,
 * so it could give one of theirs. Undefined when `dbc-ts` can choose.
 */
export function idAfterEncryptedRows(table: DbcTable): number | undefined {
  const { db2, idColumn } = table;
  if (!db2?.skippedRecords || !idColumn) {
    return undefined;
  }
  return allRows(table).reduce((max, row) => Math.max(max, Number(table.getValue(row, idColumn.name))), db2.maxId) + 1;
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
