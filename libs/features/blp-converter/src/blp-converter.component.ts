import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { firstValueFrom } from 'rxjs';
import type { BlpImage } from 'blp-ts';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';
import { BlpBatchModalComponent } from './blp-batch-modal/blp-batch-modal.component';
import { BlpCodecService } from './blp-codec.service';
import { BLP_OUTPUT_ENCODINGS, BlpOutputEncoding, DEFAULT_JPEG_QUALITY, ImageMime } from './blp-converter.model';
import { BlpConverterService, isBlp, qualityFromInput, mimeOf, targetExtension, withExtension } from './blp-converter.service';

interface LoadedFile {
  name: string;
  /** '' when the file has no path on disk: the export is then downloaded. */
  sourcePath: string;
  bytes: Uint8Array;
}

interface LoadedBlp extends LoadedFile {
  image: BlpImage;
}

interface LoadedImage extends LoadedFile {
  mime: ImageMime;
  width: number;
  height: number;
  powerOfTwo: boolean;
}

export const ZOOM_LEVELS = [1, 2, 4] as const;

@Component({
  selector: 'keira-blp-converter',
  templateUrl: './blp-converter.component.html',
  styleUrl: './blp-converter.component.scss',
  imports: [TranslatePipe],
})
export class BlpConverterComponent implements OnDestroy {
  private readonly converter = inject(BlpConverterService);
  private readonly codec = inject(BlpCodecService);
  private readonly modalService = inject(BsModalService);
  private readonly toastrService = inject(ToastrService);
  private readonly translateService = inject(TranslateService);

  protected readonly ZOOM_LEVELS = ZOOM_LEVELS;
  protected readonly BLP_OUTPUT_ENCODINGS = BLP_OUTPUT_ENCODINGS;
  protected readonly isElectron = this.converter.isElectron();

  protected readonly dragOver = signal(false);
  protected readonly error = signal('');
  protected readonly info = signal('');
  protected readonly scanning = signal(false);
  protected readonly scanCount = signal(0);

  protected readonly blp = signal<LoadedBlp | undefined>(undefined);
  protected readonly image = signal<LoadedImage | undefined>(undefined);
  protected readonly previewUrl = signal('');
  protected readonly mipLevel = signal(0);
  protected readonly zoom = signal<number>(1);
  protected readonly jpegQuality = signal(DEFAULT_JPEG_QUALITY);
  protected readonly blpEncoding = signal<BlpOutputEncoding>('palette');

  protected readonly mip = computed(() => this.blp()?.image.mipmaps[this.mipLevel()]);

  ngOnDestroy(): void {
    this.setPreview('');
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  protected async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files[0];
    if (!file) {
      return;
    }
    const path = this.converter.getPath(file);
    if (path && (await this.converter.isDirectory(path))) {
      await this.openFolder(path);
    } else if (event.dataTransfer?.items[0]?.webkitGetAsEntry()?.isDirectory) {
      this.reset();
      this.info.set(this.translateService.instant('BLP_CONVERTER.FOLDER_DESKTOP_ONLY'));
    } else {
      await this.loadFile(file);
    }
  }

  protected async onFilePicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      await this.loadFile(file);
    }
  }

  /** `<input webkitdirectory>` lists the files inside the folder; the folder path is derived from the first one. */
  protected async onFolderPicked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      const filePath = this.converter.getPath(file);
      const relative = file.webkitRelativePath;
      const folderName = relative.split('/')[0];
      await this.openFolder(filePath.slice(0, filePath.length - relative.length + folderName.length));
    }
  }

  async loadFile(file: File): Promise<void> {
    this.reset();
    const mime = mimeOf(file.name);
    if (!isBlp(file.name) && !mime) {
      this.error.set(this.translateService.instant('BLP_CONVERTER.UNSUPPORTED_FILE', { name: file.name }));
      return;
    }
    const loaded: LoadedFile = {
      name: file.name,
      sourcePath: this.converter.getPath(file),
      bytes: new Uint8Array(await file.arrayBuffer()),
    };
    try {
      if (mime) {
        const { width, height } = this.codec.decodeImage(loaded.bytes, mime);
        this.image.set({ ...loaded, mime, width, height, powerOfTwo: this.codec.isPowerOfTwo(width, height) });
        this.setPreview(URL.createObjectURL(new Blob([loaded.bytes as Uint8Array<ArrayBuffer>], { type: mime })));
      } else {
        this.blp.set({ ...loaded, image: this.codec.decode(loaded.bytes) });
        this.selectMip(0);
      }
    } catch (error) {
      this.error.set(this.translateService.instant('BLP_CONVERTER.LOAD_ERROR', { name: file.name, error: this.codec.errorMessage(error) }));
    }
  }

  async openFolder(folder: string): Promise<void> {
    this.reset();
    this.scanning.set(true);
    this.scanCount.set(0);
    try {
      const scan = await this.converter.scanFolder(folder, (count) => this.scanCount.set(count));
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
      this.error.set(this.translateService.instant('BLP_CONVERTER.LOAD_ERROR', { name: folder, error: this.codec.errorMessage(error) }));
    } finally {
      this.scanning.set(false);
    }
  }

  protected selectMip(level: number): void {
    const blp = this.blp() as LoadedBlp;
    this.mipLevel.set(level);
    const png = this.codec.encodePng(blp.image.mipmaps[level]);
    this.setPreview(URL.createObjectURL(new Blob([png as Uint8Array<ArrayBuffer>], { type: 'image/png' })));
  }

  protected onMipChange(event: Event): void {
    this.selectMip(Number((event.target as HTMLSelectElement).value));
  }

  protected onQualityChange(event: Event): void {
    this.jpegQuality.set(qualityFromInput(event));
  }

  protected onEncodingChange(event: Event): void {
    this.blpEncoding.set((event.target as HTMLSelectElement).value as BlpOutputEncoding);
  }

  protected async exportBlp(target: 'png' | 'jpeg'): Promise<void> {
    const blp = this.blp() as LoadedBlp;
    await this.save(blp, targetExtension(target), `image/${target}`, () =>
      target === 'png' ? this.codec.toPng(blp.bytes) : this.codec.toJpeg(blp.bytes, this.jpegQuality()),
    );
  }

  protected async saveAsBlp(): Promise<void> {
    const image = this.image() as LoadedImage;
    await this.save(image, '.blp', 'application/octet-stream', () => this.codec.imageToBlp(image.bytes, image.mime, this.blpEncoding()));
  }

  /** Writes next to the source file, or downloads it when the file has no path (web build). */
  private async save(source: LoadedFile, extension: string, mime: string, convert: () => Uint8Array): Promise<void> {
    try {
      const bytes = convert();
      if (!source.sourcePath) {
        this.converter.download(withExtension(source.name, extension), bytes, mime);
        return;
      }
      const path = this.converter.siblingPath(source.sourcePath, extension);
      if ((await this.converter.exists(path)) && !(await this.confirmOverwrite(path))) {
        return;
      }
      await this.converter.writeFile(path, bytes);
      this.toastrService.success(this.translateService.instant('BLP_CONVERTER.SAVED', { path }));
    } catch (error) {
      this.toastrService.error(this.translateService.instant('BLP_CONVERTER.SAVE_ERROR', { error: this.codec.errorMessage(error) }));
    }
  }

  private confirmOverwrite(path: string): Promise<boolean> {
    const modalRef = this.modalService.show(ModalConfirmComponent, {
      initialState: {
        title: this.translateService.instant('BLP_CONVERTER.OVERWRITE_TITLE'),
        content: this.translateService.instant('BLP_CONVERTER.OVERWRITE_CONTENT', { path }),
      },
    });
    return firstValueFrom((modalRef.content as ModalConfirmComponent).onClose);
  }

  private reset(): void {
    this.error.set('');
    this.info.set('');
    this.blp.set(undefined);
    this.image.set(undefined);
    this.mipLevel.set(0);
    this.setPreview('');
  }

  private setPreview(url: string): void {
    const previous = this.previewUrl();
    if (previous) {
      URL.revokeObjectURL(previous);
    }
    this.previewUrl.set(url);
  }
}
