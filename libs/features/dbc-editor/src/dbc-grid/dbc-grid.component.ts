import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  model,
  OnDestroy,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { DbcTable } from '@helias32/dbc-ts';
import { TranslateService } from '@ngx-translate/core';
import { CellEdit, CellPosition, GridColumn } from '../dbc-editor.model';
import { cellText, columnTooltip, HEADER_HEIGHT, ROW_HEIGHT, totalWidth, visibleColumns, visibleRows } from '../dbc-editor.utils';

interface GridCell {
  col: number;
  left: number;
  width: number;
  text: string;
  numeric: boolean;
  pinned: boolean;
}

interface GridLine {
  /** Row of the table. */
  row: number;
  top: number;
  cells: GridCell[];
}

interface Editing extends CellPosition {
  top: number;
  left: number;
  width: number;
  text: string;
}

/**
 * Spreadsheet-like view of a table that only keeps the visible rows and columns in the DOM, so a table of 50k rows and
 * hundreds of columns scrolls smoothly. The header stays at the top and the first column stays on the left.
 */
@Component({
  selector: 'keira-dbc-grid',
  templateUrl: './dbc-grid.component.html',
  styleUrl: './dbc-grid.component.scss',
})
export class DbcGridComponent implements OnDestroy {
  private readonly translateService = inject(TranslateService);

  readonly table = input.required<DbcTable>();
  readonly columns = input.required<readonly GridColumn[]>();
  /** Rows of the table to show, in this order. */
  readonly rows = input.required<readonly number[]>();
  readonly locale = input(0);
  /** Bumped by the parent after it changes the table, which signals cannot see. */
  readonly revision = input(0);
  readonly selected = model<CellPosition | undefined>(undefined);
  readonly edited = output<CellEdit>();

  protected readonly HEADER_HEIGHT = HEADER_HEIGHT;
  protected readonly ROW_HEIGHT = ROW_HEIGHT;

  private readonly viewport = viewChild.required<ElementRef<HTMLDivElement>>('viewport');
  private readonly editor = viewChild<ElementRef<HTMLInputElement>>('editor');

  private readonly scrollTop = signal(0);
  private readonly scrollLeft = signal(0);
  private readonly viewportWidth = signal(0);
  private readonly viewportHeight = signal(0);
  protected readonly editing = signal<Editing | undefined>(undefined);

  protected readonly width = computed(() => totalWidth(this.columns()));
  protected readonly height = computed(() => HEADER_HEIGHT + this.rows().length * ROW_HEIGHT);

  /**
   * The scroll offsets within the current content. When the content shrinks (a smaller table, a narrower search) the
   * browser clamps the scroll position without always firing `scroll`, which would leave stale offsets past the end.
   */
  private readonly top = computed(() =>
    Math.min(this.scrollTop(), Math.max(0, this.rows().length * ROW_HEIGHT - (this.viewportHeight() - HEADER_HEIGHT))),
  );
  private readonly left = computed(() => Math.min(this.scrollLeft(), Math.max(0, this.width() - this.viewportWidth())));

  /** Position of each shown table row in `rows`. */
  private readonly viewIndex = computed(() => new Map(this.rows().map((row, index) => [row, index])));

  /** Columns in view: the first one is always included, pinned to the left edge. */
  private readonly shownColumns = computed(() => {
    const columns = this.columns();
    if (!columns.length) {
      return [];
    }
    const [first, last] = visibleColumns(columns, this.left(), this.viewportWidth());
    const shown = [0];
    for (let col = Math.max(1, first); col < last; col++) {
      shown.push(col);
    }
    return shown;
  });

  protected readonly headerCells = computed(() => {
    const columns = this.columns();
    const unverified = this.translateService.instant('DBC_EDITOR.UNVERIFIED_NAME');
    return this.shownColumns().map((col) => ({
      ...this.place(col),
      label: columns[col].label,
      tooltip: columnTooltip(columns[col], unverified),
      unverified: !columns[col].column.verified,
    }));
  });

  protected readonly lines = computed<GridLine[]>(() => {
    this.revision();
    const table = this.table();
    const columns = this.columns();
    const rows = this.rows();
    const locale = this.locale();
    const shown = this.shownColumns();
    const [first, last] = visibleRows(this.top(), this.viewportHeight() - HEADER_HEIGHT, rows.length);
    const lines: GridLine[] = [];
    for (let index = first; index < last; index++) {
      const row = rows[index];
      lines.push({
        row,
        top: HEADER_HEIGHT + index * ROW_HEIGHT,
        cells: shown.map((col) => ({
          ...this.place(col),
          text: cellText(table, row, columns[col], locale),
          numeric: columns[col].numeric,
        })),
      });
    }
    return lines;
  });

  private readonly resizeObserver = new ResizeObserver(() => this.measure());

  constructor() {
    effect(() => this.resizeObserver.observe(this.viewport().nativeElement));
    effect(() => {
      this.table();
      untracked(() => this.scrollTo(0, 0));
    });
    effect(() => {
      const selected = this.selected();
      if (selected) {
        this.scrollIntoView(selected);
      }
    });
    effect(() => this.editor()?.nativeElement.focus());
  }

  ngOnDestroy(): void {
    this.resizeObserver.disconnect();
  }

  private place(col: number): Pick<GridCell, 'col' | 'left' | 'width' | 'pinned'> {
    const column = this.columns()[col];
    const pinned = col === 0;
    return { col, left: pinned ? this.left() : column.left, width: column.width, pinned };
  }

  private measure(): void {
    const element = this.viewport().nativeElement;
    this.viewportWidth.set(element.clientWidth);
    this.viewportHeight.set(element.clientHeight);
  }

  private scrollTo(top: number, left: number): void {
    const element = this.viewport().nativeElement;
    element.scrollTop = top;
    element.scrollLeft = left;
    this.onScroll();
  }

  protected onScroll(): void {
    const element = this.viewport().nativeElement;
    this.scrollTop.set(element.scrollTop);
    this.scrollLeft.set(element.scrollLeft);
  }

  protected select(row: number, col: number): void {
    this.selected.set({ row, col });
    this.viewport().nativeElement.focus();
  }

  protected onKeydown(event: KeyboardEvent): void {
    const selected = this.selected();
    if (!selected || this.editing()) {
      return;
    }
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      this.move(selected, move[0], move[1]);
    } else if (event.key === 'Enter' || event.key === 'F2') {
      event.preventDefault();
      this.startEdit(selected.row, selected.col);
    }
  }

  private move(from: CellPosition, rowStep: number, colStep: number): void {
    const rows = this.rows();
    const index = this.viewIndex().get(from.row) ?? 0;
    const row = rows[Math.min(rows.length - 1, Math.max(0, index + rowStep))];
    const col = Math.min(this.columns().length - 1, Math.max(0, from.col + colStep));
    this.selected.set({ row, col });
  }

  protected startEdit(row: number, col: number): void {
    const index = this.viewIndex().get(row);
    if (index === undefined) {
      return;
    }
    const column = this.columns()[col];
    this.selected.set({ row, col });
    const { left, width } = this.place(col);
    this.editing.set({
      row,
      col,
      top: HEADER_HEIGHT + index * ROW_HEIGHT,
      left,
      width,
      text: cellText(this.table(), row, column, this.locale()),
    });
  }

  protected onEditorKeydown(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      this.commitEdit(event.target as HTMLInputElement);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.stopEdit();
    }
  }

  /** Also called on blur, which also fires when Enter or Escape already ended the edit. */
  protected commitEdit(input: HTMLInputElement): void {
    const editing = this.editing();
    if (!editing) {
      return;
    }
    this.stopEdit();
    if (input.value !== editing.text) {
      this.edited.emit({ row: editing.row, column: this.columns()[editing.col], text: input.value });
    }
  }

  private stopEdit(): void {
    this.editing.set(undefined);
    this.viewport().nativeElement.focus();
  }

  /** Scrolls the least needed to show a cell, leaving the header and the pinned column uncovered. */
  private scrollIntoView({ row, col }: CellPosition): void {
    const element = this.viewport().nativeElement;
    const index = this.viewIndex().get(row);
    if (index !== undefined) {
      const top = index * ROW_HEIGHT;
      const height = element.clientHeight - HEADER_HEIGHT;
      if (top < element.scrollTop) {
        element.scrollTop = top;
      } else if (top + ROW_HEIGHT > element.scrollTop + height) {
        element.scrollTop = top + ROW_HEIGHT - height;
      }
    }
    if (col > 0) {
      const columns = this.columns();
      const { left, width } = columns[col];
      const pinnedWidth = columns[0].width;
      if (left - pinnedWidth < element.scrollLeft) {
        element.scrollLeft = left - pinnedWidth;
      } else if (left + width > element.scrollLeft + element.clientWidth) {
        element.scrollLeft = left + width - element.clientWidth;
      }
    }
    this.onScroll();
  }
}
