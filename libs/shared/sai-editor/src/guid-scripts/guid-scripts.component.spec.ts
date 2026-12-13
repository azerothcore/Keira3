import { vi } from 'vitest';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { GuidScriptRow } from '@keira/shared/constants';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { Observable, of, Subject } from 'rxjs';
import { GuidScriptsComponent } from './guid-scripts.component';

describe('GuidScriptsComponent', () => {
  @Component({
    template: `<keira-guid-scripts [creatureId]="creatureId()" (guidScriptOpened)="opened($event)" />`,
    imports: [GuidScriptsComponent],
  })
  class TestHostComponent {
    readonly creatureId = signal<string | number>(1234);
    readonly opened = vi.fn<(entryorguid: number) => void>();
  }

  class GuidScriptsPage extends PageObject<TestHostComponent> {}

  const buildRow = (entryorguid: number, guid: number, map: number): GuidScriptRow => ({ entryorguid, guid, map }) as GuidScriptRow;

  async function setup({ rows }: { rows: GuidScriptRow[] | Observable<GuidScriptRow[]> }) {
    TestBed.configureTestingModule({
      imports: [TestHostComponent, TranslateTestingModule],
      providers: [provideZonelessChangeDetection(), provideNoopAnimations()],
    });

    const queryService = TestBed.inject(MysqlQueryService);
    const getGuidScriptsSpy = vi.spyOn(queryService, 'getGuidScripts').mockReturnValue(Array.isArray(rows) ? of(rows) : rows);

    const fixture = TestBed.createComponent(TestHostComponent);
    const host = fixture.componentInstance;
    const page = new GuidScriptsPage(fixture);
    await fixture.whenStable();

    return { fixture, host, page, getGuidScriptsSpy };
  }

  it('should show the GUID-specific scripts of the creature', async () => {
    const { page, getGuidScriptsSpy } = await setup({ rows: [buildRow(-100, 100, 0), buildRow(-101, 101, 1)] });

    expect(getGuidScriptsSpy).toHaveBeenCalledExactlyOnceWith(1234);
    expect(page.getDatatableCell(0, 0).innerText).toContain('100');
    expect(page.getDatatableCell(0, 1).innerText).toContain('0');
    expect(page.getDatatableCell(1, 0).innerText).toContain('101');
    expect(page.getDatatableCell(1, 1).innerText).toContain('1');
  });

  it('should load the GUID-specific scripts again when the creature changes', async () => {
    const { fixture, host, getGuidScriptsSpy } = await setup({ rows: [] });

    host.creatureId.set(5678);
    await fixture.whenStable();

    expect(getGuidScriptsSpy).toHaveBeenCalledTimes(2);
    expect(getGuidScriptsSpy).toHaveBeenLastCalledWith(5678);
  });

  it('should open the GUID-specific script of the clicked row', async () => {
    const { page, host } = await setup({ rows: [buildRow(-100, 100, 0), buildRow(-101, 101, 1)] });

    page.clickRowOfDatatable(1);

    expect(host.opened).toHaveBeenCalledExactlyOnceWith(-101);
  });

  it('should show no rows while the GUID-specific scripts are loading', async () => {
    const { page } = await setup({ rows: new Subject<GuidScriptRow[]>() });

    expect(page.getDatatableRow(0, false)).toBeNull();
  });
});
