/** Also compiled for the utility process (`tsconfig-worker.json`): it may only import from this folder. */

export interface MpqMergeFile {
  /** Spelled as in the source it comes from (MPQ names are case-insensitive). */
  name: string;
  /** Index of the source the file is taken from: the last one that has it. */
  source: number;
}

export interface MpqConflict {
  name: string;
  /** Indexes of every source that has the file, in order; the last one wins. */
  sources: number[];
}

export interface MpqMergePlan {
  files: MpqMergeFile[];
  conflicts: MpqConflict[];
}

/** Later sources override earlier ones. Names are matched case-insensitively, as the game client does. */
export function planMerge(listings: readonly (readonly string[])[]): MpqMergePlan {
  const byKey = new Map<string, MpqConflict>();
  listings.forEach((names, source) => {
    for (const name of names) {
      const key = name.toLowerCase();
      const entry = byKey.get(key);
      if (!entry) {
        byKey.set(key, { name, sources: [source] });
      } else if (entry.sources[entry.sources.length - 1] !== source) {
        entry.name = name;
        entry.sources.push(source);
      }
    }
  });
  const entries = [...byKey.values()];
  return {
    files: entries.map(({ name, sources }) => ({ name, source: sources[sources.length - 1] })),
    conflicts: entries.filter(({ sources }) => sources.length > 1),
  };
}
