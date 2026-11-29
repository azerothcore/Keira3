import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { firstValueFrom } from 'rxjs';
import type { RgbaImage } from '@helias32/blp-ts';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';
import { BlpBatchModalComponent } from './blp-batch-modal/blp-batch-modal.component';
import { BlpCodecService } from './blp-codec.service';
import {
  BLP_VERSIONS,
  BlpFiles,
  BlpOutputEncoding,
  BlpOutputVersion,
  BlpVersionOption,
  DEFAULT_BLP_VERSION,
  DEFAULT_JPEG_QUALITY,
  ExternalMips,
  ImageSize,
  LoadedBlp,
  LoadedFile,
  LoadedImage,
} from './blp-converter.model';
import { BlpVersionSelectComponent } from './blp-version-select/blp-version-select.component';
import {
  BlpConverterService,
  externalMipName,
  isBlp,
  matchExternalMips,
  mimeOf,
  outputFileName,
  qualityFromInput,
  targetExtension,
  withExtension,
} from './blp-converter.service';

export const ZOOM_LEVELS = [1, 2, 4] as const;

/** BLP0 mip files (`.b00`…`.b15`) can be picked together with their `.blp`. */
const ACCEPTED_EXTENSIONS = ['.blp', ...Array.from({ length: 16 }, (_, level) => externalMipName('', level)), '.png', '.jpg', '.jpeg'].join(
  ',',
);

@Component({
  selector: 'keira-blp-converter',
  templateUrl: './blp-converter.component.html',
  styleUrl: './blp-converter.component.scss',
  imports: [TranslatePipe, BlpVersionSelectComponent],
})
export class BlpConverterComponent implements OnDestroy {
  private readonly converter = inject(BlpConverterService);
  private readonly codec = inject(BlpCodecService);
  private readonly modalService = inject(BsModalService);
  private readonly toastrService = inject(ToastrService);
  private readonly translateService = inject(TranslateService);

  protected readonly ZOOM_LEVELS = ZOOM_LEVELS;
  protected readonly ACCEPTED_EXTENSIONS = ACCEPTED_EXTENSIONS;
  protected readonly isElectron = this.converter.isElectron();

  protected readonly dragOver = signal(false);
  protected readonly error = signal('');
  protected readonly warning = signal('');
  protected readonly info = signal('');
  protected readonly scanning = signal(false);
  protected readonly scanCount = signal(0);
  protected readonly saving = signal(false);

  protected readonly blp = signal<LoadedBlp | undefined>(undefined);
  protected readonly image = signal<LoadedImage | undefined>(undefined);
  protected readonly previewUrl = signal('');
  protected readonly mipLevel = signal(0);
  protected readonly zoom = signal<number>(1);
  protected readonly jpegQuality = signal(DEFAULT_JPEG_QUALITY);
  protected readonly blpVersion = signal<BlpOutputVersion>(DEFAULT_BLP_VERSION);
  protected readonly blpEncoding = signal<BlpOutputEncoding>('palette');
  protected readonly encodings = computed(
    () => (BLP_VERSIONS.find((option) => option.version === this.blpVersion()) as BlpVersionOption).encodings,
  );
  /** Name of the file a single conversion writes (or downloads); its extension is fixed on save. */
  protected readonly outputName = signal('');
  protected readonly outputNameValid = computed(() => outputFileName(this.outputName(), '.blp') !== undefined);

  protected readonly mip = computed(() => this.blp()?.image.mipmaps[this.mipLevel()]);

  /** Bumped by each new file or folder selection, so that an older load still running does not publish its result. */
  private request = 0;

  ngOnDestroy(): void {
    this.request++;
    this.setPreview('');
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  protected async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragOver.set(false);
    const files = Array.from(event.dataTransfer?.files ?? []);
    const file = files[0];
    if (!file) {
      return;
    }
    const path = this.converter.getPath(file);
    // A path that cannot be inspected falls through to loadFiles(), which reports that it cannot be read.
    if (path && (await this.converter.isDirectory(path).catch(() => false))) {
      await this.openFolder(path);
    } else if (event.dataTransfer?.items[0]?.webkitGetAsEntry()?.isDirectory) {
      this.reset();
      this.info.set(this.translateService.instant('BLP_CONVERTER.FOLDER_DESKTOP_ONLY'));
    } else {
      await this.loadFiles(files);
    }
  }

  protected async onFilePicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length) {
      await this.loadFiles(files);
    }
  }

  /** `<input webkitdirectory>` lists the files inside the folder; the folder path is derived from the first one. */
  protected async onFolderPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      this.reset();
      this.info.set(this.translateService.instant('BLP_CONVERTER.NO_FILES_PICKED'));
    } else {
      const filePath = this.converter.getPath(file);
      const relative = file.webkitRelativePath;
      const folderName = relative.split('/')[0];
      await this.openFolder(filePath.slice(0, filePath.length - relative.length + folderName.length));
    }
  }

  /** Opens the first BLP or image among `files`; the other files can be the `.bNN` mip files of a BLP0. */
  private async loadFiles(files: File[]): Promise<void> {
    const request = this.reset();
    const file = files.find((candidate) => isBlp(candidate.name) || mimeOf(candidate.name)) ?? files[0];
    const mime = mimeOf(file.name);
    if (!isBlp(file.name) && !mime) {
      this.error.set(this.translateService.instant('BLP_CONVERTER.UNSUPPORTED_FILE', { name: file.name }));
      return;
    }
    try {
      const loaded: LoadedFile = {
        name: file.name,
        sourcePath: this.converter.getPath(file),
        bytes: new Uint8Array(await file.arrayBuffer()),
      };
      if (request !== this.request) {
        return;
      }
      if (mime) {
        const { width, height } = this.codec.decodeImage(loaded.bytes, mime);
        this.image.set({ ...loaded, mime, width, height, powerOfTwo: this.codec.isPowerOfTwo(width, height) });
        this.outputName.set(withExtension(file.name, '.blp'));
        this.setPreview(URL.createObjectURL(new Blob([loaded.bytes as Uint8Array<ArrayBuffer>], { type: mime })));
      } else {
        await this.loadBlp(loaded, files, request);
      }
    } catch (error) {
      if (request === this.request) {
        this.error.set(
          this.translateService.instant('BLP_CONVERTER.LOAD_ERROR', { name: file.name, error: this.codec.errorMessage(error) }),
        );
      }
    }
  }

  private async loadBlp(loaded: LoadedFile, files: File[], request: number): Promise<void> {
    const info = this.codec.readInfo(loaded.bytes);
    let externalMips: ExternalMips | undefined;
    if (info.version === 0) {
      externalMips = await this.readExternalMips(loaded, files, info.mipCount);
      if (request !== this.request) {
        return;
      }
      if (!externalMips[0]) {
        const key = loaded.sourcePath ? 'BLP_CONVERTER.BLP0_MISSING_FIRST_MIP' : 'BLP_CONVERTER.BLP0_MISSING_FIRST_MIP_WEB';
        this.error.set(this.translateService.instant(key, { name: loaded.name, file: externalMipName(loaded.name, 0) }));
        return;
      }
      const missing = externalMips.flatMap((mip, level) => (mip ? [] : [externalMipName(loaded.name, level)]));
      if (missing.length) {
        this.warning.set(this.translateService.instant('BLP_CONVERTER.BLP0_MISSING_MIPS', { files: missing.join(', ') }));
      }
    }
    this.blp.set({ ...loaded, externalMips, image: this.codec.decode(loaded.bytes, externalMips) });
    this.outputName.set(withExtension(loaded.name, '.png'));
    this.selectMip(0);
  }

  /** Takes the `.bNN` files picked or dropped with the BLP0, then looks for the others next to it on disk. */
  private async readExternalMips(loaded: LoadedFile, files: File[], mipCount: number): Promise<ExternalMips> {
    const picked = matchExternalMips(loaded.name, mipCount, files, (file) => file.name).found;
    const mips: ExternalMips = await Promise.all(picked.map(async (file) => file && new Uint8Array(await file.arrayBuffer())));
    if (!loaded.sourcePath || mips.every(Boolean)) {
      return mips;
    }
    const onDisk = await this.converter.readExternalMips(loaded.sourcePath, mipCount);
    return mips.map((mip, level) => mip ?? onDisk.mips[level]);
  }

  private async openFolder(folder: string): Promise<void> {
    const request = this.reset();
    if (this.converter.isRootFolder(folder)) {
      this.error.set(this.translateService.instant('BLP_CONVERTER.ROOT_FOLDER', { folder }));
      return;
    }
    this.scanning.set(true);
    this.scanCount.set(0);
    try {
      const scan = await this.converter.scanFolder(folder, (count) => {
        if (request === this.request) {
          this.scanCount.set(count);
        }
      });
      if (request !== this.request) {
        return;
      }
      if (scan.blpFiles.length + scan.imageFiles.length === 0) {
        this.info.set(this.translateService.instant('BLP_CONVERTER.NO_FILES', { folder }));
      } else {
        this.modalService.show(BlpBatchModalComponent, {
          initialState: { scan },
          class: 'modal-lg',
          ignoreBackdropClick: true,
          keyboard: false,
        });
      }
    } catch (error) {
      if (request === this.request) {
        this.error.set(this.translateService.instant('BLP_CONVERTER.LOAD_ERROR', { name: folder, error: this.codec.errorMessage(error) }));
      }
    } finally {
      if (request === this.request) {
        this.scanning.set(false);
      }
    }
  }

  protected mipSize(level: number): ImageSize {
    const { width, height } = (this.blp() as LoadedBlp).image;
    return { width: Math.max(1, width >> level), height: Math.max(1, height >> level) };
  }

  protected selectMip(level: number): void {
    const blp = this.blp() as LoadedBlp;
    this.mipLevel.set(level);
    const png = this.codec.encodePng(blp.image.mipmaps[level] as RgbaImage);
    this.setPreview(URL.createObjectURL(new Blob([png as Uint8Array<ArrayBuffer>], { type: 'image/png' })));
  }

  protected onMipChange(event: Event): void {
    this.selectMip(Number((event.target as HTMLSelectElement).value));
  }

  protected onQualityChange(event: Event): void {
    this.jpegQuality.set(qualityFromInput(event));
  }

  protected onNameInput(event: Event): void {
    this.outputName.set((event.target as HTMLInputElement).value);
  }

  /** Keeps the encoding when the new version can write it, else falls back to the version's default. */
  protected onVersionChange(version: BlpOutputVersion): void {
    this.blpVersion.set(version);
    if (!this.encodings().includes(this.blpEncoding())) {
      this.blpEncoding.set(this.encodings()[0]);
    }
  }

  protected onEncodingChange(event: Event): void {
    this.blpEncoding.set((event.target as HTMLSelectElement).value as BlpOutputEncoding);
  }

  protected async exportBlp(target: 'png' | 'jpeg'): Promise<void> {
    const blp = this.blp() as LoadedBlp;
    await this.save(blp, targetExtension(target), `image/${target}`, () => ({
      blp:
        target === 'png'
          ? this.codec.toPng(blp.bytes, blp.externalMips)
          : this.codec.toJpeg(blp.bytes, this.jpegQuality(), blp.externalMips),
      externalMips: [],
    }));
  }

  protected async saveAsBlp(): Promise<void> {
    const image = this.image() as LoadedImage;
    await this.save(image, '.blp', 'application/octet-stream', () =>
      this.codec.imageToBlp(image.bytes, image.mime, this.blpVersion(), this.blpEncoding()),
    );
  }

  /**
   * Writes the file named in the name field next to the source file, or downloads it when the source
   * has no path (web build). BLP0 mip files follow the chosen name.
   */
  private async save(source: LoadedFile, extension: string, mime: string, convert: () => BlpFiles): Promise<void> {
    const fileName = outputFileName(this.outputName(), extension) as string;
    this.outputName.set(fileName);
    this.saving.set(true);
    try {
      const { blp: bytes, externalMips } = convert();
      if (!source.sourcePath) {
        this.converter.download(fileName, bytes, mime);
        externalMips.forEach((mip, level) => this.converter.download(externalMipName(fileName, level), mip, 'application/octet-stream'));
        return;
      }
      const path = this.converter.siblingPath(source.sourcePath, fileName);
      const existing = await this.converter.existingFiles(path, externalMips.length);
      if (existing.length && !(await this.confirmOverwrite(existing))) {
        return;
      }
      await this.converter.writeFiles(path, bytes, externalMips);
      this.toastrService.success(
        externalMips.length
          ? this.translateService.instant('BLP_CONVERTER.SAVED_BLP0', { path, count: externalMips.length })
          : this.translateService.instant('BLP_CONVERTER.SAVED', { path }),
      );
    } catch (error) {
      this.toastrService.error(this.translateService.instant('BLP_CONVERTER.SAVE_ERROR', { error: this.codec.errorMessage(error) }));
    } finally {
      this.saving.set(false);
    }
  }

  private confirmOverwrite(paths: string[]): Promise<boolean> {
    const modalRef = this.modalService.show(ModalConfirmComponent, {
      initialState: {
        title: this.translateService.instant('BLP_CONVERTER.OVERWRITE_TITLE'),
        content:
          paths.length === 1
            ? this.translateService.instant('BLP_CONVERTER.OVERWRITE_CONTENT', { path: paths[0] })
            : this.translateService.instant('BLP_CONVERTER.OVERWRITE_CONTENT_MANY', {
                folder: paths[0].slice(0, Math.max(paths[0].lastIndexOf('/'), paths[0].lastIndexOf('\\'))),
                names: paths.map((path) => path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1)).join(', '),
              }),
      },
      // Only Yes, No and × settle the answer: a backdrop click or Esc would close the modal without one.
      ignoreBackdropClick: true,
      keyboard: false,
    });
    return firstValueFrom((modalRef.content as ModalConfirmComponent).onClose);
  }

  /** Clears the screen for a new selection and returns its request number. */
  private reset(): number {
    this.error.set('');
    this.warning.set('');
    this.info.set('');
    this.scanning.set(false);
    this.blp.set(undefined);
    this.image.set(undefined);
    this.mipLevel.set(0);
    this.setPreview('');
    return ++this.request;
  }

  private setPreview(url: string): void {
    const previous = this.previewUrl();
    if (previous) {
      URL.revokeObjectURL(previous);
    }
    this.previewUrl.set(url);
  }
}
