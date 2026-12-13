import { Service, signal } from '@angular/core';

export interface SessionSqlEntry {
  table: string;
  query: string;
}

/** Queries added from any editor while running, kept until the app disconnects or is closed, so they can be reviewed and saved together later. */
@Service()
export class SessionSqlService {
  private readonly _entries = signal<SessionSqlEntry[]>([]);
  readonly entries = this._entries.asReadonly();

  /** Returns whether the query was added: an empty one is ignored. */
  add(table: string, query: string): boolean {
    if (!query) {
      return false;
    }
    this._entries.update((entries) => [...entries, { table, query }]);
    return true;
  }

  remove(index: number): void {
    this._entries.update((entries) => entries.filter((_entry, i) => i !== index));
  }

  clear(): void {
    this._entries.set([]);
  }
}
