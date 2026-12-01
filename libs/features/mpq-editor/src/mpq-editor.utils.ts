import { AUDIO_TYPES, FILE_FLAGS, MpqFolder, MpqSort, MpqTreeRow, TEXT_EXTENSIONS } from './mpq-editor.model';
import { MpqFileEntry } from './worker/mpq-protocol';

const compareKeys = (left: string, right: string): number => (left < right ? -1 : left > right ? 1 : 0);

/**
 * Sorts by case-insensitive name. The lowercase keys are computed once, not on each comparison: a client archive
 * has 80 000 files.
 */
export function sortByName<T extends { name: string }>(items: readonly T[], descending = false): T[] {
  const sign = descending ? -1 : 1;
  return items
    .map((item) => ({ item, key: item.name.toLowerCase() }))
    .sort((a, b) => sign * compareKeys(a.key, b.key))
    .map(({ item }) => item);
}

/** Folders are matched case-insensitively and spelled as first met, as the client treats MPQ paths. */
export function buildTree(files: readonly MpqFileEntry[], rootName: string): MpqFolder {
  const root: MpqFolder = { path: '', name: rootName, folders: [], files: [], fileCount: 0 };
  const folders = new Map<string, MpqFolder>([['', root]]);
  for (const file of files) {
    const parts = file.name.split('\\');
    let folder = root;
    folder.fileCount++;
    let path = '';
    for (const part of parts.slice(0, -1)) {
      path += part + '\\';
      const key = path.toLowerCase();
      let child = folders.get(key);
      if (!child) {
        child = { path, name: part, folders: [], files: [], fileCount: 0 };
        folders.set(key, child);
        folder.folders.push(child);
      }
      folder = child;
      folder.fileCount++;
    }
    folder.files.push(file);
  }
  for (const folder of folders.values()) {
    folder.folders = sortByName(folder.folders);
    folder.files = sortByName(folder.files);
  }
  return root;
}

export function findFolder(root: MpqFolder, path: string): MpqFolder | undefined {
  let folder: MpqFolder | undefined = root;
  const key = path.toLowerCase();
  while (folder && folder.path.toLowerCase() !== key) {
    folder = folder.folders.find((child) => key.startsWith(child.path.toLowerCase()));
  }
  return folder;
}

/** The tree as rows, descending only into the expanded folders (keys are lowercase paths). */
export function treeRows(root: MpqFolder, expanded: ReadonlySet<string>): MpqTreeRow[] {
  const rows: MpqTreeRow[] = [];
  const visit = (folder: MpqFolder, depth: number): void => {
    const isExpanded = expanded.has(folder.path.toLowerCase());
    rows.push({ folder, depth, expanded: isExpanded });
    if (isExpanded) {
      folder.folders.forEach((child) => visit(child, depth + 1));
    }
  };
  visit(root, 0);
  return rows;
}

/** Every file in the folder and its subfolders. */
export function folderFiles(folder: MpqFolder): MpqFileEntry[] {
  return [...folder.files, ...folder.folders.flatMap(folderFiles)];
}

/**
 * Files whose path contains the query, case-insensitively. With `*` or `?` the query is a wildcard pattern
 * matched against the whole path instead (`*.blp`, `Interface\Icons\Spell_*`).
 */
export function filterFiles(files: readonly MpqFileEntry[], query: string): MpqFileEntry[] {
  const needle = query.trim().toLowerCase();
  if (!/[*?]/.test(needle)) {
    return files.filter((file) => file.name.toLowerCase().includes(needle));
  }
  return files.filter((file) => matchWildcard(file.name.toLowerCase(), needle));
}

/**
 * Whether `pattern` (`*` any run of characters, `?` one character) matches the whole of `text`. On a mismatch it only
 * retries from the last `*`, so it takes at most text × pattern steps: a regex with several `.*` can backtrack for
 * minutes on a long path, freezing the UI while the user types.
 */
export function matchWildcard(text: string, pattern: string): boolean {
  let t = 0;
  let p = 0;
  let star = -1;
  let starText = 0;
  while (t < text.length) {
    if (pattern[p] === '*') {
      star = p++;
      starText = t;
    } else if (pattern[p] === '?' || pattern[p] === text[t]) {
      t++;
      p++;
    } else if (star >= 0) {
      p = star + 1;
      t = ++starText;
    } else {
      return false;
    }
  }
  while (pattern[p] === '*') {
    p++;
  }
  return p === pattern.length;
}

/** Sizes tie-break by name, ascending. */
export function sortFiles(files: readonly MpqFileEntry[], { column, descending }: MpqSort): MpqFileEntry[] {
  if (column === 'name') {
    return sortByName(files, descending);
  }
  const sign = descending ? -1 : 1;
  return sortByName(files).sort((a, b) => sign * (a[column] - b[column]));
}

/** Translation keys (under `MPQ_EDITOR.FLAGS`) of the flags set in `flags`. */
export function flagKeys(flags: number): string[] {
  return FILE_FLAGS.filter(({ bit }) => (flags & bit) !== 0).map(({ key }) => key);
}

export function fileName(path: string): string {
  return path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
}

export function extension(name: string): string {
  const base = fileName(name);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '';
}

export function previewKind(name: string): 'text' | 'blp' | 'audio' | undefined {
  const ext = extension(name);
  if (ext === '.blp') {
    return 'blp';
  }
  if (AUDIO_TYPES[ext]) {
    return 'audio';
  }
  return TEXT_EXTENSIONS.includes(ext) ? 'text' : undefined;
}

/**
 * Whether the file name is one of the archives a 3.3.5a client ships (`common.MPQ`, `patch-2.MPQ`,
 * `locale-enUS.MPQ`, `patch-enUS-3.MPQ`, …), as opposed to a custom patch.
 */
export function isClientArchive(path: string): boolean {
  return /^(common(-2)?|expansion|lichking|patch(-[23])?|(expansion-|lichking-)?(locale|speech)-[a-z]{4}|patch-[a-z]{4}(-[23])?|base-[a-z]{4}|backup-[a-z]{4})\.mpq$/i.test(
    fileName(path),
  );
}
