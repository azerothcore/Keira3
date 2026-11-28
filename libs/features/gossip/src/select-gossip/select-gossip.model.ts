import { FormControl } from '@angular/forms';
import { GossipMenuTextSearchField } from '@keira/shared/acore-world-model';

export type GossipMenuTextSearchForm = Record<GossipMenuTextSearchField, FormControl<string>>;

export interface GossipMenuTextSearchInput {
  field: GossipMenuTextSearchField;
  placeholder: string;
}

export const GOSSIP_MENU_TEXT_SEARCH_INPUTS: GossipMenuTextSearchInput[] = [
  { field: 'text0_0', placeholder: 'GOSSIP.SELECT.SEARCH_TEXT0_0' },
  { field: 'text0_1', placeholder: 'GOSSIP.SELECT.SEARCH_TEXT0_1' },
];
