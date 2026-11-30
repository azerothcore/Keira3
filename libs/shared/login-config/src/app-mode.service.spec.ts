import { vi } from 'vitest';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AppModeService } from './app-mode.service';
import { LocalStorageService } from './local-storage.service';

describe(AppModeService.name, () => {
  const setup = () => {
    const localStorageService = { removeItem: vi.fn(), getItem: vi.fn(), setItem: vi.fn() };
    const router = { navigateByUrl: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: LocalStorageService, useValue: localStorageService },
        { provide: Router, useValue: router },
      ],
    });
    const service = TestBed.inject(AppModeService);

    return { service, localStorageService, router };
  };

  it('starts online, without skipping the auto-connect', () => {
    const { service } = setup();
    expect(service.offline()).toBe(false);
    expect(service.skipAutoConnect).toBe(false);
  });

  it('enterOffline() turns offline on, remembers it and goes to the dashboard', () => {
    const { service, localStorageService, router } = setup();

    service.enterOffline();

    expect(service.offline()).toBe(true);
    expect(localStorageService.setItem).toHaveBeenCalledExactlyOnceWith('offlineMode', 'true');
    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/');
  });

  it('leaveOffline() turns offline off, forgets it and skips the next auto-connect', () => {
    const { service, localStorageService } = setup();
    service.enterOffline();

    service.leaveOffline();

    expect(service.offline()).toBe(false);
    expect(localStorageService.removeItem).toHaveBeenCalledExactlyOnceWith('offlineMode');
    expect(service.skipAutoConnect).toBe(true);
  });

  it('onConnected() turns offline off and forgets it, without touching the auto-connect', () => {
    const { service, localStorageService } = setup();
    service.enterOffline();

    service.onConnected();

    expect(service.offline()).toBe(false);
    expect(localStorageService.removeItem).toHaveBeenCalledExactlyOnceWith('offlineMode');
    expect(service.skipAutoConnect).toBe(false);
  });

  it.each([
    ['true', true],
    ['false', false],
    [null, false],
  ])('isOfflineRemembered() with the stored value %s returns %s', (stored, expected) => {
    const { service, localStorageService } = setup();
    localStorageService.getItem.mockReturnValue(stored);

    expect(service.isOfflineRemembered()).toBe(expected);
    expect(localStorageService.getItem).toHaveBeenCalledWith('offlineMode');
  });
});
