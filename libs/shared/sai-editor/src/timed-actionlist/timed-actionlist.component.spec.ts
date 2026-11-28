import { vi } from 'vitest';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { SmartScripts } from '@keira/shared/acore-world-model';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { Observable, of, Subject } from 'rxjs';
import { TimedActionlistComponent } from './timed-actionlist.component';
import { TimedActionlistSelection } from './timed-actionlist.model';

describe('TimedActionlistComponent', () => {
  @Component({
    template: `<keira-timed-actionlist [creatureId]="creatureId()" (timedActionlistOpened)="opened($event)" />`,
    imports: [TimedActionlistComponent],
  })
  class TestHostComponent {
    readonly creatureId = signal<string | number>(1234);
    readonly opened = vi.fn<(selection: TimedActionlistSelection) => void>();
  }

  class TimedActionlistPage extends PageObject<TestHostComponent> {
    get createBtn(): HTMLButtonElement {
      return this.query<HTMLButtonElement>('#create-timed-actionlist-btn', false);
    }
  }

  const buildRow = (entryorguid: number, id: number): SmartScripts => ({ ...new SmartScripts(), entryorguid, id });

  async function setup({ rows }: { rows: SmartScripts[] | Observable<SmartScripts[]> }) {
    TestBed.configureTestingModule({
      imports: [TestHostComponent, TranslateTestingModule],
      providers: [provideZonelessChangeDetection(), provideNoopAnimations()],
    });

    const queryService = TestBed.inject(MysqlQueryService);
    const getTimedActionlistsSpy = vi.spyOn(queryService, 'getTimedActionlists').mockReturnValue(Array.isArray(rows) ? of(rows) : rows);

    const fixture = TestBed.createComponent(TestHostComponent);
    const host = fixture.componentInstance;
    const page = new TimedActionlistPage(fixture);
    await fixture.whenStable();

    return { fixture, host, page, getTimedActionlistsSpy };
  }

  it('should show the timed actionlists of the creature', async () => {
    const { page, getTimedActionlistsSpy } = await setup({ rows: [buildRow(123400, 1), buildRow(123401, 2)] });

    expect(getTimedActionlistsSpy).toHaveBeenCalledExactlyOnceWith(1234);
    expect(page.getDatatableCell(0, 0).innerText).toContain('123400');
    expect(page.getDatatableCell(0, 1).innerText).toContain('1');
    expect(page.getDatatableCell(1, 0).innerText).toContain('123401');
    expect(page.getDatatableCell(1, 1).innerText).toContain('2');
  });

  it('should load the timed actionlists again when the creature changes', async () => {
    const { fixture, host, getTimedActionlistsSpy } = await setup({ rows: [] });

    host.creatureId.set(5678);
    await fixture.whenStable();

    expect(getTimedActionlistsSpy).toHaveBeenCalledTimes(2);
    expect(getTimedActionlistsSpy).toHaveBeenLastCalledWith(5678);
  });

  it('should open the timed actionlist of the clicked row', async () => {
    const { page, host } = await setup({ rows: [buildRow(123400, 0), buildRow(123401, 0)] });

    page.clickRowOfDatatable(1);

    expect(host.opened).toHaveBeenCalledExactlyOnceWith({ entryorguid: 123401, isNew: false });
  });

  describe('create button', () => {
    it('should be shown when the creature has no timed actionlists', async () => {
      const { page } = await setup({ rows: [] });

      expect(page.createBtn.innerText).toContain('SMARTAI.EDITOR.CREATE_TIMED_ACTIONLIST');
    });

    it('should open the first free id of the range as a new timed actionlist', async () => {
      // 123400 has two rows and 123402 is taken, so 123401 is the first gap.
      const { page, host } = await setup({ rows: [buildRow(123400, 0), buildRow(123400, 1), buildRow(123402, 0)] });

      page.clickElement(page.createBtn);

      expect(host.opened).toHaveBeenCalledExactlyOnceWith({ entryorguid: 123401, isNew: true });
    });

    it('should be hidden when every id of the range is taken', async () => {
      const rows = Array.from({ length: 100 }, (_, i) => buildRow(123400 + i, 0));
      const { page } = await setup({ rows });

      expect(page.createBtn).toBeNull();
    });

    it('should be hidden while the timed actionlists are loading', async () => {
      const { page } = await setup({ rows: new Subject<SmartScripts[]>() });

      expect(page.createBtn).toBeNull();
    });
  });
});
