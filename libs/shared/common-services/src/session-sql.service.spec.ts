import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { SessionSqlService } from './session-sql.service';

describe('SessionSqlService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideNoopAnimations()],
    });
  });

  it('should be defined, with no entries', () => {
    const service = TestBed.inject(SessionSqlService);

    expect(service).toBeDefined();
    expect(service.entries()).toEqual([]);
  });

  it('adds entries, keeping the order they were added in', () => {
    const service = TestBed.inject(SessionSqlService);

    expect(service.add('creature_template', '-- creature query')).toBe(true);
    expect(service.add('item_template', '-- item query')).toBe(true);

    expect(service.entries()).toEqual([
      { table: 'creature_template', query: '-- creature query' },
      { table: 'item_template', query: '-- item query' },
    ]);
  });

  it('does not add an entry with an empty query', () => {
    const service = TestBed.inject(SessionSqlService);

    expect(service.add('creature_template', '')).toBe(false);

    expect(service.entries()).toEqual([]);
  });

  it('removes the entry at the given index', () => {
    const service = TestBed.inject(SessionSqlService);
    service.add('creature_template', '-- creature query');
    service.add('item_template', '-- item query');

    service.remove(0);

    expect(service.entries()).toEqual([{ table: 'item_template', query: '-- item query' }]);
  });

  it('clears every entry', () => {
    const service = TestBed.inject(SessionSqlService);
    service.add('creature_template', '-- creature query');

    service.clear();

    expect(service.entries()).toEqual([]);
  });
});
