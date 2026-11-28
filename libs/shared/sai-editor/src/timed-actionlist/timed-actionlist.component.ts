import { Component, computed, inject, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { SAI_TIMED_ACTIONLISTS_PER_CREATURE, SmartScripts } from '@keira/shared/acore-world-model';
import { DTCFG } from '@keira/shared/config';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { TranslatePipe } from '@ngx-translate/core';
import { NgxDatatableModule } from '@siemens/ngx-datatable';
import { switchMap } from 'rxjs';
import { TimedActionlistSelection } from './timed-actionlist.model';

@Component({
  selector: 'keira-timed-actionlist',
  templateUrl: './timed-actionlist.component.html',
  imports: [NgxDatatableModule, TranslatePipe],
})
export class TimedActionlistComponent {
  readonly creatureId = input.required<string | number>();
  readonly timedActionlistOpened = output<TimedActionlistSelection>();

  private readonly queryService = inject(MysqlQueryService);

  protected readonly DTCFG = DTCFG;

  protected readonly timedActionlists = toSignal(
    toObservable(this.creatureId).pipe(switchMap((creatureId) => this.queryService.getTimedActionlists(creatureId))),
  );

  /** The first id of the creature's range that no timed actionlist uses yet; undefined while loading or when the range is full. */
  protected readonly nextFreeId = computed<number | undefined>(() => {
    const timedActionlists = this.timedActionlists();

    if (!timedActionlists) {
      return undefined;
    }

    const usedIds = new Set(timedActionlists.map((row) => Number(row.entryorguid)));
    const firstId = Number(this.creatureId()) * SAI_TIMED_ACTIONLISTS_PER_CREATURE;

    return Array.from({ length: SAI_TIMED_ACTIONLISTS_PER_CREATURE }, (_, i) => firstId + i).find((id) => !usedIds.has(id));
  });

  protected onSelect({ selected }: { selected: SmartScripts[] }): void {
    this.timedActionlistOpened.emit({ entryorguid: Number(selected[0].entryorguid), isNew: false });
  }

  protected createTimedActionlist(entryorguid: number): void {
    this.timedActionlistOpened.emit({ entryorguid, isNew: true });
  }
}
