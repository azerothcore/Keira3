import { inject, Service } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { askConfirm } from '@keira/shared/base-editor-components';

@Service()
export class UnsavedWorkService {
  private readonly modalService = inject(BsModalService);
  private readonly translateService = inject(TranslateService);

  private readonly checks = new Set<() => boolean>();
  private pendingDiscard: Promise<boolean> | undefined;
  private exitAuthorized = false;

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
