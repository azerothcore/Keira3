import {
  afterEveryRender,
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DOCUMENT } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { filter, fromEvent } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';
import { ElectronService } from '@keira/shared/common-services';

/** Sent by the "Find" entry of the application menu (`main.ts`). */
const FIND_CHANNEL = 'field-search:find';
const EDITOR_FIELD_SELECTOR = '.page-content .edit-form .control-label';
const MATCH_CLASS = 'keira-field-search-match';

@Component({
  selector: 'keira-field-search',
  templateUrl: './field-search.component.html',
  styleUrls: ['./field-search.component.scss'],
  imports: [FormsModule, TranslatePipe],
})
export class FieldSearchComponent implements OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly electronService = inject(ElectronService);
  private readonly injector = inject(Injector);

  private readonly input = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly opened = signal(false);
  private readonly pageHasFields = signal(false);
  private returnFocusTo: HTMLElement | null = null;

  /** Stays open across editors, but only shows on the pages that have fields to search. */
  readonly visible = computed(() => this.opened() && this.pageHasFields());
  readonly term = signal('');
  readonly matchCount = signal(0);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.clear());

    afterEveryRender({ read: () => this.pageHasFields.set(this.findEditorField() !== null) });

    if (this.electronService.isElectron()) {
      // Ctrl+F is the accelerator of the menu entry, so it arrives here too.
      this.electronService.ipcRenderer.on(FIND_CHANNEL, this.onFind);
    } else {
      fromEvent<KeyboardEvent>(this.document, 'keydown')
        .pipe(takeUntilDestroyed())
        .subscribe((event) => this.onKeydown(event));
    }
  }

  close(): void {
    this.clear();
    this.opened.set(false);
    this.returnFocusTo?.focus({ preventScroll: true });
    this.returnFocusTo = null;
  }

  onFocusIn({ currentTarget, relatedTarget }: FocusEvent): void {
    if (relatedTarget instanceof HTMLElement && !(currentTarget as HTMLElement).contains(relatedTarget)) {
      this.returnFocusTo = relatedTarget;
    }
  }

  onInput(value: string): void {
    this.term.set(value);
    this.search(value);
  }

  private readonly onFind = (): void => {
    this.open();
  };

  private onKeydown(event: KeyboardEvent): void {
    // On a non-Latin layout, such as Russian, the F key types another letter.
    const isF = event.key.toLowerCase() === 'f' || (event.code === 'KeyF' && !/^[a-z]$/i.test(event.key));
    const isFind = isF && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
    if (isFind && !event.defaultPrevented && this.open()) {
      event.preventDefault();
    }
  }

  /** Returns false, changing nothing, when there are no fields to search or a modal covers them. */
  private open(): boolean {
    // ngx-bootstrap sets this class for modals of BsModalService and of the bsModal directive alike.
    if (this.document.body.classList.contains('modal-open') || !this.findEditorField()) {
      return false;
    }

    this.opened.set(true);
    this.pageHasFields.set(true);
    afterNextRender({ write: () => this.focusInput() }, { injector: this.injector });
    return true;
  }

  private focusInput(): void {
    const input = this.input()?.nativeElement;
    input?.focus();
    input?.select();
  }

  private findEditorField(): Element | null {
    return this.document.querySelector(EDITOR_FIELD_SELECTOR);
  }

  private clear(): void {
    this.term.set('');
    this.search('');
  }

  private search(term: string): void {
    this.clearHighlights();

    const trimmed = term.trim().toLowerCase();
    if (!trimmed) {
      this.matchCount.set(0);
      return;
    }

    const labels = Array.from(this.document.querySelectorAll<HTMLElement>('.page-content .control-label'));
    const matches = labels.filter((label) => this.labelText(label).includes(trimmed));

    for (const label of matches) {
      (label.closest<HTMLElement>('.form-group') ?? label).classList.add(MATCH_CLASS);
    }

    this.matchCount.set(matches.length);
    const rendered = matches.filter((label) => label.getClientRects().length > 0);
    rendered[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  private labelText(label: HTMLElement): string {
    /* v8 ignore next -- Element.textContent is typed string | null but is never actually null for an element */
    return (label.textContent ?? '').trim().toLowerCase();
  }

  private clearHighlights(): void {
    for (const el of Array.from(this.document.querySelectorAll(`.${MATCH_CLASS}`))) {
      el.classList.remove(MATCH_CLASS);
    }
  }

  ngOnDestroy(): void {
    if (this.electronService.isElectron()) {
      this.electronService.ipcRenderer.removeListener(FIND_CHANNEL, this.onFind);
    }
    this.clearHighlights();
  }
}
