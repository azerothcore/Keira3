import { inject, Service } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { firstValueFrom } from 'rxjs';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';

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

  /** Registers a check for unsaved state; call the returned function once it no longer applies (e.g. `ngOnDestroy`). */
  register(isDirty: () => boolean): () => void {
    this.checks.add(isDirty);
    return () => this.checks.delete(isDirty);
  }

  hasUnsavedWork(): boolean {
    return [...this.checks].some((isDirty) => isDirty());
  }

  /** Resolves `true` when it's fine to proceed: nothing unsaved, or the user confirmed discarding it. */
  confirmDiscard(): Promise<boolean> {
    if (!this.hasUnsavedWork()) {
      return Promise.resolve(true);
    }
    const modalRef = this.modalService.show(ModalConfirmComponent, {
      initialState: {
        title: this.translateService.instant('UNSAVED_WORK.DISCARD_TITLE'),
        content: this.translateService.instant('UNSAVED_WORK.DISCARD_CONTENT'),
      },
      // Only Yes, No and × settle the answer: a backdrop click or Esc would close the modal without one.
      ignoreBackdropClick: true,
      keyboard: false,
    });
    return firstValueFrom((modalRef.content as ModalConfirmComponent).onClose);
  }
}
