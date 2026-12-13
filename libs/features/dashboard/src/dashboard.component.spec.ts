import { vi } from 'vitest';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { VersionDbRow, VersionRow } from '@keira/shared/constants';
import { DB_RECONNECTING_ERROR_CODE, MysqlQueryService, MysqlService } from '@keira/shared/db-layer';
import { ConfigService } from '@keira/shared/common-services';
import { AppModeService } from '@keira/shared/login-config';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { of, Subject, throwError } from 'rxjs';
import { anyString, instance, mock, reset, verify, when } from 'ts-mockito';
import { ClipboardService } from 'ngx-clipboard';
import { DashboardComponent } from './dashboard.component';
// eslint-disable-next-line @nx/enforce-module-boundaries
import packageInfo from '../../../../package.json';

class DashboardComponentPage extends PageObject<DashboardComponent> {
  coreVersion(assert = true): HTMLTableCellElement {
    return this.query<HTMLTableCellElement>('#core-version', assert);
  }
  coreRevision(assert = true): HTMLTableCellElement {
    return this.query<HTMLTableCellElement>('#core-revision', assert);
  }
  dbVersion(assert = true): HTMLTableCellElement {
    return this.query<HTMLTableCellElement>('#db-version', assert);
  }
  // get dbWorldVersion(): HTMLTableCellElement {
  //   return this.query<HTMLTableCellElement>('#db-world-version');
  // }
  get keiraVersion(): HTMLTableCellElement {
    return this.query<HTMLTableCellElement>('tbody tr:nth-child(1) td:nth-child(2)');
  }
  get keiraDetails(): HTMLTableCellElement {
    return this.query<HTMLTableCellElement>('tbody tr:nth-child(2) td:nth-child(2)');
  }
  dbWarning(assert = true): HTMLDivElement {
    return this.query<HTMLDivElement>('#database-warning', assert);
  }
  get commitHashUrl(): HTMLAnchorElement {
    return this.query<HTMLAnchorElement>('#commit-hash-url');
  }
  get copyCommitHashBtn(): HTMLButtonElement {
    return this.query<HTMLButtonElement>('#core-revision button');
  }
  get debugModeCheckbox(): HTMLInputElement {
    return this.query<HTMLInputElement>('#debug-mode');
  }
  get reloadBtn(): HTMLButtonElement {
    return this.query<HTMLButtonElement>('#reload-btn');
  }
  offlineInfo(assert = true): HTMLDivElement {
    return this.query<HTMLDivElement>('#offline-info', assert);
  }
}

describe('DashboardComponent', () => {
  const versionRow: VersionRow = {
    core_version: 'AzerothCore rev. 2bcedc2859e7 2019-02-17 10:04:09 +0100 (master branch) (Unix, Debug)',
    core_revision: '2bcedc2859e7',
    db_version: 'ACDB 335.3 (dev)',
    cache_id: 3,
  };
  const wrongVersionRow: VersionRow = {
    core_version: 'ShinCore rev. 2bcedc2859e7 2019-02-17 10:04:09 +0100 (master branch) (Unix, Debug)',
    core_revision: '2bcedc2859e7',
    db_version: 'SHINDB 335.3 (dev)',
    cache_id: 3,
  };
  const worldDbVersion = '2019_02_17_02';
  const versionDbRow: VersionDbRow = {
    sql_rev: 123,
    required_rev: null as any,
    [worldDbVersion]: null as any,
  };

  const MockedMysqlQueryService = mock(MysqlQueryService);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DashboardComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: MysqlQueryService, useValue: instance(MockedMysqlQueryService) },
      ],
    }).compileComponents();
  });

  const setup = () => {
    reset(MockedMysqlQueryService);
    when(MockedMysqlQueryService.query('SELECT * FROM version')).thenReturn(of([versionRow]));
    when(MockedMysqlQueryService.query('SELECT * FROM version_db_world')).thenReturn(of([versionDbRow]));
    const mysqlService = TestBed.inject(MysqlService);
    mysqlService['_config'] = { database: 'my_db' };

    const fixture = TestBed.createComponent(DashboardComponent);
    const page = new DashboardComponentPage(fixture);
    const component = fixture.componentInstance;

    return { fixture, page, component };
  };

  it('should correctly display the versions', () => {
    const { page } = setup();
    page.detectChanges();

    expect(page.coreVersion().innerHTML).toContain(versionRow.core_version);
    expect(page.coreRevision().innerHTML).toContain(versionRow.core_revision);
    expect(page.dbVersion().innerHTML).toContain(versionRow.db_version);
    expect(page.commitHashUrl.href).toEqual(`https://github.com/azerothcore/azerothcore-wotlk/commit/${versionRow.core_revision}`);
    // expect(page.dbWorldVersion.innerHTML).toContain(worldDbVersion);
    expect(page.dbWarning(false)).toBeFalsy();
  });

  it('if the revision hash ends with a "+", it should be stripped in the url', () => {
    const { page } = setup();
    when(MockedMysqlQueryService.query('SELECT * FROM version')).thenReturn(
      of([
        {
          ...versionRow,
          core_revision: versionRow.core_revision + '+',
        },
      ]),
    );

    page.detectChanges();

    expect(page.commitHashUrl.href).toEqual(`https://github.com/azerothcore/azerothcore-wotlk/commit/${versionRow.core_revision}`);
  });

  describe('refresh button', () => {
    it('when the refresh button is clicked, it should correctly reload the data', () => {
      const { page } = setup();
      page.detectChanges();
      expect(page.coreVersion().innerHTML).toContain(versionRow.core_version);

      const newVersion = 'A new fantastic AzerothCore version!';
      when(MockedMysqlQueryService.query('SELECT * FROM version')).thenReturn(
        of([
          {
            ...versionRow,
            core_version: newVersion,
          },
        ]),
      );
      page.reloadBtn.click();
      page.detectChanges();

      expect(page.coreVersion().innerHTML).not.toContain(versionRow.core_version);
      expect(page.coreVersion().innerHTML).toContain(newVersion);
    });

    it('when clicked after an error, it should clear the error out', () => {
      const { page } = setup();

      when(MockedMysqlQueryService.query(anyString())).thenReturn(of([wrongVersionRow]));
      page.detectChanges();
      expect(page.dbWarning()).toBeDefined();

      when(MockedMysqlQueryService.query(anyString())).thenReturn(of([versionRow]));
      page.reloadBtn.click();
      page.detectChanges();

      expect(page.dbWarning(false)).toBeFalsy();
    });
  });

  it('should correctly give error if the query does not return the data in the expected format', () => {
    const { page } = setup();
    when(MockedMysqlQueryService.query(anyString())).thenReturn(of([]));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    page.detectChanges();

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(page.dbWarning(false)).toBeFalsy();
  });

  it('should correctly give error if the query returns an error', () => {
    const { page } = setup();
    const error = 'some error';
    when(MockedMysqlQueryService.query(anyString())).thenReturn(throwError(error));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    page.detectChanges();

    expect(errorSpy).toHaveBeenCalledExactlyOnceWith(error);
    expect(page.dbWarning()).toBeDefined();
  });

  it('should not show the database warning when the query fails only because a reconnection is in progress', () => {
    const { page } = setup();
    const error = { code: DB_RECONNECTING_ERROR_CODE, message: 'reconnecting' };
    when(MockedMysqlQueryService.query(anyString())).thenReturn(throwError(error));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    page.detectChanges();

    expect(errorSpy).toHaveBeenCalledExactlyOnceWith(error);
    expect(page.dbWarning(false)).toBeFalsy();
  });

  it('shows the database warning when the version row does not look like AzerothCore', () => {
    const { page } = setup();
    when(MockedMysqlQueryService.query(anyString())).thenReturn(of([wrongVersionRow]));

    page.detectChanges();

    expect(page.dbWarning()).toBeDefined();
  });

  it('renders the Keira version and navigator details', () => {
    const { page } = setup();
    page.detectChanges();

    expect(page.keiraVersion.textContent).toContain(packageInfo.version);
    expect(page.keiraDetails.textContent).toContain(window.navigator.userAgent);
  });

  it('clicking the copy button should copy the commit URL', () => {
    const { page } = setup();
    const clipboardService = TestBed.inject(ClipboardService);
    // jsdom has no document.queryCommandSupported, so the directive would bail out before copying
    vi.spyOn(clipboardService, 'isSupported', 'get').mockReturnValue(true);
    const copySpy = vi.spyOn(clipboardService, 'copyFromContent').mockReturnValue(true);
    page.detectChanges();

    page.clickElement(page.copyCommitHashBtn);

    expect(copySpy).toHaveBeenCalledExactlyOnceWith(
      `https://github.com/azerothcore/azerothcore-wotlk/commit/${versionRow.core_revision}`,
      undefined,
    );
  });

  it('toggling the debug-mode checkbox updates ConfigService.debugMode', () => {
    const { page } = setup();
    page.detectChanges();
    const configService = TestBed.inject(ConfigService);
    const before = configService.debugMode();

    const checkbox = page.debugModeCheckbox;
    checkbox.checked = !before;
    checkbox.dispatchEvent(new Event('change'));
    page.detectChanges();

    expect(configService.debugMode()).toBe(!before);
  });

  it('does not render the version rows until the query resolves', () => {
    const { page } = setup();
    when(MockedMysqlQueryService.query(anyString())).thenReturn(new Subject<VersionRow[]>());

    page.detectChanges();

    expect(page.coreVersion(false)).toBeFalsy();
    expect(page.coreRevision(false)).toBeFalsy();
    expect(page.dbVersion(false)).toBeFalsy();
  });

  it('online, does not show the offline info', () => {
    const { page } = setup();
    page.detectChanges();

    expect(page.offlineInfo(false)).toBeFalsy();
    expect(page.reloadBtn).toBeTruthy();
  });

  describe('offline', () => {
    const setupOffline = () => {
      TestBed.overrideProvider(AppModeService, { useValue: { offline: signal(true) } });
      const result = setup();
      TestBed.inject(MysqlService)['_config'] = undefined as any;
      result.page.detectChanges();
      return result;
    };

    it('shows the offline info and the Keira details without querying the database', () => {
      const { page } = setupOffline();

      verify(MockedMysqlQueryService.query(anyString())).never();
      expect(page.offlineInfo().textContent).toContain('DASHBOARD.OFFLINE_INFO');
      expect(page.keiraVersion.innerHTML).toContain(packageInfo.version);
      expect(page.debugModeCheckbox).toBeTruthy();
      expect(page.coreVersion(false)).toBeFalsy();
      expect(page.query('#reload-btn', false)).toBeFalsy();
      expect(page.dbWarning(false)).toBeFalsy();
    });

    it('has no database name to show', () => {
      const { component } = setupOffline();

      expect(component.databaseName).toBe('');
    });

    it('loads the versions when a connection opens while the dashboard is shown', async () => {
      const offline = signal(true);
      TestBed.overrideProvider(AppModeService, { useValue: { offline } });
      const { page } = setup();
      page.detectChanges();
      verify(MockedMysqlQueryService.query(anyString())).never();

      offline.set(false);
      await page.whenStable();

      verify(MockedMysqlQueryService.query('SELECT * FROM version')).once();
      expect(page.coreVersion().innerHTML).toContain(versionRow.core_version);
      expect(page.offlineInfo(false)).toBeFalsy();
    });
  });
});
