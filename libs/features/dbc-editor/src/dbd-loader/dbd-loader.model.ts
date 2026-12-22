import { LoadedDefinition, OpenedDbc } from '../dbc-editor.model';

/** A `.dbd` file picked by the user, waiting for its build. */
export interface PickedDbd {
  /** Name of the table. */
  name: string;
  text: string;
  build: string;
}

export interface DefinitionLoaded {
  definition: LoadedDefinition;
  /** The current file, read with the definition. */
  opened: OpenedDbc;
}
