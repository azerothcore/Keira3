import { Component, inject } from '@angular/core';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal';
import { SubscriptionHandler } from '@keira/shared/utils';
import { LoginConfigService, UnsavedWorkService } from '@keira/shared/login-config';
import { LocationService } from '@keira/shared/common-services';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';

@Component({
  selector: 'keira-logout-btn',
  templateUrl: './logout-btn.component.html',
  styleUrls: ['./logout-btn.component.scss'],
  imports: [TranslatePipe],
})
export class LogoutBtnComponent extends SubscriptionHandler {
  public modalRef!: BsModalRef;

  private readonly modalService = inject(BsModalService);
  private readonly locationService = inject(LocationService);
  private readonly translateService = inject(TranslateService);
  private readonly loginConfigService = inject(LoginConfigService);
  private readonly unsavedWorkService = inject(UnsavedWorkService);

  openModalConfirm(): void {
    const initialState = {
      title: this.translateService.instant('SIDEBAR.DISCONNECT'),
      content: this.translateService.instant('SIDEBAR.MODAL_DISCONNECT'),
    };

    this.modalRef = this.modalService.show(ModalConfirmComponent, { initialState });

    this.subscriptions.push(
      this.modalRef.content.onClose.subscribe((result: boolean) => {
        if (result) {
          void this.logout();
        }
      }),
    );
  }

  /** Reloads the whole app, which would otherwise silently discard a game client editor's unsaved work. */
  async logout(): Promise<void> {
    if (!(await this.unsavedWorkService.confirmDiscard())) {
      return;
    }
    // The reload below is this exit: without this, it would hit the beforeunload listener with the same
    // dirty state and ask again, even though the user just chose to discard it.
    this.unsavedWorkService.authorizeExit();
    this.loginConfigService.saveRememberPreference(false);
    this.locationService.reload();
  }
}
