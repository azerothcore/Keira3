import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ElectronService } from '@keira/shared/common-services';
import { MpqDialogService } from './mpq-dialog.service';

describe('MpqDialogService', () => {
  function setup(result: unknown) {
    const invoke = vi.fn(() => Promise.resolve(result));
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), { provide: ElectronService, useValue: { ipcRenderer: { invoke } } }],
    });
    return { service: TestBed.inject(MpqDialogService), invoke };
  }

  it('returns the picked paths', async () => {
    const { service, invoke } = setup({ canceled: false, filePaths: ['/a.MPQ', '/b.MPQ'] });

    expect(await service.open({ properties: ['openFile', 'multiSelections'] })).toEqual(['/a.MPQ', '/b.MPQ']);
    expect(invoke).toHaveBeenCalledWith('dialog:open', { properties: ['openFile', 'multiSelections'] });
  });

  it('returns no path when the open dialog is cancelled', async () => {
    expect(await setup({ canceled: true, filePaths: [] }).service.open({})).toEqual([]);
  });

  it('returns the chosen save path, or undefined when cancelled', async () => {
    const { service, invoke } = setup({ canceled: false, filePath: '/patch-4.MPQ' });
    expect(await service.save({ defaultPath: 'patch-4.MPQ' })).toBe('/patch-4.MPQ');
    expect(invoke).toHaveBeenCalledWith('dialog:save', { defaultPath: 'patch-4.MPQ' });

    invoke.mockResolvedValue({ canceled: true, filePath: '' });
    expect(await service.save({})).toBeUndefined();
  });
});
