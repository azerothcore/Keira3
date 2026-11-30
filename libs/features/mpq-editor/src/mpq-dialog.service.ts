import { inject, Service } from '@angular/core';
import { ElectronService } from '@keira/shared/common-services';
import type { OpenDialogOptions, OpenDialogReturnValue, SaveDialogOptions, SaveDialogReturnValue } from 'electron';

/** Native file dialogs, shown by the main process (`dialog:open` / `dialog:save` in `main.ts`). Electron only. */
@Service()
export class MpqDialogService {
  private readonly electronService = inject(ElectronService);

  /** The picked paths, empty when cancelled. */
  async open(options: OpenDialogOptions): Promise<string[]> {
    const result: OpenDialogReturnValue = await this.electronService.ipcRenderer.invoke('dialog:open', options);
    return result.canceled ? [] : result.filePaths;
  }

  /** The chosen path, undefined when cancelled. */
  async save(options: SaveDialogOptions): Promise<string | undefined> {
    const result: SaveDialogReturnValue = await this.electronService.ipcRenderer.invoke('dialog:save', options);
    return result.canceled ? undefined : result.filePath;
  }
}
