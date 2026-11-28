import { Service, inject } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { SelectService } from '@keira/shared/base-abstract-classes';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { GOSSIP_MENU_ID, GOSSIP_MENU_SEARCH_FIELDS, GOSSIP_MENU_TABLE, GossipMenu } from '@keira/shared/acore-world-model';
import { GossipHandlerService } from '../gossip-handler.service';
import { GossipMenuTextSearchForm } from './select-gossip.model';

@Service()
export class SelectGossipService extends SelectService<GossipMenu> {
  override readonly queryService = inject(MysqlQueryService);
  override readonly handlerService = inject(GossipHandlerService);
  protected override readonly entityTable = GOSSIP_MENU_TABLE;
  protected override readonly entityIdField = GOSSIP_MENU_ID;
  protected override entityNameField = null;
  protected override readonly fieldList = GOSSIP_MENU_SEARCH_FIELDS;

  /** Kept apart from `fields`, which only holds `gossip_menu` columns: these are matched against the menu's `npc_text`. */
  readonly textFields = new FormGroup<GossipMenuTextSearchForm>({
    text0_0: new FormControl('', { nonNullable: true }),
    text0_1: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    super();
    this.init();
    this.subscriptions.push(this.textFields.valueChanges.subscribe(() => this.refreshQuery()));
  }

  protected override buildQuery(): string {
    return this.queryService.getGossipMenuSearchQuery(this.queryForm.getRawValue(), this.textFields.getRawValue());
  }
}
