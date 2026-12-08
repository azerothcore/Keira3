import { TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { EMPTY, firstValueFrom, map, merge, Observable } from 'rxjs';
import { ModalConfirmComponent } from '../modal-confirm/modal-confirm.component';

/**
 * Shows the Yes/No confirm modal and resolves with the answer. ngx-bootstrap's `ModalContainerComponent` can also
 * hide it on a browser-Back `popstate`, bypassing `ModalConfirmComponent.onClose` — `onHidden` below covers that.
 */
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
  const onClose = (modalRef.content as ModalConfirmComponent).onClose;
  const onHidden: Observable<unknown> = modalRef.onHidden ?? EMPTY;
  // onClose always fires first on the Yes/No path; onHidden settles as "No" only if the modal closed some other way.
  return firstValueFrom(merge(onClose, onHidden.pipe(map((): boolean => false))));
}
