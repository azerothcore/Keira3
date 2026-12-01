import { planMerge } from './mpq-merge';

describe('planMerge', () => {
  it('takes each file from the last source that has it, matching names case-insensitively', () => {
    const plan = planMerge([
      ['a.txt', 'DBFilesClient\\Spell.dbc', 'only-first.txt'],
      ['DBFILESCLIENT\\SPELL.DBC', 'b.txt'],
      ['A.TXT', 'dbfilesclient\\spell.dbc'],
    ]);

    expect(plan.files).toEqual([
      { name: 'A.TXT', source: 2 },
      { name: 'dbfilesclient\\spell.dbc', source: 2 },
      { name: 'only-first.txt', source: 0 },
      { name: 'b.txt', source: 1 },
    ]);
    expect(plan.conflicts).toEqual([
      { name: 'A.TXT', sources: [0, 2] },
      { name: 'dbfilesclient\\spell.dbc', sources: [0, 1, 2] },
    ]);
  });

  it('does not count a name listed twice by the same source (one entry per locale) as a conflict', () => {
    expect(planMerge([['x.wav', 'X.wav']])).toEqual({ files: [{ name: 'x.wav', source: 0 }], conflicts: [] });
  });

  it('handles no sources', () => {
    expect(planMerge([])).toEqual({ files: [], conflicts: [] });
  });
});
