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

  /** Call the returned function once the check no longer applies (e.g. in `ngOnDestroy`). */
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

  /** One-shot: call right before a confirmed exit reloads or navigates away, so that doesn't trigger a second ask. */
  authorizeExit(): void {
    this.exitAuthorized = true;
  }

  confirmDiscard(): Promise<boolean> {
    if (!this.hasUnsavedWork()) {
      return Promise.resolve(true);
    }
    if (!this.pendingDiscard) {
      const answer = askConfirm(this.modalService, this.translateService, 'UNSAVED_WORK.DISCARD_TITLE', 'UNSAVED_WORK.DISCARD_CONTENT');
      this.pendingDiscard = answer;
      void answer.then(() => (this.pendingDiscard = undefined));
    }
    return this.pendingDiscard;
  }
}
