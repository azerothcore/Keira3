import { Component, inject } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import {
  CREATURE_AI_NAME,
  CREATURE_CLASS,
  CREATURE_FAMILY,
  CREATURE_ICON,
  CREATURE_RACE,
  CREATURE_TYPE,
  CREATURE_TYPE_FLAGS,
  CreatureTemplate,
  DAMAGE_TYPE,
  DYNAMIC_FLAGS,
  EXPANSION,
  FLAGS_EXTRA,
  MOVEMENT_TYPE,
  NPC_FLAGS,
  RANK,
  UNIT_CLASS,
  UNIT_FLAGS,
  UNIT_FLAGS_2,
} from '@keira/shared/acore-world-model';
import { SingleRowEditorComponent } from '@keira/shared/base-abstract-classes';
import { QueryOutputComponent, TopBarComponent } from '@keira/shared/base-editor-components';
import { SqliteQueryService } from '@keira/shared/db-layer';
import {
  BooleanOptionSelectorComponent,
  CreatureSelectorBtnComponent,
  FactionSelectorBtnComponent,
  FlagsSelectorBtnComponent,
  GenericOptionSelectorComponent,
  MoneyInputComponent,
  SingleValueSelectorBtnComponent,
} from '@keira/shared/selectors';
import { downloadFile } from '@keira/shared/utils';
import { TranslateDirective, TranslatePipe, TranslateService } from '@ngx-translate/core';
import { TooltipDirective } from 'ngx-bootstrap/tooltip';
import { ClipboardService } from 'ngx-clipboard';
import { ToastrService } from 'ngx-toastr';
import { CreatureHandlerService } from '../creature-handler.service';
import { nameFromControl } from '../utils/name-from-control';
import { CreatureExportService } from './creature-export.service';
import { CreatureTemplateService } from './creature-template.service';

@Component({
  selector: 'keira-creature-template',
  templateUrl: './creature-template.component.html',
  imports: [
    TopBarComponent,
    TranslateDirective,
    TranslatePipe,
    QueryOutputComponent,
    FormsModule,
    ReactiveFormsModule,
    TooltipDirective,
    SingleValueSelectorBtnComponent,
    FactionSelectorBtnComponent,
    FlagsSelectorBtnComponent,
    CreatureSelectorBtnComponent,
    GenericOptionSelectorComponent,
    BooleanOptionSelectorComponent,
    MoneyInputComponent,
    AsyncPipe,
  ],
})
export class CreatureTemplateComponent extends SingleRowEditorComponent<CreatureTemplate> {
  protected readonly UNIT_FLAGS = UNIT_FLAGS;
  protected readonly UNIT_FLAGS_2 = UNIT_FLAGS_2;
  protected readonly NPC_FLAGS = NPC_FLAGS;
  protected readonly CREATURE_FAMILY = CREATURE_FAMILY;
  protected readonly CREATURE_TYPE = CREATURE_TYPE;
  protected readonly CREATURE_TYPE_FLAGS = CREATURE_TYPE_FLAGS;
  protected readonly RANK = RANK;
  protected readonly DYNAMIC_FLAGS = DYNAMIC_FLAGS;
  protected readonly CREATURE_CLASS = CREATURE_CLASS;
  protected readonly CREATURE_RACE = CREATURE_RACE;
  protected readonly MOVEMENT_TYPE = MOVEMENT_TYPE;
  protected readonly FLAGS_EXTRA = FLAGS_EXTRA;
  protected readonly CREATURE_ICON = CREATURE_ICON;
  protected readonly EXPANSION = EXPANSION;
  protected readonly UNIT_CLASS = UNIT_CLASS;
  protected readonly DAMAGE_TYPE = DAMAGE_TYPE;
  protected readonly CREATURE_AI_NAME = CREATURE_AI_NAME;

  protected showCreaturePreview = false;

  protected override readonly editorService = inject(CreatureTemplateService);
  readonly handlerService = inject(CreatureHandlerService);
  private readonly sqliteQueryService = inject(SqliteQueryService);
  private readonly exportService = inject(CreatureExportService);
  private readonly clipboardService = inject(ClipboardService);
  private readonly toastrService = inject(ToastrService);
  private readonly translateService = inject(TranslateService);

  // creature_template.faction is a FactionTemplate.dbc id
  protected readonly factionName$ = nameFromControl(this.editorService.form.controls.faction, (id) =>
    this.sqliteQueryService.getFactionNameById(id),
  );

  protected exportCreatureSql(): void {
    const entry = +this.handlerService.selected;

    this.subscriptions.push(
      this.exportService.export(entry).subscribe({
        next: (query) => {
          if (query) {
            downloadFile(`creature_${entry}.sql`, query, 'application/sql');
            if (this.clipboardService.copyFromContent(query)) {
              this.toastrService.success(this.translateService.instant('CREATURE.EXPORT_SQL.SUCCESS'));
            } else {
              this.toastrService.warning(this.translateService.instant('CREATURE.EXPORT_SQL.COPY_FAILED'));
            }
          } else {
            this.toastrService.info(this.translateService.instant('CREATURE.EXPORT_SQL.EMPTY'));
          }
          this.changeDetectorRef.markForCheck();
        },
        error: () => {
          this.toastrService.error(
            this.translateService.instant('QUERY_ERROR_MESSAGE'),
            this.translateService.instant('QUERY_ERROR_TITLE'),
          );
          this.changeDetectorRef.markForCheck();
        },
      }),
    );
  }
}
