import { CellPosition } from '../dbc-editor.model';

export interface GridCell {
  col: number;
  left: number;
  width: number;
  text: string;
  numeric: boolean;
  pinned: boolean;
}

export interface GridLine {
  /** Row of the table. */
  row: number;
  top: number;
  cells: GridCell[];
}

export interface Editing extends CellPosition {
  top: number;
  left: number;
  width: number;
  text: string;
}
