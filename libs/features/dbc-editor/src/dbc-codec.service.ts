import { Service } from '@angular/core';
import { DbcError, DbcTable, findSchema, LOCALES_16, openDbc } from '@helias32/dbc-ts';
import { definitions } from '@helias32/dbc-ts/definitions/3.3.5.12340';
import { OpenedDbc } from './dbc-editor.model';

/** Thin wrapper around the `dbc-ts` package, so components and specs can mock it. */
@Service()
export class DbcCodecService {
  readonly locales: readonly string[] = LOCALES_16;

  /**
   * Opens a 3.3.5a DBC with its bundled WoWDBDefs layout. A table without a layout, or whose layout does not fit the
   * file (custom server tables and columns), opens with one raw `uint32` column per field.
   */
  open(bytes: Uint8Array, fileName: string): OpenedDbc {
    const schema = findSchema(definitions, fileName);
    if (!schema) {
      return { table: openDbc(bytes), fallback: 'no-definition' };
    }
    try {
      return { table: openDbc(bytes, { schema }), definition: schema.name };
    } catch (error) {
      if (error instanceof DbcError && error.code === 'SCHEMA_MISMATCH') {
        return { table: openDbc(bytes), fallback: 'definition-mismatch' };
      }
      throw error;
    }
  }

  /** Unchanged rows keep their bytes and string offsets, so an unchanged table is written back byte for byte. */
  toBytes(table: DbcTable): Uint8Array {
    return table.toBytes();
  }

  errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
