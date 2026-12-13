import { Component, inject, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { DTCFG } from '@keira/shared/config';
import { TranslatePipe } from '@ngx-translate/core';
import { NgxDatatableModule } from '@siemens/ngx-datatable';
import { switchMap } from 'rxjs';
import { GuidScriptRow } from '@keira/shared/constants';

@Component({
  selector: 'keira-guid-scripts',
  templateUrl: './guid-scripts.component.html',
  imports: [NgxDatatableModule, TranslatePipe],
})
export class GuidScriptsComponent {
  readonly creatureId = input.required<string | number>();
  readonly guidScriptOpened = output<number>();

  private readonly queryService = inject(MysqlQueryService);

  protected readonly DTCFG = DTCFG;

  protected readonly guidScripts = toSignal(
    toObservable(this.creatureId).pipe(switchMap((creatureId) => this.queryService.getGuidScripts(creatureId))),
  );

  protected onSelect({ selected }: { selected: GuidScriptRow[] }): void {
    this.guidScriptOpened.emit(Number(selected[0].entryorguid));
  }
}
