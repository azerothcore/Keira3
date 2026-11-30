import { type Column, openDbc } from '@helias32/dbc-ts';
import { DbcCodecService } from './dbc-codec.service';
import { GridColumn } from './dbc-editor.model';
import {
  allRows,
  CellParseError,
  cellText,
  columnTooltip,
  filterRows,
  formatCell,
  gridColumns,
  parseCell,
  ROW_HEIGHT,
  rowsAfterDelete,
  totalWidth,
  visibleColumns,
  visibleRows,
} from './dbc-editor.utils';
import { buildWdbc, CREATURE_FAMILY } from './dbc-test-files';

describe('dbc-editor utils', () => {
  const family = () => new DbcCodecService().open(CREATURE_FAMILY, 'CreatureFamily.dbc').table;
  const column = (type: Column['type'], extra: Partial<Column> = {}): GridColumn => ({
    key: 'c',
    label: 'c',
    column: { name: 'c', type, arraySize: 1, isArray: false, verified: true, foreignKey: undefined, ...extra } as Column,
    width: 100,
    left: 0,
    numeric: true,
  });

  describe('gridColumns', () => {
    it('splits array columns into one column per element and lays them out left to right', () => {
      const columns = gridColumns(family().columns);

      expect(columns.map((c) => c.label)).toEqual([
        'ID',
        'MinScale',
        'MinScaleLevel',
        'MaxScale',
        'MaxScaleLevel',
        'SkillLine[0]',
        'SkillLine[1]',
        'PetFoodMask',
        'PetTalentType',
        'CategoryEnumID',
        'Name_lang',
        'IconFile',
      ]);
      expect(columns[5]).toEqual(expect.objectContaining({ key: 'SkillLine[0]', index: 0, left: 550, width: 110, numeric: true }));
      expect(columns[0].index).toBeUndefined();
      expect(columns[10]).toEqual(expect.objectContaining({ width: 260, numeric: false }));
      expect(columns[11]).toEqual(expect.objectContaining({ width: 220, numeric: false }));
      expect(totalWidth(columns)).toBe(columns[11].left + 220);
    });

    it('sizes columns by type', () => {
      const widths = (['int8', 'uint16', 'int64', 'float'] as const).map((type) => gridColumns([column(type).column])[0].width);
      expect(widths).toEqual([90, 90, 170, 110]);
      expect(totalWidth([])).toBe(0);
    });
  });

  describe('cells', () => {
    it('formats values, showing one locale of a locstring', () => {
      expect(formatCell(5, 0)).toBe('5');
      expect(formatCell(10n, 0)).toBe('10');
      expect(formatCell('a', 0)).toBe('a');
      expect(formatCell({ values: ['Wolf', '', 'Loup'], flags: 0 }, 2)).toBe('Loup');
    });

    it('reads a cell of the table', () => {
      const table = family();
      const columns = gridColumns(table.columns);
      expect(cellText(table, 1, columns[0], 0)).toBe('2');
      expect(cellText(table, 1, columns[1], 0)).toBe('0.5');
      expect(cellText(table, 1, columns[6], 0)).toBe('270');
      expect(cellText(table, 1, columns[10], 2)).toBe('Félin');
      expect(cellText(table, 1, columns[11], 0)).toBe('Ability_Hunter_Pet_Cat');
    });

    it('parses strings as they are', () => {
      expect(parseCell(' a ', column('string'), 'b', 0)).toBe(' a ');
    });

    it('parses a locstring into the chosen locale, keeping the others and the flags', () => {
      expect(parseCell('Loup', column('locstring'), { values: ['Wolf', '', ''], flags: 7 }, 2)).toEqual({
        values: ['Wolf', '', 'Loup'],
        flags: 7,
      });
    });

    it('parses integers', () => {
      expect(parseCell(' -12 ', column('int32'), 0, 0)).toBe(-12);
      for (const text of ['', ' ', '1.5', 'abc']) {
        expect(() => parseCell(text, column('uint32'), 0, 0)).toThrow(CellParseError);
      }
    });

    it('parses 64-bit integers as bigint', () => {
      expect(parseCell(' 9007199254740993 ', column('uint64'), 0n, 0)).toBe(9007199254740993n);
      expect(parseCell('-1', column('int64'), 0n, 0)).toBe(-1n);
      expect(() => parseCell('1.5', column('int64'), 0n, 0)).toThrow(new CellParseError('int64 expected'));
    });

    it('parses floats', () => {
      expect(parseCell('1.25', column('float'), 0, 0)).toBe(1.25);
      for (const text of ['', 'x', 'Infinity']) {
        expect(() => parseCell(text, column('float'), 0, 0)).toThrow(CellParseError);
      }
    });
  });

  describe('filterRows', () => {
    const table = family();
    const columns = gridColumns(table.columns);

    it('keeps every row without a query', () => {
      expect(filterRows(table, columns, '  ', undefined, 0)).toEqual([0, 1, 2]);
      expect(allRows(table)).toEqual([0, 1, 2]);
    });

    it('searches every column, ignoring case', () => {
      expect(filterRows(table, columns, 'PET_C', undefined, 0)).toEqual([1]);
      expect(filterRows(table, columns, '3', undefined, 0)).toEqual([2]);
      expect(filterRows(table, columns, 'nothing', undefined, 0)).toEqual([]);
    });

    it('searches one column and the chosen locale', () => {
      expect(filterRows(table, columns, 'loup', columns[10], 2)).toEqual([0]);
      expect(filterRows(table, columns, 'loup', columns[10], 0)).toEqual([]);
      expect(filterRows(table, columns, '1', columns[0], 0)).toEqual([0]);
    });

    it('moves the rows after a deleted one up', () => {
      expect(rowsAfterDelete([0, 2, 5, 7], 5)).toEqual([0, 2, 6]);
      expect(rowsAfterDelete([0, 2, 7], 5)).toEqual([0, 2, 6]);
    });
  });

  describe('virtualization', () => {
    it('lists the visible rows with some overscan, within the table', () => {
      expect(visibleRows(0, 10 * ROW_HEIGHT, 1000)).toEqual([0, 15]);
      expect(visibleRows(100 * ROW_HEIGHT + 3, 10 * ROW_HEIGHT, 1000)).toEqual([95, 116]);
      expect(visibleRows(0, 10 * ROW_HEIGHT, 3)).toEqual([0, 3]);
      expect(visibleRows(100 * ROW_HEIGHT, 10 * ROW_HEIGHT, 3)).toEqual([95, 95]);
    });

    it('lists the columns overlapping the viewport', () => {
      const columns = gridColumns(family().columns);
      expect(visibleColumns(columns, 0, 300)).toEqual([0, 3]);
      expect(visibleColumns(columns, 560, 100)).toEqual([5, 6]);
      expect(visibleColumns(columns, 100000, 100)).toEqual([11, 12]);
      expect(visibleColumns([], 0, 100)).toEqual([0, 0]);
    });
  });

  it('describes a column in its header tooltip', () => {
    expect(columnTooltip(column('int32'), 'unverified')).toBe('int32');
    expect(
      columnTooltip(
        column('int32', {
          isArray: true,
          arraySize: 2,
          foreignKey: { table: 'SkillLine', column: 'ID' },
          verified: false,
          comment: 'note',
        }),
        'unverified',
      ),
    ).toBe('int32[2] · → SkillLine.ID · unverified · note');
  });

  it('builds test files the library reads back', () => {
    expect(openDbc(buildWdbc([])).rowCount).toBe(0);
    expect(openDbc(buildWdbc([[1, 'a', 'a']])).getRow(0)).toEqual({ field_0: 1, field_1: 1, field_2: 1 });
  });
});
