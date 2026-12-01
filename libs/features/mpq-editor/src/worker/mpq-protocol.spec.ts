import { normalizeArchiveName } from './mpq-protocol';

describe('normalizeArchiveName', () => {
  it.each([
    ['DBFilesClient/Spell.dbc', 'DBFilesClient\\Spell.dbc'],
    ['  /Interface//Icons\\\\a.blp/ ', 'Interface\\Icons\\a.blp'],
    ['\\', ''],
    ['', ''],
  ])('%j → %j', (name, expected) => {
    expect(normalizeArchiveName(name)).toBe(expected);
  });
});
