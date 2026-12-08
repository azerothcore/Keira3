import { inject, Service, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LocalStorageService } from './local-storage.service';
import { UnsavedWorkService } from './unsaved-work.service';

/**
 * Offline mode: the user skipped the MySQL login and only the game client editors are available.
 * While `offline()` is true there is no MySQL connection.
 */
@Service()
export class AppModeService {
  private readonly localStorageService = inject(LocalStorageService);
  private readonly router = inject(Router);
  private readonly unsavedWorkService = inject(UnsavedWorkService);

  readonly KEY = 'offlineMode';

  private readonly _offline = signal(false);
  readonly offline = this._offline.asReadonly();

  /** Set when leaving offline mode, so the login form waits for the user instead of auto-connecting. */
  skipAutoConnect = false;

  /** Stays remembered across restarts until the user connects to a database. */
  enterOffline(): void {
    this._offline.set(true);
    this.localStorageService.setItem(this.KEY, 'true');
    // a hash URL left from a previous session may point to a database editor
    void this.router.navigateByUrl('/');
  }

  /** Asks first when a game client editor holds unsaved work: the connection window replaces the current route outright. */
  async leaveOffline(): Promise<void> {
    if (!(await this.unsavedWorkService.confirmDiscard())) {
      return;
    }
    this._offline.set(false);
    this.localStorageService.removeItem(this.KEY);
    this.skipAutoConnect = true;
  }

  /** A successful connection wins over offline mode, also when offline was chosen while connecting. */
  onConnected(): void {
    this._offline.set(false);
    this.localStorageService.removeItem(this.KEY);
  }

  isOfflineRemembered(): boolean {
    return this.localStorageService.getItem(this.KEY) === 'true';
  }
}
