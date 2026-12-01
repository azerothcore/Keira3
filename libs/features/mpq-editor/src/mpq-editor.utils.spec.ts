import { MpqFileEntry } from './worker/mpq-protocol';
import {
  buildTree,
  extension,
  fileName,
  filterFiles,
  findFolder,
  flagKeys,
  folderFiles,
  isClientArchive,
  matchWildcard,
  previewKind,
  sortByName,
  sortFiles,
  treeRows,
} from './mpq-editor.utils';

const file = (name: string, size = 1, compressedSize = 1): MpqFileEntry => ({ name, size, compressedSize, flags: 0 });

describe('mpq-editor utils', () => {
  const files = [
    file('Interface\\Icons\\b.blp'),
    file('readme.txt'),
    file('INTERFACE\\icons\\A.blp'),
    file('Interface\\Glues\\x.blp'),
    file('DBFilesClient\\Spell.dbc'),
  ];

  describe('buildTree', () => {
    it('groups files into folders case-insensitively, sorted, counting files recursively', () => {
      const root = buildTree(files, 'patch.MPQ');

      expect(root.name).toBe('patch.MPQ');
      expect(root.fileCount).toBe(5);
      expect(root.files.map((f) => f.name)).toEqual(['readme.txt']);
      expect(root.folders.map((f) => [f.path, f.fileCount])).toEqual([
        ['DBFilesClient\\', 1],
        ['Interface\\', 3],
      ]);
      const icons = root.folders[1].folders[1];
      expect(icons.path).toBe('Interface\\Icons\\');
      expect(icons.files.map((f) => f.name)).toEqual(['INTERFACE\\icons\\A.blp', 'Interface\\Icons\\b.blp']);
    });

    it('finds a folder by path, whatever the case', () => {
      const root = buildTree(files, 'p');

      expect(findFolder(root, '')).toBe(root);
      expect(findFolder(root, 'interface\\ICONS\\')?.name).toBe('Icons');
      expect(findFolder(root, 'Nope\\')).toBeUndefined();
    });

    it('lists the rows of the expanded folders only', () => {
      const root = buildTree(files, 'p');

      expect(treeRows(root, new Set([''])).map((row) => [row.folder.name, row.depth, row.expanded])).toEqual([
        ['p', 0, true],
        ['DBFilesClient', 1, false],
        ['Interface', 1, false],
      ]);
      expect(treeRows(root, new Set(['', 'interface\\'])).map((row) => row.folder.name)).toEqual([
        'p',
        'DBFilesClient',
        'Interface',
        'Glues',
        'Icons',
      ]);
      expect(treeRows(root, new Set()).map((row) => row.folder.name)).toEqual(['p']);
    });

    it('collects the files of a folder and its subfolders', () => {
      const root = buildTree(files, 'p');

      expect(folderFiles(root.folders[1]).map((f) => f.name)).toEqual([
        'Interface\\Glues\\x.blp',
        'INTERFACE\\icons\\A.blp',
        'Interface\\Icons\\b.blp',
      ]);
    });
  });

  describe('filterFiles', () => {
    it('matches a substring of the path, case-insensitively', () => {
      expect(filterFiles(files, ' ICONS\\ ').map((f) => f.name)).toEqual(['Interface\\Icons\\b.blp', 'INTERFACE\\icons\\A.blp']);
    });

    it('matches the whole path against * and ? wildcards', () => {
      expect(filterFiles(files, '*.dbc').map((f) => f.name)).toEqual(['DBFilesClient\\Spell.dbc']);
      expect(filterFiles(files, 'interface\\icons\\?.blp').map((f) => f.name)).toEqual([
        'Interface\\Icons\\b.blp',
        'INTERFACE\\icons\\A.blp',
      ]);
      expect(filterFiles(files, '*.(dbc)')).toEqual([]);
    });
  });

  describe('matchWildcard', () => {
    it.each([
      ['abc', 'abc', true],
      ['abc', 'a?c', true],
      ['abc', 'a*', true],
      ['abc', '*c', true],
      ['abc', '**', true],
      ['', '*', true],
      ['abcbc', 'a*bc', true],
      ['abc', 'ab', false],
      ['ab', 'abc', false],
      ['abc', 'a*d', false],
      ['abc', 'b*', false],
      ['a*c', 'a*', true],
    ])('%j against %j: %s', (text, pattern, expected) => {
      expect(matchWildcard(text, pattern)).toBe(expected);
    });

    it('fails fast on many stars before a suffix that never matches', () => {
      const text = 'a'.repeat(5_000);
      const start = performance.now();

      expect(matchWildcard(text, '*a'.repeat(20) + 'b')).toBe(false);
      expect(performance.now() - start).toBeLessThan(1_000);
    });
  });

  describe('sorting', () => {
    it('sorts by name either way', () => {
      expect(sortByName([file('b'), file('A'), file('a')]).map((f) => f.name)).toEqual(['A', 'a', 'b']);
      expect(sortFiles([file('b'), file('A'), file('c')], { column: 'name', descending: true }).map((f) => f.name)).toEqual([
        'c',
        'b',
        'A',
      ]);
    });

    it('sorts by size, ties by name', () => {
      const list = [file('c', 5, 1), file('a', 5, 3), file('b', 1, 2)];

      expect(sortFiles(list, { column: 'size', descending: false }).map((f) => f.name)).toEqual(['b', 'a', 'c']);
      expect(sortFiles(list, { column: 'compressedSize', descending: true }).map((f) => f.name)).toEqual(['a', 'b', 'c']);
    });
  });

  it('names the flags that are set', () => {
    expect(flagKeys(0x84000200)).toEqual(['COMPRESS', 'SECTOR_CRC']);
    expect(flagKeys(0)).toEqual([]);
  });

  it('splits names and extensions', () => {
    expect(fileName('C:\\Games\\Data\\patch.MPQ')).toBe('patch.MPQ');
    expect(fileName('/home/me/common.MPQ')).toBe('common.MPQ');
    expect(fileName('plain')).toBe('plain');
    expect(extension('Interface\\Icons\\A.BLP')).toBe('.blp');
    expect(extension('Folder.v2\\README')).toBe('');
    expect(extension('.hidden')).toBe('');
  });

  it.each([
    ['Interface\\Icons\\a.BLP', 'blp'],
    ['Interface\\AddOns\\x\\x.toc', 'text'],
    ['readme.TXT', 'text'],
    ['Sound\\Music\\a.WAV', 'audio'],
    ['b.ogg', 'audio'],
    ['DBFilesClient\\Spell.dbc', undefined],
  ])('previews %s as %s', (name, kind) => {
    expect(previewKind(name)).toBe(kind);
  });

  it.each([
    ['common.MPQ', true],
    ['common-2.MPQ', true],
    ['/Data/expansion.MPQ', true],
    ['lichking.MPQ', true],
    ['patch.MPQ', true],
    ['patch-3.MPQ', true],
    ['enUS\\locale-enUS.MPQ', true],
    ['expansion-speech-enUS.MPQ', true],
    ['lichking-locale-enUS.MPQ', true],
    ['patch-enUS-2.MPQ', true],
    ['base-enUS.MPQ', true],
    ['backup-enUS.MPQ', true],
    ['patch-4.MPQ', false],
    ['patch-enUS-4.MPQ', false],
    ['patch-a.mpq', false],
    ['xxpatch-enUS-M.MPQ', false],
  ])('%s is a client archive: %s', (path, expected) => {
    expect(isClientArchive(path)).toBe(expected);
  });
});
