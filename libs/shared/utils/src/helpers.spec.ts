import { Conditions } from '@keira/shared/acore-world-model';
import { downloadFile, getNumberOrString, getPartial } from './helpers';

describe('Helpers', () => {
  describe('getNumberOrString(value)', () => {
    for (const { id, value, expectedResult } of [
      { id: 1, value: '123', expectedResult: 123 },
      { id: 2, value: 123, expectedResult: 123 },
      { id: 3, value: '0123', expectedResult: '0123' },
      { id: 4, value: 'abc', expectedResult: 'abc' },
    ]) {
      it(`should correctly work [${id}]`, () => {
        expect(getNumberOrString(value)).toEqual(expectedResult);
      });
    }
  });

  describe('getPartial(value, conditions)', () => {
    it('should correctly work', () => {
      const fields = ['a', 'b', 'c'];
      const input: Partial<Conditions> = {
        a: 1,
        b: 2,
        c: 3,
        d: 4,
      };
      const output: Partial<Conditions> = {
        a: 1,
        b: 2,
        c: 3,
      };

      expect(getPartial<Conditions>(input, fields)).toEqual(output);
    });
  });

  describe('downloadFile(fileName, content, type)', () => {
    it('saves the content as a file with the given name and type, then releases its URL', async () => {
      const createObjectURL = vi.fn((_blob: Blob) => 'blob:file');
      const revokeObjectURL = vi.fn();
      vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

      downloadFile('creature.sql', 'SELECT 1;', 'application/sql');

      const blob = createObjectURL.mock.calls[0][0];
      expect(blob.type).toBe('application/sql');
      await expect(blob.text()).resolves.toBe('SELECT 1;');
      const link = click.mock.contexts[0] as HTMLAnchorElement;
      expect(link.download).toBe('creature.sql');
      expect(link.href).toBe('blob:file');
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:file');
      vi.unstubAllGlobals();
      click.mockRestore();
    });
  });
});
