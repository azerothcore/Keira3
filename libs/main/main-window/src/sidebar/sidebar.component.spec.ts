import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideLocationMocks } from '@angular/common/testing';
import { provideRouter, Router } from '@angular/router';

import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { instance, mock } from 'ts-mockito';
import { ConditionsHandlerService } from '@keira/features/conditions';
import { CreatureHandlerService, SaiCreatureHandlerService } from '@keira/features/creature';
import { GameobjectHandlerService, SaiGameobjectHandlerService } from '@keira/features/gameobject';
import { GossipHandlerService } from '@keira/features/gossip';
import { ItemHandlerService } from '@keira/features/item';
import {
  FishingLootHandlerService,
  MailLootHandlerService,
  ReferenceLootHandlerService,
  SpellLootHandlerService,
} from '@keira/features/other-loots';
import { QuestHandlerService } from '@keira/features/quest';
import { SpellHandlerService } from '@keira/features/spell';
import { CreatureImmunitiesHandlerService } from '@keira/features/creature-immunities';
import { SidebarComponent } from './sidebar.component';
import { MenuStats } from './sidebar.model';
import { SidebarService } from './sidebar.service';
import { MysqlService } from '@keira/shared/db-layer';
import { ElectronService, LocationService } from '@keira/shared/common-services';
import { AppModeService } from '@keira/shared/login-config';

class SidebarComponentPage extends PageObject<SidebarComponent> {
  get toggleSidebarBtn(): HTMLButtonElement {
    return this.query<HTMLButtonElement>('.sidebar-button');
  }
  get collapseAll(): HTMLAnchorElement {
    return this.query<HTMLAnchorElement>('#collapse-all');
  }
  get creatureEditorToggle(): HTMLAnchorElement {
    return this.query<HTMLAnchorElement>('#creature-editor-toggle');
  }
  get gameClientEditorToggle(): HTMLAnchorElement {
    return this.query<HTMLAnchorElement>('#game-client-editor-toggle');
  }
  get blpConverterLink(): HTMLAnchorElement {
    return this.query<HTMLAnchorElement>('#blp-converter');
  }
  get dbcEditorLink(): HTMLAnchorElement {
    return this.query<HTMLAnchorElement>('#dbc-editor');
  }
  get mpqEditorLink(): HTMLAnchorElement {
    return this.query<HTMLAnchorElement>('#mpq-editor');
  }
  get connectDbBtn(): HTMLButtonElement {
    return this.query<HTMLButtonElement>('#connect-db-btn');
  }
  has(selector: string): boolean {
    return !!this.query(selector, false);
  }
}

describe('SidebarComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SidebarComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        provideRouter([
          { path: 'conditions/select', children: [] },
          { path: 'creature/select', children: [] },
          { path: 'sql-editor', children: [] },
          { path: 'blp-converter', children: [] },
          { path: 'dbc-editor', children: [] },
          { path: 'mpq-editor', children: [] },
        ]),
        provideLocationMocks(),
        { provide: ElectronService, useValue: instance(mock(ElectronService)) },
        { provide: MysqlService, useValue: instance(mock(MysqlService)) },
        CreatureHandlerService,
        SaiCreatureHandlerService,
        QuestHandlerService,
        ItemHandlerService,
        GameobjectHandlerService,
        SaiGameobjectHandlerService,
        GossipHandlerService,
        ConditionsHandlerService,
        ReferenceLootHandlerService,
        SpellLootHandlerService,
        FishingLootHandlerService,
        MailLootHandlerService,
        SpellHandlerService,
        CreatureImmunitiesHandlerService,
      ],
    }).compileComponents();
  });

  const setup = () => {
    const sidebarService = TestBed.inject(SidebarService);

    const fixture = TestBed.createComponent(SidebarComponent);
    const page = new SidebarComponentPage(fixture);
    const component = fixture.componentInstance;
    fixture.autoDetectChanges(true);
    fixture.detectChanges();

    return { sidebarService, fixture, page, component };
  };

  it('clicking the toggle button should correctly change the toggled status', () => {
    const { sidebarService, page } = setup();
    sidebarService.setSidebarState(false);

    page.clickElement(page.toggleSidebarBtn);
    expect(sidebarService.getSidebarState()).toBe(true);

    page.clickElement(page.toggleSidebarBtn);
    expect(sidebarService.getSidebarState()).toBe(false);

    page.removeNativeElement();
  });

  it('toggling a section should correctly work', () => {
    const { page, component } = setup();
    component.menuStates['creature'] = 'down';

    page.clickElement(page.creatureEditorToggle);
    expect(component.menuStates['creature']).toBe('up');

    page.clickElement(page.creatureEditorToggle);
    expect(component.menuStates['creature']).toBe('down');

    page.removeNativeElement();
  });

  it('collapse all button should close every section', () => {
    const { page, component } = setup();
    const keys = Object.keys(component.menuStates) as (keyof MenuStats)[];
    const sectionToggles = page.queryAll<HTMLAnchorElement>('.sidebar-dropdown > a');
    expect(sectionToggles.length).toBe(keys.length);

    page.clickElements(sectionToggles);
    expect(page.queryAll('.sidebar-dropdown.active').length).toBe(keys.length);

    page.clickElement(page.collapseAll);

    for (const key of keys) {
      expect(component.menuStates[key], key).toEqual('up');
    }
    expect(page.queryAll('.sidebar-dropdown.active').length).toBe(0);

    page.removeNativeElement();
  });

  it('navigating to an editor should expand the menu listing it', async () => {
    const { page, component, fixture } = setup();
    const router = TestBed.inject(Router);
    expect(component.menuStates['conditions']).toBe('up');

    await router.navigateByUrl('/conditions/select?sourceType=19&sourceEntry=42');
    await fixture.whenStable();

    expect(component.menuStates['conditions']).toBe('down');

    await router.navigateByUrl('/creature/select');
    await fixture.whenStable();

    expect(component.menuStates['creature']).toBe('down');

    page.removeNativeElement();
  });

  it('navigating to a route without a menu should leave the sections alone', async () => {
    const { page, component, fixture } = setup();

    await TestBed.inject(Router).navigateByUrl('/sql-editor');
    await fixture.whenStable();

    for (const key of Object.keys(component.menuStates)) {
      expect(component.menuStates[key as keyof typeof component.menuStates]).toEqual('up');
    }

    page.removeNativeElement();
  });

  it('creature immunities section should list the search page and hide the editor link while nothing is selected', () => {
    const { page } = setup();

    const searchLink = page.query<HTMLAnchorElement>('a[href="/creature-immunities/select"]');
    expect(searchLink.innerText).toContain('SIDEBAR.CREATURE_IMMUNITIES.SEARCH');

    expect(page.query('a[href="/creature-immunities/creature-immunities"]', false)).toBeFalsy();

    page.removeNativeElement();
  });

  it('creature immunities section should list the editor link once an entry is selected', () => {
    TestBed.inject(CreatureImmunitiesHandlerService).select(false, -430, 'creature_immunities', false);

    const { page } = setup();

    const editorLink = page.query<HTMLAnchorElement>('a[href="/creature-immunities/creature-immunities"]');
    expect(editorLink.innerText).toContain('SIDEBAR.CREATURE_IMMUNITIES.EDITOR');

    page.removeNativeElement();
  });

  it('game client editor section should list the BLP converter, the DBC editor and the MPQ editor, and toggle open and closed', () => {
    const { page, component } = setup();
    expect(component.menuStates['gameClientEditor']).toBe('up');
    expect(page.blpConverterLink.getAttribute('href')).toBe('/blp-converter');
    expect(page.blpConverterLink.innerText).toContain('SIDEBAR.GAME_CLIENT_EDITOR.BLP_CONVERTER');
    expect(page.dbcEditorLink.getAttribute('href')).toBe('/dbc-editor');
    expect(page.dbcEditorLink.innerText).toContain('SIDEBAR.GAME_CLIENT_EDITOR.DBC_EDITOR');
    expect(page.mpqEditorLink.getAttribute('href')).toBe('/mpq-editor');
    expect(page.mpqEditorLink.innerText).toContain('SIDEBAR.GAME_CLIENT_EDITOR.MPQ_EDITOR');

    page.clickElement(page.gameClientEditorToggle);
    expect(component.menuStates['gameClientEditor']).toBe('down');

    page.clickElement(page.gameClientEditorToggle);
    expect(component.menuStates['gameClientEditor']).toBe('up');

    page.removeNativeElement();
  });

  it('opening the BLP converter should expand the game client editor section and highlight its link', async () => {
    const { page, component, fixture } = setup();

    await TestBed.inject(Router).navigateByUrl('/blp-converter');
    await fixture.whenStable();

    expect(component.menuStates['gameClientEditor']).toBe('down');
    expect(page.blpConverterLink.classList).toContain('active');

    page.removeNativeElement();
  });

  it('opening the DBC editor should expand the game client editor section and highlight its link', async () => {
    const { page, component, fixture } = setup();

    await TestBed.inject(Router).navigateByUrl('/dbc-editor');
    await fixture.whenStable();

    expect(component.menuStates['gameClientEditor']).toBe('down');
    expect(page.dbcEditorLink.classList).toContain('active');

    page.removeNativeElement();
  });

  it('opening the MPQ editor should expand the game client editor section and highlight its link', async () => {
    const { page, component, fixture } = setup();

    await TestBed.inject(Router).navigateByUrl('/mpq-editor');
    await fixture.whenStable();

    expect(component.menuStates['gameClientEditor']).toBe('down');
    expect(page.mpqEditorLink.classList).toContain('active');

    page.removeNativeElement();
  });

  it('reload the app on logout', () => {
    const { page, component } = setup();
    const reloadSpy = vi.spyOn(TestBed.inject(LocationService), 'reload').mockImplementation(() => undefined);

    component.logout();

    expect(reloadSpy).toHaveBeenCalledTimes(1);

    page.removeNativeElement();
  });

  describe('profile and menu by mode', () => {
    const dbMenuSelectors = [
      '#sql-editor-toggle',
      '#session-sql-toggle',
      '#collapse-all',
      '#creature-editor-toggle',
      '#unused-guid-search',
    ];

    it('online, should show the connection, the disconnect button and the database editors', () => {
      TestBed.overrideProvider(MysqlService, {
        useValue: {
          config: { user: 'root', host: '127.0.0.1', port: 3306, database: 'acore_world' },
          getConnectionState: () => 'CONNECTED',
          sshTunnelActive: false,
        },
      });
      const { page } = setup();

      expect(page.query('.db-user').textContent).toContain('root');
      expect(page.has('keira-logout-btn')).toBe(true);
      expect(page.has('keira-switch-language')).toBe(true);
      expect(page.has('#offline-status')).toBe(false);
      expect(page.has('#connect-db-btn')).toBe(false);
      for (const selector of dbMenuSelectors) {
        expect(page.has(selector)).toBe(true);
      }

      page.removeNativeElement();
    });

    it('offline, should hide the database editors and offer to connect, keeping the client editors open', () => {
      const appModeService = { offline: signal(true), leaveOffline: vi.fn() };
      TestBed.overrideProvider(AppModeService, { useValue: appModeService });
      const { page, component } = setup();

      expect(page.query('#offline-status').textContent).toContain('SIDEBAR.OFFLINE');
      expect(page.has('keira-switch-language')).toBe(true);
      expect(page.has('keira-logout-btn')).toBe(false);
      for (const selector of dbMenuSelectors) {
        expect(page.has(selector)).toBe(false);
      }
      expect(page.has('#dashboard-toggle')).toBe(true);
      expect(component.menuStates['gameClientEditor']).toBe('down');
      expect(page.blpConverterLink.getAttribute('href')).toBe('/blp-converter');
      expect(page.dbcEditorLink.getAttribute('href')).toBe('/dbc-editor');
      expect(page.mpqEditorLink.getAttribute('href')).toBe('/mpq-editor');

      page.clickElement(page.connectDbBtn);
      expect(appModeService.leaveOffline).toHaveBeenCalledTimes(1);

      page.removeNativeElement();
    });

    it('offline after a failed connection attempt, should ignore the config the attempt left behind', () => {
      TestBed.overrideProvider(MysqlService, {
        useValue: {
          config: { user: 'root', host: '127.0.0.1', port: 3306, database: 'acore_world' },
          getConnectionState: () => 'CONNECTED',
          sshTunnelActive: false,
        },
      });
      TestBed.overrideProvider(AppModeService, { useValue: { offline: signal(true), leaveOffline: vi.fn() } });
      const { page } = setup();

      expect(page.has('#offline-status')).toBe(true);
      expect(page.has('#connect-db-btn')).toBe(true);
      expect(page.has('.db-user')).toBe(false);
      expect(page.has('keira-logout-btn')).toBe(false);

      page.removeNativeElement();
    });
  });
});
