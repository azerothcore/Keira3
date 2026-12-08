import { TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { EMPTY, firstValueFrom, map, merge, Observable } from 'rxjs';
import { ModalConfirmComponent } from '../modal-confirm/modal-confirm.component';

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
  return firstValueFrom(merge(onClose, onHidden.pipe(map((): boolean => false))));
}
