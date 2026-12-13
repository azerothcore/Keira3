import { FormControl, FormGroup } from '@angular/forms';

export type ModelForm<T> = {
  [K in keyof T]: FormControl<T[K]>;
};

export type ModelNestedForm<T> = {
  [K in keyof T]: FormControl<T[K]> | FormGroup<ModelForm<T[K]>>;
};

// if value is a string that holds a number, return it as a number
export function getNumberOrString(value: string | number): string | number {
  const number = Number.parseInt(`${value}`, 10);
  return `${number}` === `${value}` ? number : value;
}

export function getPartial<T>(input: T | Partial<T>, fields: string[]): Partial<T> {
  const output: Partial<T> = {};

  for (const key of fields) {
    const typedKey = key as keyof T;
    output[typedKey] = (input as T)[typedKey];
  }

  return output;
}

/* v8 ignore next -- TODO: fix coverage */
export function getEnumKeys(enumInput: { [s: number]: string }): number[] {
  return Object.keys(enumInput)
    .filter((k) => !isNaN(Number(k)))
    .map((k) => +k);
}

/* v8 ignore next -- TODO: fix coverage */
export const compareObjFn = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

/** Makes the browser save `content` as a file named `fileName`. */
export function downloadFile(fileName: string, content: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export const UNDEFINED_PROMISE: Promise<undefined> = Promise.resolve(undefined);
