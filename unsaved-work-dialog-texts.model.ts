export interface UnsavedWorkDialogTexts {
  title: string;
  content: string;
  yes: string;
  no: string;
}

export const unsavedWorkDialogTexts: UnsavedWorkDialogTexts = {
  title: 'Discard changes?',
  content: 'A game client editor has unsaved changes. Discard them?',
  yes: 'Yes',
  no: 'No',
};
