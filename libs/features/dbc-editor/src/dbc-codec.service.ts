import { Service } from '@angular/core';
import {
  DbcError,
  DbcErrorCode,
  DbcHeader,
  DbcTable,
  findSchema,
  findSchemaByLayoutHash,
  formatBuild,
  LOCALES_16,
  openDbc,
  parseDbd,
  readDbcHeader,
  schemaFromDbd,
  TableSchema,
} from '@helias32/dbc-ts';
import { DBC_BUILDS, DbcBuild, DbcFallback, LoadedDefinition, OpenedDbc } from './dbc-editor.model';
import { buildForWdb2, buildsWithLayoutHashes, findBuild, tableName } from './dbc-editor.utils';

interface FoundDefinition {
  schema?: TableSchema;
  build?: string;
  detected: boolean;
}

/** Thin wrapper around the `dbc-ts` package, so components and specs can mock it. */
@Service()
export class DbcCodecService {
  readonly locales: readonly string[] = LOCALES_16;

  /** Definitions the user loaded for a table, with the version of its file. They last until the app closes. */
  private readonly userDefinitions = new Map<string, { version: string; definition: LoadedDefinition }>();

  /**
   * Opens a DBC or DB2 file with the bundled WoWDBDefs layout of the build it declares, or of the `selected` one when it
   * declares none. A table without a layout, or whose layout does not fit the file (custom server tables and columns),
   * opens with raw number columns. A definition loaded by the user for this table and version comes first. `forced` reads
   * the file with the bundled definitions, and a WDB2 one with the selected build whatever its header says.
   */
  async open(bytes: Uint8Array, fileName: string, selected: string, forced = false): Promise<OpenedDbc> {
    const header = readDbcHeader(bytes);
    const loaded = this.userDefinitions.get(tableName(fileName));
    if (loaded && !forced && loaded.version === versionOf(header, selected)) {
      try {
        return this.openWithDefinition(bytes, loaded.definition);
      } catch (error) {
        if (!doesNotFit(error)) {
          throw error;
        }
      }
    }
    const { schema, build, detected } = await this.findDefinition(header, fileName, selected, forced);
    if (!schema) {
      return { ...this.openRaw(bytes, 'no-definition'), build, detected };
    }
    try {
      return { table: this.openWith(bytes, schema), build, detected, definition: schema.name };
    } catch (error) {
      if (doesNotFit(error)) {
        return { ...this.openRaw(bytes, 'definition-mismatch'), build, detected };
      }
      throw error;
    }
  }

  /**
   * The build to read a `.dbd` file with: the one of its version block with the layout hash or the build number of the
   * open file, else `fallback`. Throws when the text is not a `.dbd` file.
   */
  suggestBuild(dbd: string, bytes: Uint8Array, fallback: string): string {
    const definition = parseDbd(dbd);
    const { wdb2, db2 } = readDbcHeader(bytes);
    const number = wdb2?.build ?? db2?.build;
    if (db2?.layoutHash) {
      const { layoutHash } = db2;
      const version = definition.versions.find(({ layoutHashes }) => layoutHashes.includes(layoutHash));
      const build = version?.builds[0] ?? version?.buildRanges[0]?.max;
      return build ? formatBuild(build) : fallback;
    }
    if (number === undefined) {
      return fallback;
    }
    // The header has only the last number of the build, so a range can also hold it by chance: exact builds come first.
    const exact = definition.versions.flatMap(({ builds }) => builds).find(({ build }) => build === number);
    const range = definition.versions
      .flatMap(({ buildRanges }) => buildRanges)
      .find(({ min, max }) => min.build <= number && number <= max.build);
    const build = exact ?? (range && { ...range.max, build: number });
    return build ? formatBuild(build) : fallback;
  }

  /** Reads the layout of a table from a WoWDBDefs `.dbd` file, by the layout hash of the open file or else by build. */
  readDefinition(dbd: string, name: string, bytes: Uint8Array, build: string): LoadedDefinition {
    const { db2 } = readDbcHeader(bytes);
    const schema = schemaFromDbd(dbd, build, { name, layoutHash: db2?.layoutHash });
    // DB2 files have one string per `locstring`, also when the build typed by the user is an older one.
    return { build: build.trim(), schema: db2 ? { ...schema, locales: 1 } : schema };
  }

  openWithDefinition(bytes: Uint8Array, { build, schema }: LoadedDefinition): OpenedDbc {
    return { table: this.openWith(bytes, schema), build, detected: false, definition: schema.name, loadedDefinition: true };
  }

  /** Uses the definition again for the files of the same table and version, until the app closes. */
  rememberDefinition(fileName: string, bytes: Uint8Array, selected: string, definition: LoadedDefinition): void {
    this.userDefinitions.set(tableName(fileName), { version: versionOf(readDbcHeader(bytes), selected), definition });
  }

  forgetDefinition(fileName: string): void {
    this.userDefinitions.delete(tableName(fileName));
  }

  /** Key of `DBC_EDITOR.DBD_ERROR` that explains why a `.dbd` file cannot be used. */
  definitionErrorKey(error: unknown): string {
    if (doesNotFit(error)) {
      return 'MISMATCH';
    }
    return error instanceof DbcError && (error.code === 'BAD_DBD' || error.code === 'NO_DEFINITION') ? error.code : 'OTHER';
  }

  private async findDefinition(header: DbcHeader, fileName: string, selected: string, forced: boolean): Promise<FoundDefinition> {
    if (header.db2?.layoutHash) {
      return this.findByLayoutHash(header.db2.layoutHash, fileName, selected);
    }
    const detected = !!header.wdb2 && !forced;
    const build = header.wdb2 && detected ? buildForWdb2(header.wdb2.build) : findBuild(selected);
    const schema = findSchema(await this.definitions(build), fileName);
    // DB2 files have one string per `locstring`, so the definitions of 1.x to 3.x can never fit them.
    const usable = !header.db2 || schema?.locales === 1;
    return { schema: usable ? schema : undefined, build: build.id, detected };
  }

  /**
   * Several tables can share a layout hash (`SpellName` and `SpellFocusObject`), so the one named like the file wins; any
   * other table with the hash still has the right layout, for a renamed file.
   */
  private async findByLayoutHash(hash: string, fileName: string, selected: string): Promise<FoundDefinition> {
    let sameLayout: FoundDefinition | undefined;
    for (const build of buildsWithLayoutHashes(selected)) {
      const definitions = await this.definitions(build);
      const named = findSchema(definitions, fileName);
      if (named?.layoutHashes?.includes(hash)) {
        return { schema: named, build: build.id, detected: true };
      }
      const schema = findSchemaByLayoutHash(definitions, hash);
      if (schema && !sameLayout) {
        sameLayout = { schema, build: build.id, detected: true };
      }
    }
    return sameLayout ?? { detected: false };
  }

  private async definitions(build: DbcBuild): Promise<Readonly<Record<string, TableSchema>>> {
    return (await build.load()).definitions;
  }

  /**
   * A layout of another version can have the size of the records and still read numbers as string offsets. In WDBC and
   * WDB2 files `dbc-ts` only notices when such a cell is read, so every string is read here, before the grid does it.
   */
  private openWith(bytes: Uint8Array, schema: TableSchema): DbcTable {
    const table = openDbc(bytes, { schema });
    if (table.db2) {
      return table;
    }
    const strings = table.columns.filter(({ type }) => type === 'string' || type === 'locstring');
    for (let row = 0; row < table.rowCount; row++) {
      strings.forEach(({ name }) => table.getValue(row, name));
    }
    return table;
  }

  /** Raw columns show the strings as numbers, so an edit of some files would damage them: those are read-only. */
  private openRaw(bytes: Uint8Array, fallback: DbcFallback): Pick<OpenedDbc, 'table' | 'fallback' | 'readOnly'> {
    const table = openDbc(bytes);
    const { stringBlockSize, wdb2 } = readDbcHeader(bytes);
    // From WDC2 on a string is stored as its distance from the field, which changes when the file is written again.
    const relativeStrings = ['WDC2', 'CLS1', 'WDC3', 'WDC4', 'WDC5'].includes(table.format) && stringBlockSize > 0;
    // The index of a WDB2 file holds the ID and the string lengths of each row, which only a definition can tell.
    const indexed = !!wdb2 && wdb2.maxId > 0;
    return { table, fallback, readOnly: relativeStrings || indexed };
  }

  /** Unchanged rows keep their bytes and string offsets, so an unchanged table is written back byte for byte. */
  toBytes(table: DbcTable): Uint8Array {
    return table.toBytes();
  }

  /** Whether a file failed to open because only a definition can tell its columns. */
  needsDefinition(error: unknown): boolean {
    return hasCode(error, 'SCHEMA_REQUIRED');
  }

  /** Whether the file carries a layout hash, which is looked up in every bundled build. */
  hasLayoutHash(bytes: Uint8Array): boolean {
    return !!readDbcHeader(bytes).db2?.layoutHash;
  }

  isKnownBuild(id: string | null): id is string {
    return DBC_BUILDS.some((build) => build.id === id);
  }

  errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}

/** What tells apart the versions of a table: its layout hash or the build in its header, and the selected build when that one is used. */
function versionOf({ db2, wdb2 }: DbcHeader, selected: string): string {
  if (db2) {
    return db2.layoutHash ?? `db2 ${db2.build} ${selected}`;
  }
  return wdb2 ? `wdb2 ${wdb2.build}` : selected;
}

function doesNotFit(error: unknown): boolean {
  return hasCode(error, 'SCHEMA_MISMATCH', 'BAD_STRING');
}

function hasCode(error: unknown, ...codes: DbcErrorCode[]): boolean {
  return error instanceof DbcError && codes.includes(error.code);
}
