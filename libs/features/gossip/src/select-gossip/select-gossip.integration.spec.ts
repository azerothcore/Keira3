import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { SelectPageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { GossipMenu } from '@keira/shared/acore-world-model';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { ToastrModule } from 'ngx-toastr';
import { of } from 'rxjs';
import { GossipHandlerService } from '../gossip-handler.service';
import { SelectGossipComponent } from './select-gossip.component';
import { SelectGossipService } from './select-gossip.service';

class SelectGossipComponentPage extends SelectPageObject<SelectGossipComponent> {
  override ID_FIELD = 'MenuID';
}

describe('SelectGossip integration tests', () => {
  const value = 1200;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastrModule.forRoot(), ModalDirective, SelectGossipComponent, TranslateTestingModule],
      providers: [provideRouter([]), provideZonelessChangeDetection(), provideNoopAnimations(), GossipHandlerService],
    }).compileComponents();
  });

  function setup() {
    const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(() => undefined);
    const queryService = TestBed.inject(MysqlQueryService);
    const querySpy = vi.spyOn(queryService, 'query').mockReturnValue(of([{ max: 1 }]));

    const selectService = TestBed.inject(SelectGossipService);

    const fixture = TestBed.createComponent(SelectGossipComponent);
    const page = new SelectGossipComponentPage(fixture);
    const component = fixture.componentInstance;
    fixture.autoDetectChanges(true);
    fixture.detectChanges();

    return { navigateSpy, queryService, querySpy, selectService, fixture, page, component };
  }

  it('should correctly initialise', async () => {
    const { fixture, page, querySpy, component } = setup();
    await fixture.whenStable();
    expect(page.createInput.value).toEqual(`${component.customStartingId}`);
    page.expectNewEntityFree();
    expect(querySpy).toHaveBeenCalledWith('SELECT MAX(MenuID) AS max FROM gossip_menu;');
    expect(page.queryWrapper.innerText).toContain('SELECT * FROM `gossip_menu` LIMIT 50');
  });

  it('should correctly behave when inserting and selecting free id', async () => {
    const { fixture, page, querySpy, navigateSpy } = setup();
    await fixture.whenStable();
    querySpy.mockClear();
    querySpy.mockReturnValue(of([]));

    page.setInputValue(page.createInput, value);

    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(querySpy).toHaveBeenCalledWith(`SELECT * FROM \`gossip_menu\` WHERE (MenuID = ${value})`);
    page.expectNewEntityFree();

    page.clickElement(page.selectNewBtn);

    expect(navigateSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy).toHaveBeenCalledWith(['gossip/gossip-menu']);
    page.expectTopBarCreatingNew(value);
  });

  it('should correctly behave when inserting an existing entity', async () => {
    const { fixture, page, querySpy } = setup();
    await fixture.whenStable();
    querySpy.mockClear();
    querySpy.mockReturnValue(of(['mock value'] as any));

    page.setInputValue(page.createInput, value);

    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(querySpy).toHaveBeenCalledWith(`SELECT * FROM \`gossip_menu\` WHERE (MenuID = ${value})`);
    page.expectEntityAlreadyInUse();
  });

  for (const { testId, MenuID, TextID, limit, expectedQuery } of [
    {
      testId: 1,
      MenuID: 1200,
      TextID: 123,
      limit: '100',
      expectedQuery: "SELECT * FROM `gossip_menu` WHERE (`MenuID` LIKE '%1200%') AND (`TextID` LIKE '%123%') LIMIT 100",
    },
    {
      testId: 2,
      MenuID: '',
      TextID: 123,
      limit: '100',
      expectedQuery: "SELECT * FROM `gossip_menu` WHERE (`TextID` LIKE '%123%') LIMIT 100",
    },
    {
      testId: 3,
      MenuID: 1200,
      TextID: '',
      limit: '',
      expectedQuery: "SELECT * FROM `gossip_menu` WHERE (`MenuID` LIKE '%1200%')",
    },
  ]) {
    it(`searching an existing entity should correctly work [${testId}]`, () => {
      const { page, querySpy } = setup();
      querySpy.mockClear();
      // Note: this is different than in other editors
      if (MenuID) {
        page.setInputValue(page.searchIdInput, MenuID);
      }
      if (TextID) {
        page.setInputValue(page.searchNameInput, TextID);
      }
      page.setInputValue(page.searchLimitInput, limit);

      expect(page.queryWrapper.innerText).toContain(expectedQuery);

      page.clickElement(page.searchBtn);

      expect(querySpy).toHaveBeenCalled();
      expect(querySpy).toHaveBeenCalledWith(expectedQuery);
    });
  }

  describe('searching by the npc_text texts', () => {
    it('should show the query matching the menus by their male text in the preview and run it', () => {
      const { page, querySpy } = setup();
      const expectedQuery =
        "SELECT * FROM `gossip_menu` WHERE (`TextID` IN (SELECT `ID` FROM `npc_text` WHERE (`text0_0` LIKE ('%Greetings%')))) LIMIT 50";
      querySpy.mockClear();
      querySpy.mockReturnValue(of([]));

      page.setInputValueById('search-text0_0', 'Greetings');

      expect(page.queryWrapper.innerText).toContain(expectedQuery);
      page.clickElement(page.searchBtn);
      expect(querySpy).toHaveBeenCalledExactlyOnceWith(expectedQuery);
    });

    it('should combine the female text with the id filters, escaping the text', () => {
      const { page } = setup();

      page.setInputValue(page.searchIdInput, 1200);
      page.setInputValueById('search-text0_1', "it's? 50%");
      page.setInputValue(page.searchLimitInput, '');

      expect(page.queryWrapper.innerText).toContain(
        "SELECT * FROM `gossip_menu` WHERE (`MenuID` LIKE '%1200%') " +
          "AND (`TextID` IN (SELECT `ID` FROM `npc_text` WHERE (`text0_1` LIKE ('%it\\'s? 50%%'))))",
      );
    });

    it('should drop the npc_text condition once the texts are cleared', () => {
      const { page } = setup();
      page.setInputValueById('search-text0_0', 'Greetings');

      page.setInputValueById('search-text0_0', '');

      expect(page.queryWrapper.innerText).toContain('SELECT * FROM `gossip_menu` LIMIT 50');
      expect(page.queryWrapper.innerText).not.toContain('npc_text');
    });

    it('should translate the placeholders of the text inputs', () => {
      const { page } = setup();

      expect(page.getInputById('search-text0_0').placeholder).toBe('GOSSIP.SELECT.SEARCH_TEXT0_0');
      expect(page.getInputById('search-text0_1').placeholder).toBe('GOSSIP.SELECT.SEARCH_TEXT0_1');
    });
  });

  it('searching and selecting an existing entity from the datatable should correctly work', () => {
    const { navigateSpy, page, querySpy } = setup();
    const handlerService = TestBed.inject(GossipHandlerService);
    const selectSpy = vi.spyOn(handlerService, 'select');
    const results: GossipMenu[] = [
      { MenuID: 1, TextID: 1 },
      { MenuID: 1, TextID: 2 },
      { MenuID: 1, TextID: 3 },
    ];
    querySpy.mockClear();
    querySpy.mockReturnValue(of(results));

    page.clickElement(page.searchBtn);

    const row0 = page.getDatatableRowExternal(0);
    const row1 = page.getDatatableRowExternal(1);
    const row2 = page.getDatatableRowExternal(2);

    expect(row0.innerText).toContain(`${results[0].TextID}`);
    expect(row1.innerText).toContain(`${results[1].TextID}`);
    expect(row2.innerText).toContain(`${results[2].TextID}`);

    page.clickElement(page.getDatatableCellExternal(1, 1));

    expect(navigateSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy).toHaveBeenCalledWith(['gossip/gossip-menu']);
    expect(selectSpy).toHaveBeenCalledWith(false, `${results[1].MenuID}`, 'gossip_menu');
    // Note: this is different than in other editors
    expect(page.topBar.innerText).toContain(`Editing: gossip_menu (${results[1].MenuID})`);
  });
});
