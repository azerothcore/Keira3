import { TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { firstValueFrom } from 'rxjs';
import { ModalConfirmComponent } from '../modal-confirm/modal-confirm.component';

/** Shows the Yes/No confirm modal and resolves with the answer. Only Yes, No and × settle it. */
export function askConfirm(
  modalService: BsModalService,
  translateService: TranslateService,
  titleKey: string,
  contentKey: string,
  contentParams?: object,
): Promise<boolean> {
  const modalRef = modalService.show(ModalConfirmComponent, {
    initialState: {
      title: translateService.instant(titleKey),
      content: translateService.instant(contentKey, contentParams),
    },
    ignoreBackdropClick: true,
    keyboard: false,
  });
  return firstValueFrom((modalRef.content as ModalConfirmComponent).onClose);
}
