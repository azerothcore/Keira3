import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { KEIRA_APP_CONFIG_TOKEN, KEIRA_MOCK_CONFIG } from '@keira/shared/config';
import { ElectronService } from '@keira/shared/common-services';
import { AppModeService } from '@keira/shared/login-config';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { ToastrModule } from 'ngx-toastr';
import { instance, mock } from 'ts-mockito';
import { dbcEditorCanDeactivate } from '@keira/features/dbc-editor';
import { KEIRA_ROUTES } from './routes';

describe('KEIRA_ROUTES in offline mode', () => {
  const setup = async () => {
    TestBed.configureTestingModule({
      imports: [TranslateTestingModule, ToastrModule.forRoot()],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        provideRouter(KEIRA_ROUTES),
        { provide: ElectronService, useValue: instance(mock(ElectronService)) },
        { provide: KEIRA_APP_CONFIG_TOKEN, useValue: KEIRA_MOCK_CONFIG },
      ],
    });
    TestBed.inject(AppModeService).enterOffline();
    const harness = await RouterTestingHarness.create();

    return { harness, router: TestBed.inject(Router) };
  };

  afterEach(() => localStorage.removeItem('offlineMode'));

  it('opens only the dashboard and the game client editors without a database', () => {
    const offlineRoutes = KEIRA_ROUTES[0].children?.filter((route) => route.data?.['offline'] === true).map((route) => route.path);

    expect(offlineRoutes).toEqual(['', 'blp-converter', 'dbc-editor', 'mpq-editor']);
  });

  it('opens the BLP converter', async () => {
    const { harness, router } = await setup();

    await harness.navigateByUrl('/blp-converter');

    expect(router.url).toBe('/blp-converter');
    expect(harness.routeNativeElement?.tagName.toLowerCase()).toBe('keira-blp-converter');
  });

  it('opens the DBC editor', async () => {
    const { harness, router } = await setup();

    await harness.navigateByUrl('/dbc-editor');

    expect(router.url).toBe('/dbc-editor');
    expect(harness.routeNativeElement?.tagName.toLowerCase()).toBe('keira-dbc-editor');
  });

  it('asks the DBC editor before leaving it, so unsaved changes are not lost', () => {
    const route = KEIRA_ROUTES[0].children?.find(({ path }) => path === 'dbc-editor');

    expect(route?.canDeactivate).toEqual([dbcEditorCanDeactivate]);
  });

  it('opens the MPQ editor', async () => {
    const { harness, router } = await setup();

    await harness.navigateByUrl('/mpq-editor');

    expect(router.url).toBe('/mpq-editor');
    expect(harness.routeNativeElement?.tagName.toLowerCase()).toBe('keira-mpq-editor');
  });

  it.each(['/creature/select', '/sql-editor', '/session-sql', '/unused-guid-search'])('redirects %s to the dashboard', async (url) => {
    const { harness, router } = await setup();

    await harness.navigateByUrl(url);

    expect(router.url).toBe('/');
    expect(harness.routeNativeElement?.tagName.toLowerCase()).toBe('keira-home');
  });
});
