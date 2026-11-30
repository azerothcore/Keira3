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
