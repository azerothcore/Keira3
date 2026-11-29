import { inject, Service } from '@angular/core';
import { ElectronService } from '@keira/shared/common-services';
import { BlpCodecService } from './blp-codec.service';
import {
  DEFAULT_JPEG_QUALITY,
  BatchOptions,
  BatchProgress,
  BatchResult,
  BatchTarget,
  FolderScan,
  ImageMime,
  ScannedFile,
} from './blp-converter.model';

const TARGET_EXTENSION: Record<BatchTarget, string> = { png: '.png', jpeg: '.jpg', blp: '.blp' };

export function mimeOf(fileName: string): ImageMime | undefined {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) {
    return 'image/png';
  }
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    return 'image/jpeg';
  }
  return undefined;
}

export function isBlp(fileName: string): boolean {
  return fileName.toLowerCase().endsWith('.blp');
}

/** Replaces the extension of a file name or path. */
export function withExtension(fileName: string, extension: string): string {
  const dot = fileName.lastIndexOf('.');
  const slash = Math.max(fileName.lastIndexOf('/'), fileName.lastIndexOf('\\'));
  return (dot > slash ? fileName.slice(0, dot) : fileName) + extension;
}

export function targetExtension(target: BatchTarget): string {
  return TARGET_EXTENSION[target];
}

/** Reads a 1–100 JPEG quality from a number input, writing the clamped value back into it. */
export function qualityFromInput(event: Event): number {
  const input = event.target as HTMLInputElement;
  const quality = Math.min(100, Math.max(1, Math.round(Number(input.value)) || DEFAULT_JPEG_QUALITY));
  input.value = String(quality);
  return quality;
}

const yieldToEventLoop = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** File system side of the BLP converter. Folder operations are Electron only. */
@Service()
export class BlpConverterService {
  private readonly electronService = inject(ElectronService);
  private readonly codec = inject(BlpCodecService);

  isElectron(): boolean {
    return !!this.electronService.isElectron();
  }

  /** Absolute path of a dropped or picked file, or '' when it has none (web build, synthetic file). */
  getPath(file: File): string {
    return this.isElectron() ? this.electronService.webUtils.getPathForFile(file) : '';
  }

  async isDirectory(path: string): Promise<boolean> {
    return (await this.electronService.fs.promises.stat(path)).isDirectory();
  }

  exists(path: string): Promise<boolean> {
    return this.electronService.fs.promises.access(path).then(
      () => true,
      () => false,
    );
  }

  /** Path of `sourcePath` with its extension replaced, in the same folder. */
  siblingPath(sourcePath: string, extension: string): string {
    return withExtension(sourcePath, extension);
  }

  async writeFile(path: string, bytes: Uint8Array): Promise<void> {
    await this.electronService.fs.promises.writeFile(path, bytes);
  }

  download(fileName: string, bytes: Uint8Array, mime: string): void {
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  /**
   * Finds every BLP and PNG/JPEG file in `folder` and its subfolders (extensions are matched
   * case-insensitively), and reads each one to know whether it is power-of-two sized.
   */
  async scanFolder(folder: string, onProgress: (scanned: number) => void = () => undefined): Promise<FolderScan> {
    const { fs, path } = this.electronService;
    const entries = await fs.promises.readdir(folder, { recursive: true, withFileTypes: true });
    const scan: FolderScan = { folder, blpFiles: [], imageFiles: [] };

    for (const entry of entries) {
      const blp = isBlp(entry.name);
      const mime = mimeOf(entry.name);
      if (!entry.isFile() || (!blp && !mime)) {
        continue;
      }
      const filePath = path.join(entry.parentPath, entry.name);
      const bytes: Uint8Array = await fs.promises.readFile(filePath);
      const file: ScannedFile = { path: filePath, relativePath: path.relative(folder, filePath), size: bytes.length };
      try {
        const size = blp ? this.codec.readInfo(bytes) : this.codec.imageSize(bytes, mime as ImageMime);
        file.powerOfTwo = size && this.codec.isPowerOfTwo(size.width, size.height);
      } catch {
        // Unreadable headers are reported when the file is converted.
      }
      (blp ? scan.blpFiles : scan.imageFiles).push(file);
      onProgress(scan.blpFiles.length + scan.imageFiles.length);
      await yieldToEventLoop();
    }
    return scan;
  }

  /** The mirrored sibling folder a batch writes to: `<folder>-png`, `<folder>-jpeg` or `<folder>-blp`. */
  outputFolder(folder: string, target: BatchTarget): string {
    return `${folder.replace(/[\\/]+$/, '')}-${target}`;
  }

  outputPath(folder: string, file: ScannedFile, target: BatchTarget): string {
    return this.electronService.path.join(this.outputFolder(folder, target), withExtension(file.relativePath, targetExtension(target)));
  }

  async countExisting(folder: string, files: ScannedFile[], target: BatchTarget): Promise<number> {
    let count = 0;
    for (const file of files) {
      if (await this.exists(this.outputPath(folder, file, target))) {
        count++;
      }
    }
    return count;
  }

  convert(bytes: Uint8Array, fileName: string, options: BatchOptions): Uint8Array {
    switch (options.target) {
      case 'png':
        return this.codec.toPng(bytes);
      case 'jpeg':
        return this.codec.toJpeg(bytes, options.jpegQuality);
      default:
        return this.codec.imageToBlp(bytes, mimeOf(fileName) as ImageMime, options.blpEncoding);
    }
  }

  /**
   * Converts the files one at a time, yielding to the event loop between files.
   * A file that fails is recorded and the batch goes on.
   */
  async runBatch(
    folder: string,
    files: ScannedFile[],
    options: BatchOptions,
    onProgress: (progress: BatchProgress) => void,
    signal: AbortSignal,
  ): Promise<BatchResult> {
    const { fs, path } = this.electronService;
    const result: BatchResult = { converted: 0, skipped: 0, failed: [], warned: [], cancelled: false };

    for (const [index, file] of files.entries()) {
      if (signal.aborted) {
        result.cancelled = true;
        break;
      }
      onProgress({ done: index, total: files.length, current: file.relativePath });
      const outputPath = this.outputPath(folder, file, options.target);
      try {
        if (!options.overwrite && (await this.exists(outputPath))) {
          result.skipped++;
        } else {
          const output = this.convert(await fs.promises.readFile(file.path), file.path, options);
          await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
          await fs.promises.writeFile(outputPath, output);
          result.converted++;
          if (file.powerOfTwo === false) {
            result.warned.push(file.relativePath);
          }
        }
      } catch (error) {
        result.failed.push({ file: file.relativePath, message: this.codec.errorMessage(error) });
      }
      await yieldToEventLoop();
    }
    onProgress({ done: result.converted + result.skipped + result.failed.length, total: files.length, current: '' });
    return result;
  }
}
