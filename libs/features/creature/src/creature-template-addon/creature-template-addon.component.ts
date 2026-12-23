import { Component, inject } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import {
  CREATURE_ADDON_BYTES_1,
  CREATURE_ADDON_BYTES_2,
  CREATURE_SPAWN_ADDON_TABLE,
  CreatureTemplateAddon,
  EMOTE,
} from '@keira/shared/acore-world-model';
import { SingleRowEditorComponent } from '@keira/shared/base-abstract-classes';
import { QueryOutputComponent, TopBarComponent } from '@keira/shared/base-editor-components';
import { SingleValueSelectorBtnComponent } from '@keira/shared/selectors';
import { TranslateDirective, TranslatePipe } from '@ngx-translate/core';
import { TooltipDirective } from 'ngx-bootstrap/tooltip';
import { CreatureEmotePreviewComponent } from '../creature-emote-preview/creature-emote-preview.component';
import { CreatureHandlerService } from '../creature-handler.service';
import { CreatureTemplateAddonService } from './creature-template-addon.service';

@Component({
  selector: 'keira-creature-template-addon',
  templateUrl: './creature-template-addon.component.html',
  styleUrls: ['./creature-template-addon.component.scss'],
  imports: [
    TopBarComponent,
    TranslateDirective,
    TranslatePipe,
    QueryOutputComponent,
    FormsModule,
    ReactiveFormsModule,
    TooltipDirective,
    SingleValueSelectorBtnComponent,
    CreatureEmotePreviewComponent,
  ],
})
export class CreatureTemplateAddonComponent extends SingleRowEditorComponent<CreatureTemplateAddon> {
  protected override get docUrl(): string {
    return this.WIKI_BASE_URL + CREATURE_SPAWN_ADDON_TABLE; // they share the same doc page
  }

  protected readonly EMOTE = EMOTE;
  protected readonly CREATURE_ADDON_BYTES_1 = CREATURE_ADDON_BYTES_1;
  protected readonly CREATURE_ADDON_BYTES_2 = CREATURE_ADDON_BYTES_2;

  protected override readonly editorService = inject(CreatureTemplateAddonService);
  readonly handlerService = inject(CreatureHandlerService);
}
