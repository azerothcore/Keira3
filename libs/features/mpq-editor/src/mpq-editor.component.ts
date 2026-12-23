import { Component, computed, ElementRef, inject, OnDestroy, signal, viewChild } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BsModalService } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { firstValueFrom } from 'rxjs';
import { blpToPng, readBlpInfo } from '@helias32/blp-ts';
import { ModalConfirmComponent } from '@keira/shared/base-editor-components';
import {
  AUDIO_TYPES,
  DEFAULT_PREVIEW_RATIO,
  MAX_PREVIEW_BYTES,
  MAX_PREVIEW_CHARS,
  MAX_PREVIEW_RATIO,
  MIN_PREVIEW_RATIO,
  MPQ_FILTERS,
  MPQ_OPEN_FILTERS,
  MpqPreview,
} from './mpq-editor.model';
import { MpqDialogService } from './mpq-dialog.service';
import { MpqEditorService } from './mpq-editor.service';
import {
  buildTree,
  extension,
  fileName,
  filterFiles,
  findFolder,
  folderFiles,
  isClientArchive,
  previewKind,
  treeRows,
} from './mpq-editor.utils';
import { MpqFileListComponent } from './mpq-file-list/mpq-file-list.component';
import { MpqMergeModalComponent } from './mpq-merge-modal/mpq-merge-modal.component';
import { MpqPromptModalComponent } from './mpq-prompt-modal/mpq-prompt-modal.component';
import { MpqTreeComponent } from './mpq-tree/mpq-tree.component';
import { MpqAddEntry, MpqArchiveInfo, MpqFileEntry, normalizeArchiveName } from './worker/mpq-protocol';

/** Names listed in a confirmation before "and N more". */
const LISTED_NAMES = 5;

@Component({
  selector: 'keira-mpq-editor',
  templateUrl: './mpq-editor.component.html',
  styleUrl: './mpq-editor.component.scss',
  imports: [TranslatePipe, MpqFileListComponent, MpqTreeComponent],
})
export class MpqEditorComponent implements OnDestroy {
  protected readonly service = inject(MpqEditorService);
  private readonly dialog = inject(MpqDialogService);
  private readonly modalService = inject(BsModalService);
  private readonly toastrService = inject(ToastrService);
  private readonly translateService = inject(TranslateService);

  protected readonly isElectron = this.service.isElectron();
  protected readonly archive = this.service.archive;
  protected readonly busy = this.service.busy;
  protected readonly unavailable = this.service.unavailable;
  /** The toolbar is off during an operation, and for good when StormLib cannot load. */
  protected readonly locked = computed(() => !!this.busy() || !!this.unavailable());
  protected readonly fileName = fileName;

  // The computed signals below are read only while an archive is open (inside the template's `@if (archive())`).
  protected readonly tree = computed(() => {
    const archive = this.archive() as MpqArchiveInfo;
    return buildTree(archive.files, fileName(archive.path));
  });
  /** Lowercase paths of the expanded folders; the root always is. */
  protected readonly expanded = signal<ReadonlySet<string>>(new Set(['']));
  protected readonly treeRows = computed(() => treeRows(this.tree(), this.expanded()));
  protected readonly currentPath = signal('');
  /** Back to the root when the open folder is gone (its last file removed or renamed). */
  protected readonly currentFolder = computed(() => findFolder(this.tree(), this.currentPath()) ?? this.tree());
  protected readonly query = signal('');
  protected readonly searching = computed(() => this.query().trim() !== '');
  protected readonly listedFiles = computed(() =>
    this.searching() ? filterFiles(this.files(), this.query()) : this.currentFolder().files,
  );
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly focused = signal<string | undefined>(undefined);
  /** What the action buttons act on: the checked files, else the focused one. */
  protected readonly targets = computed(() => {
    const selected = [...this.selected()];
    const focused = this.focused();
    return selected.length ? selected : focused ? [focused] : [];
  });
  /** Undefined also when the focused file has no preview: the folder tree then keeps the whole side column. */
  protected readonly preview = signal<MpqPreview | undefined>(undefined);
  /** Share of the side column the preview panel takes; the splitter above it changes it. */
  protected readonly previewRatio = signal(DEFAULT_PREVIEW_RATIO);
  private readonly sideColumn = viewChild<ElementRef<HTMLElement>>('sideColumn');
  protected readonly percent = computed(() => {
    const progress = this.busy()?.progress;
    return progress?.total ? Math.round((progress.done / progress.total) * 100) : 0;
  });

  /** Bumped by each focus change, so that a preview still loading does not replace a newer one. */
  private previewRequest = 0;

  constructor() {
    if (this.isElectron) {
      void this.service.checkAvailable();
    }
  }

  ngOnDestroy(): void {
    // A preview still loading would otherwise create an object URL that nothing revokes.
    this.previewRequest++;
    this.setPreview(undefined);
  }

  protected async openArchive(writable: boolean): Promise<void> {
    const [path] = await this.dialog.open({
      title: this.translate(writable ? 'MPQ_EDITOR.OPEN_WRITABLE' : 'MPQ_EDITOR.OPEN'),
      filters: MPQ_OPEN_FILTERS,
      properties: ['openFile'],
    });
    if (!path) {
      return;
    }
    if (writable) {
      const content = isClientArchive(path) ? 'MPQ_EDITOR.WRITE_WARNING_CLIENT' : 'MPQ_EDITOR.WRITE_WARNING';
      if (!(await this.confirm('MPQ_EDITOR.WRITE_WARNING_TITLE', this.translate(content, { name: fileName(path) })))) {
        return;
      }
    }
    await this.attempt(
      'MPQ_EDITOR.FAILED.OPEN',
      () => this.service.open(path, writable),
      () => this.resetView(),
    );
  }

  protected async newPatch(): Promise<void> {
    const path = await this.dialog.save({
      title: this.translate('MPQ_EDITOR.NEW_PATCH'),
      defaultPath: 'patch-4.MPQ',
      filters: MPQ_FILTERS,
    });
    if (path) {
      await this.attempt(
        'MPQ_EDITOR.FAILED.CREATE',
        () => this.service.create(path),
        () => {
          this.resetView();
          this.toastrService.success(this.translate('MPQ_EDITOR.CREATED', { path }));
        },
      );
    }
  }

  protected async closeArchive(): Promise<void> {
    await this.attempt('MPQ_EDITOR.FAILED.CLOSE', () => this.service.close());
    this.resetView();
  }

  protected openMerge(): void {
    const modalRef = this.modalService.show(MpqMergeModalComponent, { class: 'modal-xl', ignoreBackdropClick: true, keyboard: false });
    (modalRef.content as MpqMergeModalComponent).onMerged.subscribe((path) =>
      this.attempt(
        'MPQ_EDITOR.FAILED.OPEN',
        () => this.service.open(path, false),
        () => this.resetView(),
      ),
    );
  }

  protected async loadListFile(): Promise<void> {
    const [path] = await this.dialog.open({ title: this.translate('MPQ_EDITOR.LOAD_LISTFILE'), properties: ['openFile'] });
    if (path) {
      await this.attempt('MPQ_EDITOR.FAILED.LISTFILE', () => this.service.addListFile(path));
    }
  }

  /** Lists the folder (`Interface\Icons\`, '' for the root) and expands it with its parents. */
  protected openFolder(path: string): void {
    this.query.set('');
    this.currentPath.set(path);
    const parents = path.split('\\').map((_, i, parts) => parts.slice(0, i).join('\\') + (i ? '\\' : ''));
    this.expanded.update((expanded) => new Set([...expanded, ...parents.map((parent) => parent.toLowerCase())]));
  }

  protected toggleFolder(path: string): void {
    const key = path.toLowerCase();
    this.expanded.update((expanded) => {
      const next = new Set(expanded);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected toggle(name: string): void {
    this.selected.update((selected) => {
      const next = new Set(selected);
      if (!next.delete(name)) {
        next.add(name);
      }
      return next;
    });
  }

  protected toggleAll(checked: boolean): void {
    const names = this.listedFiles().map((file) => file.name);
    this.selected.update((selected) => {
      const next = new Set(selected);
      names.forEach((name) => (checked ? next.add(name) : next.delete(name)));
      return next;
    });
  }

  protected clearSelection(): void {
    this.selected.set(new Set());
  }

  protected async focus(file: MpqFileEntry): Promise<void> {
    this.focused.set(file.name);
    const request = ++this.previewRequest;
    const kind = previewKind(file.name);
    if (!kind || file.size > MAX_PREVIEW_BYTES) {
      this.setPreview(kind && { kind: 'too-big', name: file.name });
      return;
    }
    let preview: MpqPreview;
    try {
      const bytes = await this.service.read(file.name);
      preview =
        kind === 'blp'
          ? this.blpPreview(file.name, bytes)
          : kind === 'audio'
            ? this.audioPreview(file.name, bytes)
            : this.textPreview(file.name, bytes);
    } catch (error) {
      preview = { kind: 'error', name: file.name, message: this.errorText(error) };
    }
    if (request === this.previewRequest) {
      this.setPreview(preview);
    } else {
      this.revoke(preview);
    }
  }

  /** Drags the splitter between the folder tree and the preview panel. */
  protected startResize(event: MouseEvent): void {
    event.preventDefault();
    const column = (this.sideColumn() as ElementRef<HTMLElement>).nativeElement.getBoundingClientRect();
    const move = ({ clientY }: MouseEvent): void =>
      this.previewRatio.set(Math.min(MAX_PREVIEW_RATIO, Math.max(MIN_PREVIEW_RATIO, (column.bottom - clientY) / column.height)));
    const stop = (): void => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', stop);
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', stop);
  }

  private textPreview(name: string, bytes: Uint8Array): MpqPreview {
    const text = new TextDecoder().decode(bytes.subarray(0, MAX_PREVIEW_CHARS));
    return { kind: 'text', name, text, truncated: bytes.length > MAX_PREVIEW_CHARS };
  }

  private blpPreview(name: string, bytes: Uint8Array): MpqPreview {
    const { width, height } = readBlpInfo(bytes);
    const url = URL.createObjectURL(new Blob([blpToPng(bytes) as Uint8Array<ArrayBuffer>], { type: 'image/png' }));
    return { kind: 'image', name, url, width, height };
  }

  private audioPreview(name: string, bytes: Uint8Array): MpqPreview {
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: AUDIO_TYPES[extension(name)] }));
    return { kind: 'audio', name, url };
  }

  private setPreview(preview: MpqPreview | undefined): void {
    this.revoke(this.preview());
    this.preview.set(preview);
  }

  private revoke(preview: MpqPreview | undefined): void {
    if (preview && 'url' in preview) {
      URL.revokeObjectURL(preview.url);
    }
  }

  protected async extract(names: string[]): Promise<void> {
    const [destination] = await this.dialog.open({
      title: this.translate('MPQ_EDITOR.EXTRACT_TO'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (!destination) {
      return;
    }
    await this.attempt(
      'MPQ_EDITOR.FAILED.EXTRACT',
      async () => {
        const existing = await this.service.existing(names, destination);
        const content = this.translate('MPQ_EDITOR.OVERWRITE_CONTENT', {
          count: existing.length,
          destination,
          names: this.listNames(existing),
        });
        if (existing.length && !(await this.confirm('MPQ_EDITOR.OVERWRITE_TITLE', content))) {
          return undefined;
        }
        return this.service.extract(names, destination);
      },
      (result) => {
        if (!result) {
          return;
        }
        const { extracted, failed, cancelled } = result;
        const params = { count: extracted, total: names.length, destination };
        if (cancelled) {
          this.toastrService.info(this.translate('MPQ_EDITOR.EXTRACT_CANCELLED', params));
        } else if (failed.length) {
          this.toastrService.warning(this.translate('MPQ_EDITOR.EXTRACT_PARTIAL', { ...params, names: this.listNames(failed) }));
        } else {
          this.toastrService.success(this.translate('MPQ_EDITOR.EXTRACTED', params));
        }
      },
    );
  }

  /** The open folder with its subfolders, or every search result. */
  protected listedForExtraction(): string[] {
    const files = this.searching() ? this.listedFiles() : folderFiles(this.currentFolder());
    return files.map((file) => file.name);
  }

  protected async addFiles(): Promise<void> {
    const paths = await this.dialog.open({ title: this.translate('MPQ_EDITOR.ADD_FILES'), properties: ['openFile', 'multiSelections'] });
    if (!paths.length) {
      return;
    }
    const folder = await this.askFolder('MPQ_EDITOR.ADD_FILES', this.currentFolder().path, fileName(paths[0]));
    if (folder !== undefined) {
      await this.addEntries(
        paths.map((source) => ({ source, name: this.join(folder, fileName(source)) })),
        folder,
      );
    }
  }

  protected async addFolder(): Promise<void> {
    const [path] = await this.dialog.open({ title: this.translate('MPQ_EDITOR.ADD_FOLDER'), properties: ['openDirectory'] });
    if (!path) {
      return;
    }
    const folder = await this.askFolder('MPQ_EDITOR.ADD_FOLDER', this.currentFolder().path + fileName(path), 'Spell.dbc');
    if (folder === undefined) {
      return;
    }
    await this.attempt('MPQ_EDITOR.FAILED.ADD', async () => {
      const files = await this.service.scanFolder(path);
      if (!files.length) {
        this.toastrService.info(this.translate('MPQ_EDITOR.FOLDER_EMPTY', { path }));
        return;
      }
      await this.addEntries(
        files.map((file) => ({ source: file.source, name: this.join(folder, file.name) })),
        folder,
      );
    });
  }

  /** Asks which archive folder to add into, showing the in-archive path one of the files will get. */
  private askFolder(title: string, value: string, example: string): Promise<string | undefined> {
    return this.prompt({
      title: this.translate(title),
      label: this.translate('MPQ_EDITOR.TARGET_FOLDER'),
      hint: this.translate('MPQ_EDITOR.TARGET_FOLDER_HINT', { example: this.join('DBFilesClient', example) }),
      value: normalizeArchiveName(value),
      allowEmpty: true,
    });
  }

  private join(folder: string, name: string): string {
    return normalizeArchiveName(`${folder}\\${name}`);
  }

  /** Adds the files, then opens `folder`, where they went. */
  private async addEntries(entries: MpqAddEntry[], folder: string): Promise<void> {
    const existing = new Set(this.files().map((file) => file.name.toLowerCase()));
    const replaced = entries.filter((entry) => existing.has(entry.name.toLowerCase())).map((entry) => entry.name);
    if (
      replaced.length &&
      !(await this.confirm(
        'MPQ_EDITOR.REPLACE_TITLE',
        this.translate('MPQ_EDITOR.REPLACE_CONTENT', { count: replaced.length, names: this.listNames(replaced) }),
      ))
    ) {
      return;
    }
    await this.attempt(
      'MPQ_EDITOR.FAILED.ADD',
      () => this.service.add(entries),
      ({ added, cancelled }) => {
        this.pruneSelection();
        this.reloadPreview(replaced);
        const path = normalizeArchiveName(folder);
        this.openFolder(path && `${path}\\`);
        const key = cancelled ? 'MPQ_EDITOR.ADD_CANCELLED' : 'MPQ_EDITOR.ADDED';
        this.toastrService[cancelled ? 'info' : 'success'](this.translate(key, { count: added, total: entries.length }));
      },
    );
  }

  protected async rename(): Promise<void> {
    const from = this.focused() as string;
    const to = await this.prompt({
      title: this.translate('MPQ_EDITOR.RENAME'),
      label: this.translate('MPQ_EDITOR.NEW_NAME'),
      hint: '',
      value: from,
    });
    if (to === undefined || normalizeArchiveName(to) === from) {
      return;
    }
    await this.attempt(
      'MPQ_EDITOR.FAILED.RENAME',
      () => this.service.rename(from, to),
      () => {
        this.pruneSelection();
        this.focused.set(normalizeArchiveName(to));
      },
    );
  }

  protected async remove(): Promise<void> {
    const names = this.targets();
    const content = this.translate('MPQ_EDITOR.REMOVE_CONTENT', { count: names.length, names: this.listNames(names) });
    if (await this.confirm('MPQ_EDITOR.REMOVE_TITLE', content)) {
      await this.attempt(
        'MPQ_EDITOR.FAILED.REMOVE',
        () => this.service.remove(names),
        () => {
          this.pruneSelection();
          this.toastrService.success(this.translate('MPQ_EDITOR.REMOVED', { count: names.length }));
        },
      );
    }
  }

  protected async compact(): Promise<void> {
    await this.attempt(
      'MPQ_EDITOR.FAILED.COMPACT',
      () => this.service.compact(),
      () => this.toastrService.success(this.translate('MPQ_EDITOR.COMPACTED')),
    );
  }

  /** Runs an operation; a failure shows a toast titled `failedKey` instead of reaching `onSuccess`. */
  private async attempt<T>(failedKey: string, operation: () => Promise<T>, onSuccess?: (result: T) => void): Promise<void> {
    let result: T;
    try {
      result = await operation();
    } catch (error) {
      this.toastrService.error(this.errorText(error), this.translate(failedKey));
      return;
    }
    onSuccess?.(result);
  }

  private files(): MpqFileEntry[] {
    return (this.archive() as MpqArchiveInfo).files;
  }

  private errorText(error: unknown): string {
    return this.service.errorMessage(error);
  }

  /** Forgets checked and focused files the archive no longer has. */
  private pruneSelection(): void {
    const names = new Set(this.files().map((file) => file.name));
    this.selected.update((selected) => new Set([...selected].filter((name) => names.has(name))));
    const focused = this.focused();
    if (focused && !names.has(focused)) {
      this.focused.set(undefined);
      this.setPreview(undefined);
    }
  }

  /** Shows the new content of the focused file when it is one of `names`. */
  private reloadPreview(names: string[]): void {
    const focused = this.focused()?.toLowerCase();
    const file = this.files().find((candidate) => candidate.name.toLowerCase() === focused);
    if (file && names.some((name) => name.toLowerCase() === focused)) {
      this.focus(file);
    }
  }

  private resetView(): void {
    this.query.set('');
    this.currentPath.set('');
    this.expanded.set(new Set(['']));
    this.selected.set(new Set());
    this.focused.set(undefined);
    this.setPreview(undefined);
  }

  private listNames(names: string[]): string {
    const listed = names.slice(0, LISTED_NAMES).join(', ');
    return names.length > LISTED_NAMES
      ? this.translate('MPQ_EDITOR.AND_MORE', { names: listed, count: names.length - LISTED_NAMES })
      : listed;
  }

  private translate(key: string, params?: Record<string, unknown>): string {
    return this.translateService.instant(key, params);
  }

  private confirm(titleKey: string, content: string): Promise<boolean> {
    const modalRef = this.modalService.show(ModalConfirmComponent, {
      initialState: { title: this.translate(titleKey), content },
      // Only Yes, No and × settle the answer: a backdrop click or Esc would close the modal without one.
      ignoreBackdropClick: true,
      keyboard: false,
    });
    return firstValueFrom((modalRef.content as ModalConfirmComponent).onClose);
  }

  private prompt(initialState: Partial<MpqPromptModalComponent>): Promise<string | undefined> {
    const modalRef = this.modalService.show(MpqPromptModalComponent, { initialState, ignoreBackdropClick: true, keyboard: false });
    return firstValueFrom((modalRef.content as MpqPromptModalComponent).onClose);
  }
}
