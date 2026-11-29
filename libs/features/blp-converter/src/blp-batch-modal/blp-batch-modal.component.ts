import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import {
  BatchDirection,
  BatchProgress,
  BatchResult,
  BatchTarget,
  BLP_VERSIONS,
  BlpOutputEncoding,
  BlpOutputVersion,
  BlpVersionOption,
  DEFAULT_BLP_VERSION,
  DEFAULT_JPEG_QUALITY,
  FolderScan,
} from '../blp-converter.model';
import { BlpConverterService, qualityFromInput } from '../blp-converter.service';
import { BatchPhase } from './blp-batch-modal.model';
import { BlpVersionSelectComponent } from '../blp-version-select/blp-version-select.component';

@Component({
  selector: 'keira-blp-batch-modal',
  templateUrl: './blp-batch-modal.component.html',
  styleUrl: './blp-batch-modal.component.scss',
  imports: [TranslatePipe, BlpVersionSelectComponent],
})
export class BlpBatchModalComponent implements OnInit, OnDestroy {
  private readonly bsModalRef = inject(BsModalRef);
  private readonly converter = inject(BlpConverterService);

  /** Set through the modal's `initialState`. */
  scan!: FolderScan;

  protected readonly phase = signal<BatchPhase>('options');
  protected readonly direction = signal<BatchDirection | undefined>(undefined);
  protected readonly target = signal<BatchTarget>('png');
  protected readonly jpegQuality = signal(DEFAULT_JPEG_QUALITY);
  protected readonly blpVersion = signal<BlpOutputVersion>(DEFAULT_BLP_VERSION);
  protected readonly blpEncoding = signal<BlpOutputEncoding>('palette');
  protected readonly encodings = computed(
    () => (BLP_VERSIONS.find((option) => option.version === this.blpVersion()) as BlpVersionOption).encodings,
  );
  protected readonly overwrite = signal(false);
  /** Undefined while the output folder is being checked. */
  protected readonly existing = signal<number | undefined>(undefined);
  protected readonly progress = signal<BatchProgress>({ done: 0, total: 0, current: '' });
  protected readonly result = signal<BatchResult | undefined>(undefined);

  protected readonly files = computed(() => (this.direction() === 'image-to-blp' ? this.scan.imageFiles : this.scan.blpFiles));
  protected readonly totalMb = computed(() => (this.files().reduce((sum, file) => sum + file.size, 0) / 1024 / 1024).toFixed(1));
  protected readonly warnCount = computed(() => this.files().filter((file) => file.powerOfTwo === false).length);
  protected readonly missingMipsCount = computed(() => this.files().filter((file) => file.missingMips?.length).length);
  protected readonly outputFolder = computed(() => this.converter.outputFolder(this.scan.folder, this.target()));
  protected readonly percent = computed(() => {
    const { done, total } = this.progress();
    return total ? Math.round((done / total) * 100) : 0;
  });

  private abortController?: AbortController;
  private existingRequest = 0;

  ngOnInit(): void {
    if (!this.scan.imageFiles.length) {
      this.chooseDirection('blp-to-image');
    } else if (!this.scan.blpFiles.length) {
      this.chooseDirection('image-to-blp');
    }
  }

  ngOnDestroy(): void {
    this.abortController?.abort();
  }

  protected chooseDirection(direction: BatchDirection): void {
    this.direction.set(direction);
    this.setTarget(direction === 'blp-to-image' ? 'png' : 'blp');
  }

  protected setTarget(target: BatchTarget): void {
    this.target.set(target);
    void this.refreshExisting();
  }

  protected onQualityChange(event: Event): void {
    this.jpegQuality.set(qualityFromInput(event));
  }

  /** Keeps the encoding when the new version can write it, else falls back to the version's default. */
  protected onVersionChange(version: BlpOutputVersion): void {
    this.blpVersion.set(version);
    if (!this.encodings().includes(this.blpEncoding())) {
      this.blpEncoding.set(this.encodings()[0]);
    }
    void this.refreshExisting();
  }

  protected onEncodingChange(event: Event): void {
    this.blpEncoding.set((event.target as HTMLSelectElement).value as BlpOutputEncoding);
  }

  /** Also falls back to skip, so that a new target is never overwritten before its existing files are shown. */
  protected async refreshExisting(): Promise<void> {
    const request = ++this.existingRequest;
    this.existing.set(undefined);
    this.overwrite.set(false);
    const count = await this.converter.countExisting(this.scan.folder, this.files(), this.target(), this.blpVersion());
    if (request === this.existingRequest) {
      this.existing.set(count);
    }
  }

  async convert(): Promise<void> {
    this.phase.set('running');
    this.abortController = new AbortController();
    const result = await this.converter.runBatch(
      this.scan.folder,
      this.files(),
      {
        target: this.target(),
        jpegQuality: this.jpegQuality(),
        blpVersion: this.blpVersion(),
        blpEncoding: this.blpEncoding(),
        overwrite: this.overwrite(),
      },
      (progress) => this.progress.set(progress),
      this.abortController.signal,
    );
    this.result.set(result);
    this.phase.set('done');
  }

  /** Before the batch: closes the modal. While it runs: stops it after the current file. */
  protected cancel(): void {
    if (this.phase() === 'running') {
      this.abortController?.abort();
    } else {
      this.bsModalRef.hide();
    }
  }

  protected close(): void {
    this.bsModalRef.hide();
  }
}
