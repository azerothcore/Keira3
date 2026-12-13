import { inject, Service } from '@angular/core';
import { ElectronService } from '@keira/shared/common-services';
import { downloadFile } from '@keira/shared/utils';

/** File system side of the DBC editor. Writing in place is Electron only; the web build downloads. */
@Service()
export class DbcFileService {
  private readonly electronService = inject(ElectronService);

  isElectron(): boolean {
    return !!this.electronService.isElectron();
  }

  /** Absolute path of a dropped or picked file, or '' when it has none (web build, synthetic file). */
  getPath(file: File): string {
    return this.isElectron() ? this.electronService.webUtils.getPathForFile(file) : '';
  }

  writeFile(path: string, bytes: Uint8Array): Promise<void> {
    return this.electronService.fs.promises.writeFile(path, bytes);
  }

  download(fileName: string, bytes: Uint8Array): void {
    downloadFile(fileName, bytes as Uint8Array<ArrayBuffer>, 'application/octet-stream');
  }
}
