import { Component, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { Subject } from 'rxjs';

/** Asks for one line of text (a file name, a folder in the archive). Emits it on OK, undefined on cancel. */
@Component({
  selector: 'keira-mpq-prompt-modal',
  templateUrl: './mpq-prompt-modal.component.html',
  imports: [TranslatePipe],
})
export class MpqPromptModalComponent {
  private readonly bsModalRef = inject(BsModalRef);

  /** Set through the modal's `initialState`. */
  title = '';
  label = '';
  hint = '';
  value = '';
  /** Whether an empty value can be confirmed (e.g. the archive root as target folder). */
  allowEmpty = false;

  readonly onClose = new Subject<string | undefined>();
  protected readonly current = signal<string | undefined>(undefined);

  protected text(): string {
    return this.current() ?? this.value;
  }

  protected onInput(event: Event): void {
    this.current.set((event.target as HTMLInputElement).value);
  }

  protected canConfirm(): boolean {
    return this.allowEmpty || this.text().trim() !== '';
  }

  protected confirm(): void {
    if (this.canConfirm()) {
      this.close(this.text());
    }
  }

  protected cancel(): void {
    this.close(undefined);
  }

  private close(value: string | undefined): void {
    this.onClose.next(value);
    this.onClose.complete();
    this.bsModalRef.hide();
  }
}
