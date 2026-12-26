import { Component, inject, OnDestroy, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DOCUMENT } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';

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

  readonly term = signal('');
  readonly matchCount = signal(0);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.clear());
  }

  onInput(value: string): void {
    this.term.set(value);
    this.search(value);
  }

  clear(): void {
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
    this.clearHighlights();
  }
}
