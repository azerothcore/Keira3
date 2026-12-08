import { TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { EMPTY, firstValueFrom, map, merge, Observable } from 'rxjs';
import { ModalConfirmComponent } from '../modal-confirm/modal-confirm.component';

/**
 * Shows the Yes/No confirm modal and resolves with the answer. Only Yes, No and × settle it from the modal's own
 * buttons — but ngx-bootstrap's `ModalContainerComponent` also hides the modal on a browser-Back `popstate`,
 * bypassing `ModalConfirmComponent.onClose` entirely. Without `onHidden` as a fallback that leaves the returned
 * promise unresolved forever, wedging any caller (e.g. `UnsavedWorkService.confirmDiscard()`) that caches it.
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
  // onClose fires synchronously before the modal starts hiding on the Yes/No path, so it always wins that race;
  // onHidden settles it as a "No" when the modal went away some other way. BsModalService.show() always sets
  // onHidden; the `?? EMPTY` only satisfies its (optional) type.
  const onHidden: Observable<unknown> = modalRef.onHidden ?? EMPTY;
  return firstValueFrom(merge(onClose, onHidden.pipe(map((): boolean => false))));
}
