import { Service } from '@angular/core';
import {
  DbcError,
  DbcErrorCode,
  DbcHeader,
  DbcTable,
  findSchema,
  findSchemaByLayoutHash,
  LOCALES_16,
  openDbc,
  readDbcHeader,
  TableSchema,
} from '@helias32/dbc-ts';
import { DBC_BUILDS, DbcBuild, DbcFallback, OpenedDbc } from './dbc-editor.model';
import { buildForWdb2, buildsWithLayoutHashes, findBuild } from './dbc-editor.utils';

interface FoundDefinition {
  schema?: TableSchema;
  build?: string;
  detected: boolean;
}

/** Thin wrapper around the `dbc-ts` package, so components and specs can mock it. */
@Service()
export class DbcCodecService {
  readonly locales: readonly string[] = LOCALES_16;

  /**
   * Opens a DBC or DB2 file with the bundled WoWDBDefs layout of the build it declares, or of the `selected` one when it
   * declares none. A table without a layout, or whose layout does not fit the file (custom server tables and columns),
   * opens with raw number columns. `forced` reads a WDB2 file with the selected build whatever its header says.
   */
  async open(bytes: Uint8Array, fileName: string, selected: string, forced = false): Promise<OpenedDbc> {
    const { schema, build, detected } = await this.findDefinition(readDbcHeader(bytes), fileName, selected, forced);
    if (!schema) {
      return { ...this.openRaw(bytes, 'no-definition'), build, detected };
    }
    try {
      return { table: this.openWith(bytes, schema), build, detected, definition: schema.name };
    } catch (error) {
      if (hasCode(error, 'SCHEMA_MISMATCH', 'BAD_STRING')) {
        return { ...this.openRaw(bytes, 'definition-mismatch'), build, detected };
      }
      throw error;
    }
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

function hasCode(error: unknown, ...codes: DbcErrorCode[]): boolean {
  return error instanceof DbcError && codes.includes(error.code);
}
