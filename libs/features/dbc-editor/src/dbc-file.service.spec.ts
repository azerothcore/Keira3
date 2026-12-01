import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ElectronService } from '@keira/shared/common-services';
import { DbcFileService } from './dbc-file.service';

describe('DbcFileService', () => {
  function setup(isElectron: boolean) {
    const writeFile = vi.fn(() => Promise.resolve());
    const electron = {
      isElectron: () => isElectron,
      webUtils: { getPathForFile: (file: File) => `/data/${file.name}` },
      fs: { promises: { writeFile } },
    };
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: ElectronService, useValue: electron }],
    });
    return { service: TestBed.inject(DbcFileService), writeFile };
  }

  it('gives the path of a file in the desktop app', () => {
    const { service } = setup(true);

    expect(service.isElectron()).toBe(true);
    expect(service.getPath(new File([], 'Spell.dbc'))).toBe('/data/Spell.dbc');
  });

  it('gives no path in the browser', () => {
    const { service } = setup(false);

    expect(service.isElectron()).toBe(false);
    expect(service.getPath(new File([], 'Spell.dbc'))).toBe('');
  });

  it('writes a file', async () => {
    const { service, writeFile } = setup(true);
    const bytes = new Uint8Array([1]);

    await service.writeFile('/data/Spell.dbc', bytes);

    expect(writeFile).toHaveBeenCalledWith('/data/Spell.dbc', bytes);
  });

  it('downloads a file', () => {
    const { service } = setup(false);
    const createObjectURL = vi.fn(() => 'blob:dbc');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    service.download('Spell.dbc', new Uint8Array([1]));

    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('Spell.dbc');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:dbc');
    vi.unstubAllGlobals();
  });
});
