import { DbcError } from '@helias32/dbc-ts';
import { DbcCodecService } from './dbc-codec.service';
import { buildWdb2, buildWdb4, buildWdbc, buildWdc3, CREATURE_FAMILY, spellFocusObject, TEST_DBD } from './dbc-test-files';

describe('DbcCodecService', () => {
  const codec = new DbcCodecService();
  const WRATH = '3.3.5.12340';

  it('opens a DBC with the definition of the selected build, whatever the case and folder of the name', async () => {
    const { table, ...opened } = await codec.open(CREATURE_FAMILY, 'DBFilesClient\\creaturefamily.DBC', WRATH);

    expect(opened).toEqual({ build: WRATH, detected: false, definition: 'CreatureFamily' });
    expect(table.rowCount).toBe(3);
    expect(table.getValue(0, 'Name_lang')).toEqual(expect.objectContaining({ values: expect.arrayContaining(['Wolf', 'Loup']) }));
  });

  it.each([
    { build: '1.12.1.5875', locales: 8 as const },
    { build: '2.4.3.8606', locales: 16 as const },
    { build: '4.3.4.15595', locales: 1 as const },
  ])('opens a DBC of $build, with $locales strings per localized text', async ({ build, locales }) => {
    const bytes = buildWdbc(spellFocusObject(locales, ['Anvil', 'Forge']));
    const { table, ...opened } = await codec.open(bytes, 'SpellFocusObject.dbc', build);

    expect(opened).toEqual({ build, detected: false, definition: 'SpellFocusObject' });
    expect(table.schema.locales).toBe(locales);
    const name = table.getValue(1, 'Name_lang');
    expect(name).toEqual(locales === 1 ? 'Forge' : { values: ['Forge', ...Array(locales - 1).fill('')], flags: 0 });
    expect(codec.toBytes(table)).toEqual(bytes);
  });

  it('opens a table without a definition with raw columns', async () => {
    const { table, ...opened } = await codec.open(buildWdbc([[1, 2]]), 'MyCustomTable.dbc', WRATH);

    expect(opened).toEqual({ build: WRATH, detected: false, fallback: 'no-definition', readOnly: false });
    expect(table.columns.map((column) => column.name)).toEqual(['field_0', 'field_1']);
  });

  it('opens a table whose definition does not fit the file with raw columns', async () => {
    const { table, fallback } = await codec.open(buildWdbc([[1, 2, 3]]), 'CreatureFamily.dbc', WRATH);

    expect(fallback).toBe('definition-mismatch');
    expect(table.fieldCount).toBe(3);
  });

  it('rejects a definition of the right size that reads numbers as string offsets', async () => {
    const { table, fallback } = await codec.open(buildWdbc([[1, 9999]]), 'SpellFocusObject.dbc', '4.3.4.15595');

    expect(fallback).toBe('definition-mismatch');
    expect(table.getRow(0)).toEqual({ field_0: 1, field_1: 9999 });
  });

  describe('WDB2', () => {
    const records = spellFocusObject(1, ['Anvil', 'Forge']);

    it('uses the build of the header, not the selected one', async () => {
      const { table, ...opened } = await codec.open(buildWdb2(15595, records), 'SpellFocusObject.db2', WRATH);

      expect(opened).toEqual({ build: '4.3.4.15595', detected: true, definition: 'SpellFocusObject' });
      expect(table.getRow(0)).toEqual({ ID: 1, Name_lang: 'Anvil' });
    });

    it('uses the selected build when forced to', async () => {
      const { build, detected } = await codec.open(buildWdb2(15595, records), 'SpellFocusObject.db2', '5.4.8.18414', true);

      expect({ build, detected }).toEqual({ build: '5.4.8.18414', detected: false });
    });

    it('opens a table without a definition with raw columns, and writes it back byte for byte', async () => {
      const bytes = buildWdb2(12340, [[7, 8]]);
      const { table, fallback, readOnly } = await codec.open(bytes, 'MyCustomTable.db2', WRATH);

      expect(fallback).toBe('no-definition');
      expect(readOnly).toBe(false);
      expect(table.format).toBe('WDB2');
      expect(table.getRow(0)).toEqual({ field_0: 7, field_1: 8 });
      expect(codec.toBytes(table)).toEqual(bytes);
    });
  });

  describe('raw columns', () => {
    const records = spellFocusObject(1, ['Anvil', 'Forge']);

    it('are read-only for a WDB2 file with an index, which holds the lengths of the strings', async () => {
      const bytes = buildWdb2(15595, records, true);
      const raw = await codec.open(bytes, 'MyCustomTable.db2', WRATH);
      const { table, readOnly } = await codec.open(bytes, 'SpellFocusObject.db2', WRATH);

      expect(raw.readOnly).toBe(true);
      expect(readOnly).toBeUndefined();
      table.setValue(0, 'ID', 1);
      expect(codec.toBytes(table)).toEqual(bytes);
    });

    it('can be edited in a WDC3 file without strings', async () => {
      const { table, readOnly } = await codec.open(buildWdc3(['', ''], { layoutHash: 1 }), 'MyCustomTable.db2', WRATH);
      expect(readOnly).toBe(false);

      table.setValue(1, 'field_0', 7);
      const saved = await codec.open(codec.toBytes(table), 'MyCustomTable.db2', WRATH);

      expect([0, 1].map((row) => saved.table.getRow(row))).toEqual([
        { ID: 1, field_0: 0 },
        { ID: 2, field_0: 7 },
      ]);
    });
  });

  describe('WDB4', () => {
    it('uses the definition of the selected build', async () => {
      const { table, ...opened } = await codec.open(buildWdb4([[1], [2]]), 'ManifestInterfaceActionIcon.db2', '7.3.5.26972');

      expect(opened).toEqual({ build: '7.3.5.26972', detected: false, definition: 'ManifestInterfaceActionIcon' });
      expect(table.getRow(1)).toEqual({ ID: 2 });
    });

    it('ignores the definitions of the clients that had no DB2 files, which can never fit', async () => {
      const { table, fallback, readOnly } = await codec.open(buildWdb4([[1, 2]]), 'SpellFocusObject.db2', WRATH);

      expect(fallback).toBe('no-definition');
      expect(readOnly).toBe(false);
      expect(table.getRow(0)).toEqual({ field_0: 1, field_1: 2 });
    });

    it('tells when a file cannot be opened without a definition', async () => {
      const error = await codec.open(buildWdb4([[1, 2]], 1), 'MyCustomTable.db2', WRATH).catch((cause: unknown) => cause);

      expect(codec.needsDefinition(error)).toBe(true);
      expect(codec.needsDefinition(new Error('boom'))).toBe(false);
    });
  });

  describe('layout hash', () => {
    const bytes = buildWdc3(['Anvil', 'Forge']);

    it('looks in the selected build first', async () => {
      const { table, ...opened } = await codec.open(bytes, 'SpellName.db2', '11.2.7.65299');

      expect(opened).toEqual({ build: '11.2.7.65299', detected: true, definition: 'SpellName' });
      expect(table.getRow(1)).toEqual({ ID: 2, Name_lang: 'Forge' });
    });

    it('looks in the other builds, newest first, for the table named like the file among those sharing the hash', async () => {
      const names = ['SpellName', 'SpellFocusObject', 'RolodexType'].map(async (name) => {
        const { build, definition } = await codec.open(bytes, `${name}.db2`, WRATH);
        return [build, definition];
      });

      expect(await Promise.all(names)).toEqual([
        ['5.5.4.71089', 'SpellName'],
        ['5.5.4.71089', 'SpellFocusObject'],
        ['3.4.5.61934', 'RolodexType'],
      ]);
    });

    it('still finds the layout of a renamed file', async () => {
      const { table, ...opened } = await codec.open(bytes, 'Renamed.db2', WRATH);

      expect(opened).toEqual({ build: '5.5.4.71089', detected: true, definition: expect.any(String) });
      expect(table.columns.length).toBe(2);
    });

    it('opens a file whose hash no build knows with raw columns, read-only as its strings would break', async () => {
      const { table, ...opened } = await codec.open(buildWdc3(['Anvil'], { layoutHash: 1 }), 'SpellName.db2', WRATH);

      expect(opened).toEqual({ detected: false, fallback: 'no-definition', readOnly: true });
      expect(table.columns.map((column) => column.name)).toEqual(['ID', 'field_0']);
    });

    it('writes an edited file that reads back the same', async () => {
      const { table } = await codec.open(bytes, 'SpellName.db2', WRATH);
      table.setValue(0, 'Name_lang', 'Black Anvil');

      const saved = await codec.open(codec.toBytes(table), 'SpellName.db2', WRATH);

      expect([0, 1].map((row) => saved.table.getRow(row))).toEqual([
        { ID: 1, Name_lang: 'Black Anvil' },
        { ID: 2, Name_lang: 'Forge' },
      ]);
    });

    it('counts the encrypted rows that the file does not hold', async () => {
      const { table } = await codec.open(buildWdc3(['Anvil'], { encryptedRows: 2 }), 'SpellName.db2', WRATH);

      expect(table.rowCount).toBe(1);
      expect(table.db2?.skippedRecords).toBe(2);
    });
  });

  describe('definitions of the user', () => {
    const dbc = buildWdbc([[1, 'Anvil']]);
    const wdb2 = buildWdb2(13623, [[1, 'Anvil']]);
    const wdc3 = buildWdc3(['Anvil'], { layoutHash: 0xabcd });
    const wdb4 = buildWdb4([[1, 0]]);

    it('proposes the build of the .dbd that fits the open file, else the given one', () => {
      expect(codec.suggestBuild(TEST_DBD, dbc, WRATH)).toBe(WRATH);
      expect(codec.suggestBuild(TEST_DBD, wdb2, WRATH)).toBe('4.0.6.13623');
      expect(codec.suggestBuild(TEST_DBD, wdc3, WRATH)).toBe('8.0.1.28153');
      expect(codec.suggestBuild(TEST_DBD, buildWdc3(['Anvil']), WRATH)).toBe(WRATH);
      expect(codec.suggestBuild(TEST_DBD, buildWdb2(14007, [[1, 'Anvil']]), WRATH)).toBe('4.2.2.14007');
      expect(codec.suggestBuild(TEST_DBD, buildWdb2(14100, [[1, 'Anvil']]), WRATH)).toBe('5.0.1.14100');
      expect(codec.suggestBuild(TEST_DBD, buildWdb2(15595, [[1, 'Anvil']]), WRATH)).toBe(WRATH);
      expect(codec.suggestBuild(TEST_DBD, buildWdc3(['Anvil'], { layoutHash: 0xabce }), WRATH)).toBe('8.1.5.30706');
      expect(codec.suggestBuild(TEST_DBD, wdb4, WRATH)).toBe(WRATH);
      expect(() => codec.suggestBuild('nope', dbc, WRATH)).toThrow(DbcError);
    });

    it('opens a file with a definition', () => {
      const definition = codec.readDefinition(TEST_DBD, 'Custom', dbc, ` ${WRATH} `);
      const { table, ...opened } = codec.openWithDefinition(dbc, definition);

      expect(opened).toEqual({ build: WRATH, detected: false, definition: 'Custom', loadedDefinition: true });
      expect(table.getRow(0)).toEqual({ ID: 1, MyName: 'Anvil' });
    });

    it('finds the layout of a DB2 file by its hash, whatever the build', () => {
      const { table } = codec.openWithDefinition(wdc3, codec.readDefinition(TEST_DBD, 'Custom', wdc3, WRATH));

      expect(table.getRow(0)).toEqual({ ID: 1, MyName: 'Anvil' });
    });

    it.each([
      { format: 'WDBC', bytes: dbc },
      { format: 'WDB2', bytes: wdb2 },
      { format: 'WDC3', bytes: wdc3 },
    ])('uses it again for the $format files of that table and version, until it is forgotten', async ({ bytes }) => {
      const loaded = async (name: string, build: string, forced = false) =>
        !!(await codec.open(bytes, name, build, forced)).loadedDefinition;
      codec.rememberDefinition('Custom.dbc', bytes, WRATH, codec.readDefinition(TEST_DBD, 'Custom', bytes, WRATH));

      expect(await loaded('DBFilesClient\\custom.DBC', WRATH)).toBe(true);
      expect(await loaded('Other.dbc', WRATH)).toBe(false);
      expect(await loaded('Custom.dbc', WRATH, true)).toBe(false);

      codec.forgetDefinition('custom.dbc');
      expect(await loaded('Custom.dbc', WRATH)).toBe(false);
    });

    it('does not use it for another version, or for a file it does not fit', async () => {
      codec.rememberDefinition('Custom.dbc', dbc, WRATH, codec.readDefinition(TEST_DBD, 'Custom', dbc, WRATH));

      expect((await codec.open(dbc, 'Custom.dbc', '4.3.4.15595')).fallback).toBe('no-definition');
      expect((await codec.open(buildWdbc([[1, 2, 3]]), 'Custom.dbc', WRATH)).fallback).toBe('no-definition');
      codec.forgetDefinition('Custom.dbc');
    });

    it('does not use the definition of a DBC for a WDB4 file of the same name', async () => {
      codec.rememberDefinition('Custom.dbc', dbc, WRATH, codec.readDefinition(TEST_DBD, 'Custom', dbc, WRATH));

      expect((await codec.open(wdb4, 'Custom.db2', WRATH)).fallback).toBe('no-definition');
      codec.forgetDefinition('Custom.dbc');
    });

    it('does not use the definition of a WDB4 file with another selected version', async () => {
      codec.rememberDefinition('Custom.db2', wdb4, WRATH, codec.readDefinition(TEST_DBD, 'Custom', wdb4, WRATH));

      expect((await codec.open(wdb4, 'Custom.db2', WRATH)).loadedDefinition).toBe(true);
      expect((await codec.open(wdb4, 'Custom.db2', '7.3.5.26972')).loadedDefinition).toBeUndefined();
      codec.forgetDefinition('Custom.db2');
    });

    it('throws the errors that are not about the layout', async () => {
      codec.rememberDefinition('Custom.dbc', dbc, WRATH, { build: WRATH, schema: { locales: 0, fields: [] } });

      await expect(codec.open(dbc, 'Custom.dbc', WRATH)).rejects.toThrow('Invalid locale count');
      codec.forgetDefinition('Custom.dbc');
    });

    it('tells why a definition cannot be used', () => {
      const keyOf = (run: () => unknown): string => {
        try {
          run();
        } catch (error) {
          return codec.definitionErrorKey(error);
        }
        return '';
      };
      const read = (dbd: string, bytes: Uint8Array, build = WRATH) =>
        keyOf(() => codec.openWithDefinition(bytes, codec.readDefinition(dbd, 'Custom', bytes, build)));

      expect(read('nope', dbc)).toBe('BAD_DBD');
      expect(read(TEST_DBD, dbc, '1.12.1.5875')).toBe('NO_DEFINITION');
      expect(read(TEST_DBD, buildWdbc([[1, 2, 3]]))).toBe('MISMATCH');
      expect(read(TEST_DBD, dbc, 'nope')).toBe('OTHER');
      expect(codec.definitionErrorKey(new Error('boom'))).toBe('OTHER');
    });
  });

  it('throws other errors', async () => {
    await expect(codec.open(new Uint8Array(4), 'CreatureFamily.dbc', WRATH)).rejects.toThrow(DbcError);
  });

  it('throws the errors of the file itself that show up only when reading its rows', async () => {
    const bytes = buildWdc3(['Anvil', 'Forge']);
    // Unknown compression in the column info, just before the first section.
    bytes[72 + 40 + 4 + 8] = 99;

    await expect(codec.open(bytes, 'SpellName.db2', WRATH)).rejects.toThrow('Unknown compression');
  });

  it('tells which files have a layout hash', () => {
    expect(codec.hasLayoutHash(buildWdc3(['Anvil']))).toBe(true);
    expect(codec.hasLayoutHash(buildWdb4([[1]]))).toBe(false);
    expect(codec.hasLayoutHash(CREATURE_FAMILY)).toBe(false);
  });

  it('knows the bundled builds', () => {
    expect(codec.isKnownBuild(WRATH)).toBe(true);
    expect(codec.isKnownBuild('3.3.5.1')).toBe(false);
    expect(codec.isKnownBuild(null)).toBe(false);
  });

  it('writes an unchanged table back byte for byte', async () => {
    const { table } = await codec.open(CREATURE_FAMILY, 'CreatureFamily.dbc', WRATH);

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
