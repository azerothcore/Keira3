import { TableRow } from './general';

/** A GUID-specific `smart_scripts` entry (`entryorguid` is the negated spawn `guid`) that belongs to a creature entry. */
export interface GuidScriptRow extends TableRow {
  entryorguid: number;
  guid: number;
  map: number;
}
