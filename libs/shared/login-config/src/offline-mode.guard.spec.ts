import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AppModeService } from './app-mode.service';
import { LocalStorageService } from './local-storage.service';
import { OFFLINE_CAPABLE, offlineModeGuard } from './offline-mode.guard';
import { UnsavedWorkService } from './unsaved-work.service';

@Component({ selector: 'keira-test-home', template: 'home' })
class HomeComponent {}

@Component({ selector: 'keira-test-db-editor', template: 'db editor' })
class DbEditorComponent {}

@Component({ selector: 'keira-test-client-editor', template: 'client editor' })
class ClientEditorComponent {}

describe('offlineModeGuard', () => {
  const setup = async (offline: boolean) => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: LocalStorageService, useValue: { setItem: () => undefined, removeItem: () => undefined } },
        { provide: UnsavedWorkService, useValue: { confirmDiscard: () => Promise.resolve(true) } },
        provideRouter([
          {
            path: '',
            canActivateChild: [offlineModeGuard],
            children: [
              { path: '', component: HomeComponent, data: OFFLINE_CAPABLE },
              { path: 'db-editor', component: DbEditorComponent },
              { path: 'client', data: OFFLINE_CAPABLE, children: [{ path: 'editor', component: ClientEditorComponent }] },
              { path: 'db', children: [{ path: 'select', component: DbEditorComponent }] },
            ],
          },
        ]),
      ],
    });
    if (offline) {
      TestBed.inject(AppModeService).enterOffline();
    }
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);

    return { harness, router };
  };

  it('lets every route activate when online', async () => {
    const { harness, router } = await setup(false);

    await harness.navigateByUrl('/db-editor', DbEditorComponent);
    expect(router.url).toBe('/db-editor');

    await harness.navigateByUrl('/db/select', DbEditorComponent);
    expect(router.url).toBe('/db/select');
  });

  it('lets offline-capable routes activate when offline, also when the flag is on a parent', async () => {
    const { harness, router } = await setup(true);

    await harness.navigateByUrl('/', HomeComponent);
    expect(router.url).toBe('/');

    await harness.navigateByUrl('/client/editor', ClientEditorComponent);
    expect(router.url).toBe('/client/editor');
  });

  it.each(['/db-editor', '/db/select'])('redirects %s to the dashboard when offline', async (url) => {
    const { harness, router } = await setup(true);

    await harness.navigateByUrl(url, HomeComponent);
    expect(router.url).toBe('/');
  });
});
