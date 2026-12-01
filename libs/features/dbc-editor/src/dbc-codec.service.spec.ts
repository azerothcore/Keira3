import { DbcError } from '@helias32/dbc-ts';
import { DbcCodecService } from './dbc-codec.service';
import { buildWdbc, CREATURE_FAMILY } from './dbc-test-files';

describe('DbcCodecService', () => {
  const codec = new DbcCodecService();

  it('opens a 3.3.5a table with its bundled definition, whatever the case and folder of the name', () => {
    const { table, definition, fallback } = codec.open(CREATURE_FAMILY, 'DBFilesClient\\creaturefamily.DBC');

    expect(definition).toBe('CreatureFamily');
    expect(fallback).toBeUndefined();
    expect(table.rowCount).toBe(3);
    expect(table.getValue(0, 'Name_lang')).toEqual(expect.objectContaining({ values: expect.arrayContaining(['Wolf', 'Loup']) }));
  });

  it('opens a table without a definition with raw columns', () => {
    const { table, definition, fallback } = codec.open(buildWdbc([[1, 2]]), 'MyCustomTable.dbc');

    expect(definition).toBeUndefined();
    expect(fallback).toBe('no-definition');
    expect(table.columns.map((column) => column.name)).toEqual(['field_0', 'field_1']);
  });

  it('opens a table whose definition does not fit the file with raw columns', () => {
    const { table, fallback } = codec.open(buildWdbc([[1, 2, 3]]), 'CreatureFamily.dbc');

    expect(fallback).toBe('definition-mismatch');
    expect(table.fieldCount).toBe(3);
  });

  it('throws other errors', () => {
    expect(() => codec.open(new Uint8Array(4), 'CreatureFamily.dbc')).toThrow(DbcError);
  });

  it('writes an unchanged table back byte for byte', () => {
    const { table } = codec.open(CREATURE_FAMILY, 'CreatureFamily.dbc');

    expect(codec.toBytes(table)).toEqual(CREATURE_FAMILY);
  });

  it('lists the 16 locstring locales of 3.3.5a', () => {
    expect(codec.locales.slice(0, 3)).toEqual(['enUS', 'koKR', 'frFR']);
    expect(codec.locales.length).toBe(16);
  });

  it('formats errors', () => {
    expect(codec.errorMessage(new Error('boom'))).toBe('boom');
    expect(codec.errorMessage('text')).toBe('text');
  });
});
