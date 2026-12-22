import { DbcTable, openDbc } from '@helias32/dbc-ts';
import { definitions } from '@helias32/dbc-ts/definitions/3.3.5.12340';

/** A 32-bit float field of a test record; plain numbers are written as 32-bit integers. */
export class TestFloat {
  constructor(readonly value: number) {}
}

export type TestField = number | string | TestFloat;

/**
 * Builds a WDBC file byte by byte, independently of `dbc-ts`: strings go to the string block (after its leading empty
 * string, each one once), the other fields are 4 bytes each.
 */
export function buildWdbc(records: readonly (readonly TestField[])[], fieldCount = records[0]?.length ?? 1): Uint8Array {
  const encoder = new TextEncoder();
  const strings = new Map<string, number>([['', 0]]);
  const block: number[] = [0];
  const offsetOf = (text: string): number => {
    if (!strings.has(text)) {
      strings.set(text, block.length);
      block.push(...encoder.encode(text), 0);
    }
    return strings.get(text) as number;
  };
  records.forEach((record) => record.forEach((field) => typeof field === 'string' && offsetOf(field)));
  const recordSize = fieldCount * 4;
  const bytes = new Uint8Array(20 + records.length * recordSize + block.length);
  const view = new DataView(bytes.buffer);
  bytes.set(encoder.encode('WDBC'));
  view.setUint32(4, records.length, true);
  view.setUint32(8, fieldCount, true);
  view.setUint32(12, recordSize, true);
  records.forEach((record, row) =>
    record.forEach((field, i) => {
      const at = 20 + row * recordSize + i * 4;
      if (field instanceof TestFloat) {
        view.setFloat32(at, field.value, true);
      } else if (typeof field === 'string') {
        view.setUint32(at, offsetOf(field), true);
      } else {
        view.setUint32(at, field >>> 0, true);
      }
    }),
  );
  view.setUint32(16, block.length, true);
  bytes.set(block, 20 + records.length * recordSize);
  return bytes;
}

/**
 * A record of the 3.3.5a `CreatureFamily.dbc` layout: ID, MinScale, MinScaleLevel, MaxScale, MaxScaleLevel,
 * SkillLine[2], PetFoodMask, PetTalentType, CategoryEnumID, Name_lang (16 locales + flags), IconFile.
 */
export function creatureFamily(id: number, name: string, icon: string, names: Record<number, string> = {}): TestField[] {
  const locales = Array.from({ length: 16 }, (_, locale) => (locale === 0 ? name : (names[locale] ?? '')));
  return [id, new TestFloat(0.5), 1, new TestFloat(1.25), 60, 208, 270, 1, 0, 1, ...locales, 0xff01fe, icon];
}

export const CREATURE_FAMILY = buildWdbc([
  creatureFamily(1, 'Wolf', 'Ability_Hunter_Pet_Wolf', { 2: 'Loup' }),
  creatureFamily(2, 'Cat', 'Ability_Hunter_Pet_Cat', { 2: 'Félin' }),
  creatureFamily(3, 'Spider', 'Ability_Hunter_Pet_Spider'),
]);

export function openCreatureFamily(bytes = CREATURE_FAMILY): DbcTable {
  return openDbc(bytes, { schema: definitions['CreatureFamily'] });
}

/**
 * Records of `SpellFocusObject`: an ID and a name, the smallest table with a localized string. Up to 3.x the name takes
 * `locales` strings and a flags field, later a single string.
 */
export function spellFocusObject(locales: 1 | 8 | 16, names: readonly string[]): TestField[][] {
  return names.map((name, i) => [i + 1, name, ...Array.from({ length: locales > 1 ? locales : 0 }, (_, j) => (j < locales - 1 ? '' : 0))]);
}

/**
 * A WDB2 file with the header of builds up to 12880 (32 bytes) or later (48 bytes). With `indexed`, an ID index follows the
 * header: the position of each row (from 1), then the length of its strings, for IDs 1, 2, …
 */
export function buildWdb2(build: number, records: readonly (readonly TestField[])[], indexed = false): Uint8Array {
  const wdbc = buildWdbc(records);
  const baseSize = build > 12880 ? 48 : 32;
  const headerSize = baseSize + (indexed ? records.length * 6 : 0);
  const bytes = new Uint8Array(headerSize + wdbc.length - 20);
  bytes.set(wdbc.subarray(0, 20));
  bytes.set(new TextEncoder().encode('WDB2'));
  const view = new DataView(bytes.buffer);
  view.setUint32(24, build, true);
  if (indexed) {
    view.setUint32(32, 1, true);
    view.setUint32(36, records.length, true);
    records.forEach((record, i) => {
      const length = record.reduce<number>((sum, field) => sum + (typeof field === 'string' ? field.length + 1 : 0), 0);
      view.setUint32(baseSize + i * 4, i + 1, true);
      view.setUint16(baseSize + records.length * 4 + i * 2, length, true);
    });
  }
  bytes.set(wdbc.subarray(20), headerSize);
  return bytes;
}

/** A WDB4 file without an ID list: each record holds its fields in `fieldSize` bytes. */
export function buildWdb4(records: readonly (readonly number[])[], fieldSize = 4): Uint8Array {
  const fieldCount = records[0].length;
  const bytes = new Uint8Array(52 + records.length * fieldCount * fieldSize);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('WDB4'));
  // Records, fields, record size, string table size, table hash, build, timestamp, min ID, max ID
  [records.length, fieldCount, fieldCount * fieldSize, 0, 0, 20740, 0, 1, records.length].forEach((value, i) =>
    view.setUint32(4 + i * 4, value, true),
  );
  records.flat().forEach((value, i) => bytes.set([value], 52 + i * fieldSize));
  return bytes;
}

/**
 * The `.dbd` of a table with an ID and a name. The number of the exact build 5.0.1.14100 is also inside the range before it,
 * so keep them in this order.
 */
export const TEST_DBD = `COLUMNS
int ID
string MyName

BUILD 3.3.5.12340
$id$ID<32>
MyName

BUILD 4.0.6.13623
$id$ID<32>
MyName

BUILD 4.1.0.13750-4.2.2.14545
$id$ID<32>
MyName

BUILD 5.0.1.14100
$id$ID<32>
MyName

LAYOUT 0000ABCE
BUILD 8.1.0.28724-8.1.5.30706
$noninline,id$ID<32>
MyName

LAYOUT 0000ABCD
BUILD 8.0.1.28153
$noninline,id$ID<32>
MyName
`;

/** Layout hash of `SpellName` and `SpellFocusObject` in the 5.5.4 and 11.2.7 definitions. */
export const NAME_LAYOUT_HASH = 0x782ee721;

export interface Wdc3Options {
  layoutHash?: number;
  /** Rows of a second section, encrypted and without its data. */
  encryptedRows?: number;
}

/** A WDC3 file with one string column and an ID list (1, 2, …). Without any text it has no string table. */
export function buildWdc3(names: readonly string[], { layoutHash = NAME_LAYOUT_HASH, encryptedRows = 0 }: Wdc3Options = {}): Uint8Array {
  const total = names.length + encryptedRows;
  const hasStrings = names.some((name) => name !== '');
  const strings = new TextEncoder().encode(hasStrings ? `\0${names.map((name) => `${name}\0`).join('')}` : '');
  const sections = encryptedRows ? 2 : 1;
  const firstSectionAt = 72 + sections * 40 + 4 + 24;
  const encryptedAt = firstSectionAt + names.length * 8 + strings.length;
  const bytes = new Uint8Array(encryptedAt + encryptedRows * 8);
  const view = new DataView(bytes.buffer);
  const u32 = (at: number, values: readonly number[]): void => values.forEach((value, i) => view.setUint32(at + i * 4, value, true));
  bytes.set(new TextEncoder().encode('WDC3'));
  // Records, fields, record size, string table size, table hash, layout hash, min ID, max ID, locale, flags (ID list)
  u32(4, [total, 1, 4, strings.length, 0, layoutHash, 1, total, 0, 4]);
  // Fields, packed data offset, lookup columns, column info size, common data size, pallet data size, sections
  u32(44, [1, 0, 0, 24, 0, 0, sections]);
  // Sections: key (8 bytes), offset, records, string table size, offset map end, ID list size
  u32(72, [0, 0, firstSectionAt, names.length, strings.length, 0, names.length * 4]);
  if (encryptedRows) {
    u32(112, [1, 0, encryptedAt, encryptedRows, 0, 0, encryptedRows * 4]);
  }
  // Column info: bit offset and size in the record
  view.setUint16(firstSectionAt - 22, 32, true);
  let stringAt = total * 4 + 1;
  names.forEach((name, i) => {
    // From WDC2 on, a string is stored as its distance from the field.
    u32(firstSectionAt + i * 4, [hasStrings ? stringAt - i * 4 : 0]);
    stringAt += new TextEncoder().encode(name).length + 1;
  });
  bytes.set(strings, firstSectionAt + names.length * 4);
  u32(
    firstSectionAt + names.length * 4 + strings.length,
    names.map((_, i) => i + 1),
  );
  return bytes;
}
