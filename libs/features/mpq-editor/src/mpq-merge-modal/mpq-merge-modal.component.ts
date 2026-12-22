import { Component, computed, inject, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { ToastrService } from 'ngx-toastr';
import { Subject } from 'rxjs';
import { MAX_CONFLICT_ROWS, MPQ_FILTERS, MPQ_OPEN_FILTERS } from '../mpq-editor.model';
import { MpqDialogService } from '../mpq-dialog.service';
import { MpqEditorService } from '../mpq-editor.service';
import { fileName } from '../mpq-editor.utils';
import { MpqMergePlan, planMerge } from '../worker/mpq-merge';
import { MpqMergeResult, MpqSource, MpqSourceKind } from '../worker/mpq-protocol';

/**
 * Combines MPQs and loose folders into a new MPQ. Sources are applied in order: a file in a later source replaces the
 * file with the same path in an earlier one. The conflicts can be previewed before merging.
 */
@Component({
  selector: 'keira-mpq-merge-modal',
  templateUrl: './mpq-merge-modal.component.html',
  styleUrl: './mpq-merge-modal.component.scss',
  imports: [TranslatePipe],
})
export class MpqMergeModalComponent {
  private readonly bsModalRef = inject(BsModalRef);
  private readonly dialog = inject(MpqDialogService);
  private readonly toastrService = inject(ToastrService);
  private readonly translateService = inject(TranslateService);
  protected readonly service = inject(MpqEditorService);

  /** Emits the path of the merged archive once written. */
  readonly onMerged = new Subject<string>();

  protected readonly MAX_CONFLICT_ROWS = MAX_CONFLICT_ROWS;
  protected readonly fileName = fileName;

  protected readonly sources = signal<MpqSource[]>([]);
  /** Computed for the current sources; cleared when they change. */
  protected readonly plan = signal<MpqMergePlan | undefined>(undefined);
  /** Read only while there is a plan. */
  protected readonly conflictRows = computed(() => (this.plan() as MpqMergePlan).conflicts.slice(0, MAX_CONFLICT_ROWS));
  protected readonly percent = computed(() => {
    const progress = this.service.busy()?.progress;
    return progress?.total ? Math.round((progress.done / progress.total) * 100) : 0;
  });

  protected async addMpqs(): Promise<void> {
    const paths = await this.dialog.open({
      title: this.translateService.instant('MPQ_EDITOR.MERGE.ADD_MPQ'),
      filters: MPQ_OPEN_FILTERS,
      properties: ['openFile', 'multiSelections'],
    });
    this.addSources('mpq', paths);
  }

  protected async addFolder(): Promise<void> {
    const paths = await this.dialog.open({
      title: this.translateService.instant('MPQ_EDITOR.MERGE.ADD_FOLDER'),
      properties: ['openDirectory'],
    });
    this.addSources('folder', paths);
  }

  private addSources(kind: MpqSourceKind, paths: string[]): void {
    if (paths.length) {
      this.setSources([...this.sources(), ...paths.map((path) => ({ kind, path }))]);
    }
  }

  protected move(index: number, offset: -1 | 1): void {
    const sources = [...this.sources()];
    [sources[index], sources[index + offset]] = [sources[index + offset], sources[index]];
    this.setSources(sources);
  }

  protected removeSource(index: number): void {
    this.setSources(this.sources().filter((_, i) => i !== index));
  }

  private setSources(sources: MpqSource[]): void {
    this.sources.set(sources);
    this.plan.set(undefined);
  }

  protected async checkConflicts(): Promise<void> {
    try {
      this.plan.set(planMerge(await this.service.listSources(this.sources())));
    } catch (error) {
      this.toastrService.error(this.service.errorMessage(error), this.translateService.instant('MPQ_EDITOR.MERGE.FAILED'));
    }
  }

  protected async merge(): Promise<void> {
    const output = await this.dialog.save({
      title: this.translateService.instant('MPQ_EDITOR.MERGE.SAVE_AS'),
      defaultPath: 'patch-4.MPQ',
      filters: MPQ_FILTERS,
    });
    if (!output) {
      return;
    }
    let result: MpqMergeResult;
    try {
      result = await this.service.merge(this.sources(), output);
    } catch (error) {
      this.toastrService.error(this.service.errorMessage(error), this.translateService.instant('MPQ_EDITOR.MERGE.FAILED'));
      return;
    }
    if (result.cancelled) {
      this.toastrService.info(this.translateService.instant('MPQ_EDITOR.MERGE.CANCELLED'));
      return;
    }
    this.toastrService.success(
      this.translateService.instant('MPQ_EDITOR.MERGE.DONE', { path: result.path, files: result.files, conflicts: result.conflicts }),
    );
    this.onMerged.next(result.path);
    this.close();
  }

  protected close(): void {
    this.onMerged.complete();
    this.bsModalRef.hide();
  }
}
