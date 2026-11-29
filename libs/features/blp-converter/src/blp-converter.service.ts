import { inject, Service } from '@angular/core';
import { ElectronService } from '@keira/shared/common-services';
import { BlpCodecService } from './blp-codec.service';
import {
  DEFAULT_JPEG_QUALITY,
  BatchOptions,
  BatchProgress,
  BatchResult,
  BatchTarget,
  BlpFiles,
  BlpOutputVersion,
  ExternalMips,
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

/** BLP0 keeps each mip level in a sibling file: `name.b00` to `name.b15`. */
export function isExternalMip(fileName: string): boolean {
  return /\.b\d\d$/i.test(fileName);
}

export function externalMipName(blpFileName: string, level: number): string {
  return withExtension(blpFileName, `.b${String(level).padStart(2, '0')}`);
}

/**
 * Picks the sibling mip files of a BLP0 among `candidates`, preferring the exact name and else matching
 * case-insensitively (on Linux, `a.blp` and `A.blp` can sit side by side, each with its own mip files).
 * `found[level]` is undefined, and the expected name is listed in `missing`, for each level not found.
 */
export function matchExternalMips<T>(
  blpFileName: string,
  mipCount: number,
  candidates: readonly T[],
  nameOf: (candidate: T) => string,
): { found: (T | undefined)[]; missing: string[] } {
  const byName = new Map(candidates.map((candidate) => [nameOf(candidate), candidate]));
  const byLowerName = new Map(candidates.map((candidate) => [nameOf(candidate).toLowerCase(), candidate]));
  const missing: string[] = [];
  const found = Array.from({ length: mipCount }, (_, level) => {
    const name = externalMipName(blpFileName, level);
    const candidate = byName.get(name) ?? byLowerName.get(name.toLowerCase());
    if (!candidate) {
      missing.push(name);
    }
    return candidate;
  });
  return { found, missing };
}

const KNOWN_EXTENSIONS = ['.blp', '.png', '.jpg', '.jpeg'];
/** Path separators, plus the characters Windows does not allow in file names. */
const INVALID_FILE_NAME = /[\\/:*?"<>|]/;

/**
 * The file name the user typed, with its extension added, or replaced when it is another BLP/PNG/JPEG
 * extension (`.jpeg` is kept for JPEG). Undefined when the name is empty or not a plain file name.
 */
export function outputFileName(name: string, extension: string): string | undefined {
  const trimmed = name.trim();
  const known = KNOWN_EXTENSIONS.find((candidate) => trimmed.toLowerCase().endsWith(candidate));
  const base = known ? trimmed.slice(0, -known.length) : trimmed;
  if (!base || INVALID_FILE_NAME.test(base)) {
    return undefined;
  }
  const keep = known === extension || (extension === '.jpg' && known === '.jpeg');
  return keep ? trimmed : base + extension;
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

  /** Path of the file named `fileName` in the folder of `sourcePath`. */
  siblingPath(sourcePath: string, fileName: string): string {
    const { path } = this.electronService;
    return path.join(path.dirname(sourcePath), fileName);
  }

  /**
   * Writes `bytes` to `path` and each BLP0 mip level to its sibling `.bNN` file. When a write fails, the files
   * this call created are removed, so that a partial output is not later taken for a complete one.
   */
  async writeFiles(path: string, bytes: Uint8Array, externalMips: Uint8Array[] = []): Promise<void> {
    const { fs } = this.electronService;
    const outputs = [{ path, bytes }, ...externalMips.map((mip, level) => ({ path: externalMipName(path, level), bytes: mip }))];
    const existedBefore = await this.existingFiles(path, externalMips.length);
    let attempted = 0;
    try {
      for (const output of outputs) {
        attempted++;
        await fs.promises.writeFile(output.path, output.bytes);
      }
    } catch (error) {
      const created = outputs.slice(0, attempted).filter((output) => !existedBefore.includes(output.path));
      await Promise.all(created.map((output) => fs.promises.rm(output.path, { force: true }).catch(() => undefined)));
      throw error;
    }
  }

  /** Which of `path` and its `mipCount` sibling `.bNN` files already exist. */
  async existingFiles(path: string, mipCount = 0): Promise<string[]> {
    const paths = [path, ...Array.from({ length: mipCount }, (_, level) => externalMipName(path, level))];
    const exists = await Promise.all(paths.map((candidate) => this.exists(candidate)));
    return paths.filter((_, i) => exists[i]);
  }

  /** Reads the sibling `.b00`… files of a BLP0 on disk. */
  async readExternalMips(blpPath: string, mipCount: number): Promise<{ mips: ExternalMips; missing: string[] }> {
    const { fs, path } = this.electronService;
    const folder = path.dirname(blpPath);
    const names: string[] = await fs.promises.readdir(folder);
    const { found, missing } = matchExternalMips(path.basename(blpPath), mipCount, names, (name) => name);
    const mips = await Promise.all(found.map((name) => (name ? this.readFile(path.join(folder, name)) : Promise.resolve(undefined))));
    return { mips, missing };
  }

  private readFile(path: string): Promise<Uint8Array> {
    return this.electronService.fs.promises.readFile(path);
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
   * The `.b00`… files of a BLP0 are attached to it, not listed as inputs.
   */
  async scanFolder(folder: string, onProgress: (scanned: number) => void = () => undefined): Promise<FolderScan> {
    const { fs, path } = this.electronService;
    const entries = await fs.promises.readdir(folder, { recursive: true, withFileTypes: true });
    const scan: FolderScan = { folder, blpFiles: [], imageFiles: [] };
    const mipFiles = new Map<string, string[]>();
    for (const entry of entries) {
      if (entry.isFile() && isExternalMip(entry.name)) {
        const names = mipFiles.get(entry.parentPath) ?? [];
        names.push(entry.name);
        mipFiles.set(entry.parentPath, names);
      }
    }

    for (const entry of entries) {
      const blp = isBlp(entry.name);
      const mime = mimeOf(entry.name);
      if (!entry.isFile() || (!blp && !mime)) {
        continue;
      }
      const filePath = path.join(entry.parentPath, entry.name);
      const file: ScannedFile = { path: filePath, relativePath: path.relative(folder, filePath), size: 0 };
      try {
        const bytes = await this.readFile(filePath);
        file.size = bytes.length;
        const info = blp ? this.codec.readInfo(bytes) : undefined;
        const size = info ?? this.codec.imageSize(bytes, mime as ImageMime);
        file.powerOfTwo = size && this.codec.isPowerOfTwo(size.width, size.height);
        if (info?.version === 0) {
          const { found, missing } = matchExternalMips(entry.name, info.mipCount, mipFiles.get(entry.parentPath) ?? [], (name) => name);
          file.externalMips = found.map((name) => name && path.join(entry.parentPath, name));
          file.missingMips = missing;
        }
      } catch {
        // Unreadable files and headers are reported when the file is converted.
      }
      (blp ? scan.blpFiles : scan.imageFiles).push(file);
      onProgress(scan.blpFiles.length + scan.imageFiles.length);
      await yieldToEventLoop();
    }
    return scan;
  }

  /** A drive or file system root has no sibling folder to write the batch output to. */
  isRootFolder(folder: string): boolean {
    const { path } = this.electronService;
    const resolved = path.resolve(folder);
    return path.dirname(resolved) === resolved;
  }

  /** The mirrored sibling folder a batch writes to: `<folder>-png`, `<folder>-jpeg` or `<folder>-blp`. */
  outputFolder(folder: string, target: BatchTarget): string {
    return `${folder.replace(/[\\/]+$/, '')}-${target}`;
  }

  outputPath(folder: string, file: ScannedFile, target: BatchTarget): string {
    return this.electronService.path.join(this.outputFolder(folder, target), withExtension(file.relativePath, targetExtension(target)));
  }

  /** A BLP0 output also counts as existing when its `.b00` does: the mip count is known only once encoded. */
  private async outputExists(outputPath: string, target: BatchTarget, blpVersion: BlpOutputVersion): Promise<boolean> {
    const mipCount = target === 'blp' && blpVersion === 0 ? 1 : 0;
    return (await this.existingFiles(outputPath, mipCount)).length > 0;
  }

  async countExisting(folder: string, files: ScannedFile[], target: BatchTarget, blpVersion: BlpOutputVersion): Promise<number> {
    let count = 0;
    for (const file of files) {
      if (await this.outputExists(this.outputPath(folder, file, target), target, blpVersion)) {
        count++;
      }
    }
    return count;
  }

  /** For a PNG or JPEG target, `blp` holds the image and `externalMips` is empty. */
  convert(bytes: Uint8Array, fileName: string, options: BatchOptions, externalMips?: ExternalMips): BlpFiles {
    switch (options.target) {
      case 'png':
        return { blp: this.codec.toPng(bytes, externalMips), externalMips: [] };
      case 'jpeg':
        return { blp: this.codec.toJpeg(bytes, options.jpegQuality, externalMips), externalMips: [] };
      default:
        return this.codec.imageToBlp(bytes, mimeOf(fileName) as ImageMime, options.blpVersion, options.blpEncoding);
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
    const result: BatchResult = { converted: 0, skipped: 0, failed: [], warned: [], missingMips: [], cancelled: false };
    // `foo.png` and `foo.jpg` both map to `foo.blp`. Windows and macOS file names also ignore case.
    const ignoreCase = process.platform === 'win32' || process.platform === 'darwin';
    const outputsSoFar = new Map<string, string>();

    for (const [index, file] of files.entries()) {
      if (signal.aborted) {
        result.cancelled = true;
        break;
      }
      onProgress({ done: index, total: files.length, current: file.relativePath });
      const outputPath = this.outputPath(folder, file, options.target);
      if (file.missingMips?.length) {
        result.missingMips.push({ file: file.relativePath, missing: file.missingMips });
      }
      const outputKey = ignoreCase ? outputPath.toLowerCase() : outputPath;
      const sameOutputAs = outputsSoFar.get(outputKey);
      outputsSoFar.set(outputKey, sameOutputAs ?? file.relativePath);
      try {
        if (sameOutputAs) {
          result.failed.push({ file: file.relativePath, message: `Same output file as ${sameOutputAs}`, sameOutputAs });
        } else if (file.externalMips && !file.externalMips[0]) {
          const missingFile = externalMipName(path.basename(file.path), 0);
          result.failed.push({ file: file.relativePath, message: `${missingFile} not found`, missingFile });
        } else if (!options.overwrite && (await this.outputExists(outputPath, options.target, options.blpVersion))) {
          result.skipped++;
        } else {
          // Only the full-size level is exported, so only `.b00` is needed.
          const externalMips = file.externalMips && [await this.readFile(file.externalMips[0] as string)];
          const output = this.convert(await this.readFile(file.path), file.path, options, externalMips);
          // The check above sees only the `.blp` and `.b00`; the other mip files are known once encoded.
          if (
            !options.overwrite &&
            output.externalMips.length &&
            (await this.existingFiles(outputPath, output.externalMips.length)).length
          ) {
            result.skipped++;
          } else {
            await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
            await this.writeFiles(outputPath, output.blp, output.externalMips);
            result.converted++;
            if (file.powerOfTwo === false) {
              result.warned.push(file.relativePath);
            }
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
