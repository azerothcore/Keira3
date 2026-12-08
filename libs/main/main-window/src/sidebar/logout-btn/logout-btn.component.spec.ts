import { vi, type MockInstance } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { Spied, TranslateTestingModule } from '@keira/shared/test-utils';
import { BsModalService, ModalDirective } from 'ngx-bootstrap/modal';
import { LogoutBtnComponent } from './logout-btn.component';
import { LoginConfigService, UnsavedWorkService } from '@keira/shared/login-config';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';
import { LocationService } from '@keira/shared/common-services';

describe('LogoutBtnComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ModalDirective, LogoutBtnComponent, ModalConfirmComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        {
          provide: LoginConfigService,
          useValue: { saveRememberPreference: vi.fn() },
        },
        {
          provide: UnsavedWorkService,
          useValue: { confirmDiscard: vi.fn().mockResolvedValue(true), authorizeExit: vi.fn() },
        },
      ],
    }).compileComponents();
  });

  function setup() {
    const fixture = TestBed.createComponent(LogoutBtnComponent);
    const component = fixture.componentInstance;
    const loginConfigService = TestBed.inject(LoginConfigService) as unknown as Spied<LoginConfigService>;
    const unsavedWorkService = TestBed.inject(UnsavedWorkService) as unknown as Spied<UnsavedWorkService>;
    fixture.detectChanges();

    return { fixture, component, loginConfigService, unsavedWorkService };
  }

  it('openModalConfirm() should correctly work', () => {
    const { component } = setup();
    const showSpy = vi.spyOn(TestBed.inject(BsModalService), 'show');
    const logoutSpy = vi.spyOn(component, 'logout').mockResolvedValue(undefined);

    component.openModalConfirm();
    expect(showSpy).toHaveBeenCalledTimes(1);

    component['modalRef'].content.onCancel();
    expect(logoutSpy).toHaveBeenCalledTimes(0);

    component['modalRef'].content.onConfirm();
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });

  it('logout() should correctly work', async () => {
    const { component, loginConfigService, unsavedWorkService } = setup();
    const locationServiceSpy: MockInstance = vi.spyOn(TestBed.inject(LocationService), 'reload').mockImplementation(() => undefined);

    await component.logout();

    // Authorizing before reloading matters: otherwise the reload would hit the beforeunload listener with the
    // same dirty state still registered and ask the user to discard a second time.
    expect(unsavedWorkService.authorizeExit).toHaveBeenCalledTimes(1);
    expect(locationServiceSpy).toHaveBeenCalledTimes(1);
    expect(loginConfigService.saveRememberPreference).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('logout() does nothing when the user keeps unsaved game client editor work', async () => {
    const { component, loginConfigService, unsavedWorkService } = setup();
    unsavedWorkService.confirmDiscard.mockResolvedValue(false);
    const locationServiceSpy: MockInstance = vi.spyOn(TestBed.inject(LocationService), 'reload').mockImplementation(() => undefined);

    await component.logout();

    expect(unsavedWorkService.authorizeExit).not.toHaveBeenCalled();
    expect(locationServiceSpy).not.toHaveBeenCalled();
    expect(loginConfigService.saveRememberPreference).not.toHaveBeenCalled();
  });

  // closeModalsAfterEach();
});
