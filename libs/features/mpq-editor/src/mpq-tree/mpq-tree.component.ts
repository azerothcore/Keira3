import { Component, input, output } from '@angular/core';
import { MpqTreeRow } from '../mpq-editor.model';

/** The archive's folders; a folder's caret expands it, its name opens it in the file list. */
@Component({
  selector: 'keira-mpq-tree',
  templateUrl: './mpq-tree.component.html',
  styleUrl: './mpq-tree.component.scss',
})
export class MpqTreeComponent {
  readonly rows = input.required<MpqTreeRow[]>();
  /** Path of the open folder, or undefined when the list shows search results. */
  readonly current = input<string>();
  readonly opened = output<string>();
  readonly toggled = output<string>();
}
