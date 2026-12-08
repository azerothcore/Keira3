import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { LATEST_RELEASE_API_URL } from '@keira/shared/constants';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { TranslateService } from '@ngx-translate/core';
import { ToastrModule, ToastrService } from 'ngx-toastr';
import { instance, mock } from 'ts-mockito';
import { Observable, Subject } from 'rxjs';
// eslint-disable-next-line @nx/enforce-module-boundaries
import packageInfo from '../../../../package.json';

import { AppComponent } from './app.component';

import { BsDropdownDirective, BsDropdownMenuDirective, BsDropdownToggleDirective } from 'ngx-bootstrap/dropdown';
import { KEIRA_APP_CONFIG_TOKEN, KEIRA_MOCK_CONFIG } from '@keira/shared/config';
import { MainWindowComponent } from '@keira/main/main-window';
import { ConnectionWindowComponent } from '@keira/main/connection-window';
import { ModalConfirmComponent, QueryErrorComponent } from '@keira/shared/base-editor-components';
import { ElectronService } from '@keira/shared/common-services';
import { MysqlService } from '@keira/shared/db-layer';
import { AppModeService, UnsavedWorkService } from '@keira/shared/login-config';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';

describe('AppComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        BsDropdownDirective,
        BsDropdownToggleDirective,
        BsDropdownMenuDirective,
        FormsModule,
        ReactiveFormsModule,
        ModalConfirmComponent,
        ToastrModule.forRoot(),
        TranslateTestingModule,
        MainWindowComponent,
        ConnectionWindowComponent,
        QueryErrorComponent,
        AppComponent,
      ],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: ElectronService, useValue: instance(mock(ElectronService)) },
        { provide: MysqlService, useValue: instance(mock(MysqlService)) },
        { provide: KEIRA_APP_CONFIG_TOKEN, useValue: KEIRA_MOCK_CONFIG },
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  const setup = () => {
    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    const toastrService: ToastrService = TestBed.inject(ToastrService);
    const httpTestingController = TestBed.inject(HttpTestingController);

    const connectionLostSubject = new Subject<boolean>();
    (TestBed.inject(MysqlService) as { connectionLost$: Observable<boolean> }).connectionLost$ = connectionLostSubject.asObservable();

    return { fixture, component, connectionLostSubject, toastrService, httpTestingController };
  };

  describe('handleConnectionLostAlerts', () => {
    it('should correctly react on connectionLost$ [connection lost]', () => {
      const { fixture, toastrService, connectionLostSubject } = setup();
      fixture.detectChanges();
      vi.spyOn(toastrService, 'success').mockImplementation(() => undefined);
      vi.spyOn(toastrService, 'error').mockImplementation(() => undefined);

      connectionLostSubject.next(false);
      connectionLostSubject.next(false);
      connectionLostSubject.next(false);

      expect(toastrService.success).toHaveBeenCalledTimes(0);
      expect(toastrService.error).toHaveBeenCalledTimes(1);
      expect(toastrService.error).toHaveBeenCalledWith('Database connection lost');
    });

    it('should correctly react on connectionLost$ [reconnected]', () => {
      const { fixture, connectionLostSubject, toastrService } = setup();
      fixture.detectChanges();
      vi.spyOn(toastrService, 'success').mockImplementation(() => undefined);
      vi.spyOn(toastrService, 'error').mockImplementation(() => undefined);

      connectionLostSubject.next(true);

      expect(toastrService.error).toHaveBeenCalledTimes(0);
      expect(toastrService.success).toHaveBeenCalledTimes(1);
      expect(toastrService.success).toHaveBeenCalledWith('Database reconnected');
    });
  });

  describe('handleNewerVersionAlert', () => {
    it('should correctly query and show the alert when the latest version is different than the current one', () => {
      const { fixture, httpTestingController } = setup();

      fixture.detectChanges();

      const req = httpTestingController.expectOne(LATEST_RELEASE_API_URL);
      expect(req.request.method).toEqual('GET');
      req.flush({ tag_name: 'some newer version' });

      httpTestingController.verify();
    });

    it('should correctly query and NOT show the alert when the latest version the same as the current one', () => {
      const { fixture, httpTestingController } = setup();

      fixture.detectChanges();

      const req = httpTestingController.expectOne(LATEST_RELEASE_API_URL);
      expect(req.request.method).toEqual('GET');
      req.flush({ tag_name: `v${packageInfo.version}` });

      httpTestingController.verify();
    });

    it('should set showNewerVersionAlert to false when the fa-xmark button is clicked', async () => {
      const { fixture, httpTestingController, component } = setup();
      fixture.detectChanges();
      const req = httpTestingController.expectOne(LATEST_RELEASE_API_URL);
      req.flush({ tag_name: 'some newer version' });
      await fixture.whenStable();
      fixture.detectChanges();

      // Check if the alert is shown with the close button
      expect(component.showNewerVersionAlert).toBe(true);
      const closeBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('.newer-version-alert .fa-xmark').closest('button');
      expect(closeBtn).toBeTruthy();

      // click the close button
      closeBtn!.click();
      fixture.detectChanges();

      // the alert should be hidden now
      expect(component.showNewerVersionAlert).toBe(false);
    });
  });

  describe('offline mode', () => {
    afterEach(() => localStorage.removeItem('offlineMode'));

    it('should show the login window when offline mode is not remembered', () => {
      const { fixture } = setup();
      const appModeService = TestBed.inject(AppModeService);
      vi.spyOn(appModeService, 'isOfflineRemembered').mockReturnValue(false);
      const enterOfflineSpy = vi.spyOn(appModeService, 'enterOffline');

      fixture.detectChanges();

      expect(enterOfflineSpy).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('keira-connection-window')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('keira-main-window')).toBeFalsy();
    });

    it('should start in offline mode, without the login window, when it is remembered', () => {
      const { fixture } = setup();
      const appModeService = TestBed.inject(AppModeService);
      vi.spyOn(appModeService, 'isOfflineRemembered').mockReturnValue(true);
      const connectSpy = vi.spyOn(TestBed.inject(MysqlService), 'connect');

      fixture.detectChanges();

      expect(appModeService.offline()).toBe(true);
      expect(connectSpy).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('keira-main-window')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('keira-connection-window')).toBeFalsy();
    });
  });

  describe('beforeunload', () => {
    const dispatchBeforeUnload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event;
    };

    it('warns before closing the window or the tab with unsaved game client editor work', () => {
      const { fixture } = setup();
      fixture.detectChanges();
      vi.spyOn(TestBed.inject(UnsavedWorkService), 'hasUnsavedWork').mockReturnValue(true);

      const event = dispatchBeforeUnload();

      expect(event.defaultPrevented).toBe(true);
    });

    it('does not warn when there is nothing unsaved', () => {
      const { fixture } = setup();
      fixture.detectChanges();
      vi.spyOn(TestBed.inject(UnsavedWorkService), 'hasUnsavedWork').mockReturnValue(false);

      const event = dispatchBeforeUnload();

      expect(event.defaultPrevented).toBe(false);
    });

    it('stops listening once destroyed', () => {
      const { fixture } = setup();
      fixture.detectChanges();
      vi.spyOn(TestBed.inject(UnsavedWorkService), 'hasUnsavedWork').mockReturnValue(true);

      fixture.destroy();
      const event = dispatchBeforeUnload();

      expect(event.defaultPrevented).toBe(false);
    });
  });

  describe('unsaved-work dialog texts sent to the Electron main process', () => {
    it('does nothing outside of Electron', () => {
      const { fixture } = setup();
      vi.spyOn(TestBed.inject(ElectronService), 'isElectron').mockReturnValue(false);

      fixture.detectChanges();
    });

    it('does not send until the translations have loaded, keeping the Electron defaults instead of raw keys', () => {
      const { fixture } = setup();
      const electronService = TestBed.inject(ElectronService);
      vi.spyOn(electronService, 'isElectron').mockReturnValue(true);
      (electronService as unknown as { ipcRenderer: { send: (...args: unknown[]) => void } }).ipcRenderer = { send: vi.fn() };

      fixture.detectChanges();

      expect(electronService.ipcRenderer.send).not.toHaveBeenCalled();
    });

    it('sends the translated texts once loaded, and again whenever the language selector changes it', () => {
      const { fixture } = setup();
      const electronService = TestBed.inject(ElectronService);
      vi.spyOn(electronService, 'isElectron').mockReturnValue(true);
      (electronService as unknown as { ipcRenderer: { send: (...args: unknown[]) => void } }).ipcRenderer = { send: vi.fn() };
      const translateService = TestBed.inject(TranslateService);
      translateService.setTranslation('en', {
        UNSAVED_WORK: { DISCARD_TITLE: 'Discard?', DISCARD_CONTENT: 'Sure?' },
        MODAL: { YES: 'Yes', NO: 'No' },
      });
      translateService.use('en');

      fixture.detectChanges();

      expect(electronService.ipcRenderer.send).toHaveBeenCalledWith('unsaved-work:dialog-texts', {
        title: 'Discard?',
        content: 'Sure?',
        yes: 'Yes',
        no: 'No',
      });
      expect(electronService.ipcRenderer.send).toHaveBeenCalledTimes(1);

      translateService.setFallbackLang('es');

      expect(electronService.ipcRenderer.send).toHaveBeenCalledTimes(2);
    });
  });
});
