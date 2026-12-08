import { inject, Service } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { askConfirm } from '@keira/shared/base-editor-components';

/**
 * Registry of unsaved state kept outside the Angular Router's reach (e.g. a game client editor's in-memory
 * buffer), consulted before an app-wide exit — leaving offline mode, logging out — that would otherwise discard
 * it without asking, because no route change (and so no `canDeactivate` guard) is involved.
 */
@Service()
export class UnsavedWorkService {
  private readonly modalService = inject(BsModalService);
  private readonly translateService = inject(TranslateService);

  private readonly checks = new Set<() => boolean>();
  private pendingDiscard: Promise<boolean> | undefined;
  /** Consumed by the very next `hasUnsavedWork()` check; see `authorizeExit()`. */
  private exitAuthorized = false;

  /** Registers a check for unsaved state; call the returned function once it no longer applies (e.g. `ngOnDestroy`). */
  register(isDirty: () => boolean): () => void {
    this.checks.add(isDirty);
    return () => this.checks.delete(isDirty);
  }

  hasUnsavedWork(): boolean {
    if (this.exitAuthorized) {
      this.exitAuthorized = false;
      return false;
    }
    return [...this.checks].some((isDirty) => isDirty());
  }

  /**
   * Call once, right before an already-confirmed exit that reloads or navigates away (e.g. after `logout()`'s own
   * `confirmDiscard()` resolved true): that reload would otherwise reach the `beforeunload` listener with the
   * dirty state still registered and ask again. Only the exit this unblocks is exempt; anything dirty afterwards
   * is still protected.
   */
  authorizeExit(): void {
    this.exitAuthorized = true;
  }

  /** Resolves `true` when it's fine to proceed: nothing unsaved, or the user confirmed discarding it. */
  confirmDiscard(): Promise<boolean> {
    if (!this.hasUnsavedWork()) {
      return Promise.resolve(true);
    }
    // A second exit attempted before the first is answered (e.g. the Connect-to-database button double-clicked)
    // asks the open modal again instead of stacking a second one over it.
    if (!this.pendingDiscard) {
      const answer = askConfirm(this.modalService, this.translateService, 'UNSAVED_WORK.DISCARD_TITLE', 'UNSAVED_WORK.DISCARD_CONTENT');
      this.pendingDiscard = answer;
      void answer.then(() => (this.pendingDiscard = undefined));
    }
    return this.pendingDiscard;
  }
}
