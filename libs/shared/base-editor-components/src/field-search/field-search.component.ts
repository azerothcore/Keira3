import { Component, inject, OnDestroy, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateDirective, TranslatePipe } from '@ngx-translate/core';

const MATCH_CLASS = 'keira-field-search-match';

/**
 * Floating search box, rendered once in the main window shell, that highlights and jumps to a field of the
 * currently open editor by its label text. Scoped to `.control-label` elements under `.page-content`: every
 * single-row/multi-row editor template follows that convention (see .agents/docs/conventions.md), so this works
 * for any editor without that editor needing to know about it.
 */
@Component({
  selector: 'keira-field-search',
  templateUrl: './field-search.component.html',
  styleUrls: ['./field-search.component.scss'],
  imports: [FormsModule, TranslateDirective, TranslatePipe],
})
export class FieldSearchComponent implements OnDestroy {
  private readonly document = inject(DOCUMENT);

  readonly term = signal('');
  readonly matchCount = signal(0);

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
    matches[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
