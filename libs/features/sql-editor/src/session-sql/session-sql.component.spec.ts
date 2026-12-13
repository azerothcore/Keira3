import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { SessionSqlService } from '@keira/shared/common-services';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { TooltipDirective } from 'ngx-bootstrap/tooltip';
import { ClipboardService } from 'ngx-clipboard';
import { SessionSqlComponent } from './session-sql.component';

class SessionSqlPage extends PageObject<SessionSqlComponent> {
  emptyMessage(assert = true): HTMLElement {
    return this.query<HTMLElement>('.text-muted', assert);
  }
  copyAllBtn(assert = true): HTMLButtonElement {
    return this.query<HTMLButtonElement>('#copy-all-btn', assert);
  }
  get saveAllAsSqlBtn(): HTMLButtonElement {
    return this.query<HTMLButtonElement>('#save-all-as-sql-btn');
  }
  get clearAllBtn(): HTMLButtonElement {
    return this.query<HTMLButtonElement>('#clear-all-btn');
  }
  entryTables(): string[] {
    return Array.from(this.queryAll<HTMLElement>('.content-block strong')).map((el) => el.innerText);
  }
  removeEntryBtn(index: number): HTMLButtonElement {
    return this.query<HTMLButtonElement>(`#remove-entry-btn-${index}`);
  }
}

describe('SessionSqlComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TooltipDirective, SessionSqlComponent, TranslateTestingModule],
      providers: [provideZonelessChangeDetection(), provideNoopAnimations()],
    }).compileComponents();
  });

  const setup = () => {
    const fixture = TestBed.createComponent(SessionSqlComponent);
    const page = new SessionSqlPage(fixture);
    const service = TestBed.inject(SessionSqlService);
    page.detectChanges();

    return { page, service };
  };

  it('shows the empty message when there are no entries', () => {
    const { page } = setup();

    expect(page.emptyMessage().innerText).toContain('SESSION_SQL.EMPTY');
    expect(page.copyAllBtn(false)).toBeNull();
  });

  it('lists every entry, in the order they were added', () => {
    const { page, service } = setup();

    service.add('creature_template', '-- creature query');
    service.add('item_template', '-- item query');
    page.detectChanges();

    expect(page.entryTables()).toEqual(['creature_template', 'item_template']);
  });

  it('removes only the clicked entry', () => {
    const { page, service } = setup();
    service.add('creature_template', '-- creature query');
    service.add('item_template', '-- item query');
    page.detectChanges();

    page.clickElement(page.removeEntryBtn(0));

    expect(page.entryTables()).toEqual(['item_template']);
  });

  it('clears every entry', () => {
    const { page, service } = setup();
    service.add('creature_template', '-- creature query');
    page.detectChanges();

    page.clickElement(page.clearAllBtn);

    expect(page.entryTables()).toEqual([]);
    expect(page.emptyMessage().innerText).toContain('SESSION_SQL.EMPTY');
  });

  it('copies every entry joined by a newline, adding a trailing semicolon to entries missing one', () => {
    const { page, service } = setup();
    service.add('creature_template', '-- creature query');
    service.add('item_template', '-- item query;');
    page.detectChanges();
    const spy = vi.spyOn(TestBed.inject(ClipboardService), 'copyFromContent').mockImplementation(() => undefined);

    page.clickElement(page.copyAllBtn());

    expect(spy).toHaveBeenCalledExactlyOnceWith('-- creature query;\n-- item query;');
  });

  it('does not add a second semicolon to an entry that already ends with one, even with trailing whitespace', () => {
    const { page, service } = setup();
    service.add('creature_template', '-- creature query;\n');
    page.detectChanges();
    const spy = vi.spyOn(TestBed.inject(ClipboardService), 'copyFromContent').mockImplementation(() => undefined);

    page.clickElement(page.copyAllBtn());

    expect(spy).toHaveBeenCalledExactlyOnceWith('-- creature query;\n');
  });

  it('downloads every entry joined by a newline as session.sql', async () => {
    const { page, service } = setup();
    service.add('creature_template', '-- creature query');
    service.add('item_template', '-- item query');
    page.detectChanges();
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:session');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    page.clickElement(page.saveAllAsSqlBtn);

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0][0];
    expect(blob.type).toBe('application/sql');
    await expect(blob.text()).resolves.toBe('-- creature query;\n-- item query;');
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('session.sql');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:session');
    vi.unstubAllGlobals();
  });
});
