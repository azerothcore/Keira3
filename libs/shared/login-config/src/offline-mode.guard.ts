import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { AppModeService } from './app-mode.service';

/** Route `data` of the routes that work without a database connection. */
export const OFFLINE_CAPABLE = { offline: true };

/** Default-deny: in offline mode only routes marked with `OFFLINE_CAPABLE` (on themselves or an ancestor) can activate. */
export const offlineModeGuard: CanActivateChildFn = (childRoute) => {
  if (!inject(AppModeService).offline()) {
    return true;
  }

  return childRoute.pathFromRoot.some((route) => route.data?.['offline'] === true) || inject(Router).createUrlTree(['/']);
};
