import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { MpqSort, MpqSortColumn } from '../mpq-editor.model';
import { flagKeys, sortFiles } from '../mpq-editor.utils';
import { MpqBytesPipe } from '../mpq-bytes.pipe';
import { MpqFileEntry } from '../worker/mpq-protocol';

export const ROW_HEIGHT = 28;
/** Rows rendered above and below the visible ones. */
const OVERSCAN = 10;
/** At least the height of the scroll area, which CSS sizes to fill the window: rows rendered below it cost little. */
export const VIEWPORT_HEIGHT = 3000;

/**
 * The files of a folder or of a search, sortable, with a checkbox each. Only the rows in view are rendered, so a
 * client archive's 80 000 files scroll smoothly.
 */
@Component({
  selector: 'keira-mpq-file-list',
  templateUrl: './mpq-file-list.component.html',
  styleUrl: './mpq-file-list.component.scss',
  imports: [TranslatePipe, MpqBytesPipe],
})
export class MpqFileListComponent {
  readonly files = input.required<MpqFileEntry[]>();
  /** Shows each file's whole path (search results) instead of only its name (a folder). */
  readonly fullPath = input(false);
  readonly selected = input.required<ReadonlySet<string>>();
  readonly focused = input<string>();
  readonly toggled = output<string>();
  /** True to check every listed file, false to uncheck them. */
  readonly toggledAll = output<boolean>();
  readonly focusedChange = output<MpqFileEntry>();

  protected readonly ROW_HEIGHT = ROW_HEIGHT;
  protected readonly flagKeys = flagKeys;

  protected readonly sort = signal<MpqSort>({ column: 'name', descending: false });
  protected readonly sorted = computed(() => sortFiles(this.files(), this.sort()));
  /** Back to the top whenever another folder or search is listed. */
  protected readonly scrollTop = linkedSignal({ source: this.files, computation: () => 0 });
  protected readonly view = computed(() => {
    const files = this.sorted();
    const start = Math.max(0, Math.floor(this.scrollTop() / ROW_HEIGHT) - OVERSCAN);
    const end = Math.min(files.length, Math.ceil((this.scrollTop() + VIEWPORT_HEIGHT) / ROW_HEIGHT) + OVERSCAN);
    return { rows: files.slice(start, end), offset: start * ROW_HEIGHT, height: files.length * ROW_HEIGHT };
  });
  protected readonly allChecked = computed(() => {
    const selected = this.selected();
    return this.files().length > 0 && this.files().every((file) => selected.has(file.name));
  });

  protected displayName(file: MpqFileEntry): string {
    return this.fullPath() ? file.name : file.name.slice(file.name.lastIndexOf('\\') + 1);
  }

  protected sortBy(column: MpqSortColumn): void {
    const { column: current, descending } = this.sort();
    this.sort.set({ column, descending: column === current && !descending });
  }

  protected onScroll(event: Event): void {
    this.scrollTop.set((event.target as HTMLElement).scrollTop);
  }
}
