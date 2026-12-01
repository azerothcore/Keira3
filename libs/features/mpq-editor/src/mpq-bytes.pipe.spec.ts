import { MpqBytesPipe } from './mpq-bytes.pipe';

describe('MpqBytesPipe', () => {
  it.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1536, '1.5 KB'],
    [48_967_121, '46.7 MB'],
    [4.2 * 1024 ** 3, '4.2 GB'],
    [3 * 1024 ** 4, '3072.0 GB'],
  ])('%d → %s', (bytes, expected) => {
    expect(new MpqBytesPipe().transform(bytes)).toBe(expected);
  });
});
