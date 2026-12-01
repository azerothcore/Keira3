import { Pipe, PipeTransform } from '@angular/core';

const UNITS = ['B', 'KB', 'MB', 'GB'];

/** `1536` → `1.5 KB`. */
@Pipe({ name: 'mpqBytes' })
export class MpqBytesPipe implements PipeTransform {
  transform(bytes: number): string {
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < UNITS.length - 1) {
      value /= 1024;
      unit++;
    }
    return unit ? `${value.toFixed(1)} ${UNITS[unit]}` : `${value} B`;
  }
}
