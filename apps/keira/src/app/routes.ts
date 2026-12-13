import { Routes } from '@angular/router';

import { DashboardComponent } from '@keira/features/dashboard';

import { ConditionsComponent, ConditionsHandlerService, SelectConditionsComponent } from '@keira/features/conditions';
import {
  CreatureEquipTemplateComponent,
  CreatureFormationsComponent,
  CreatureHandlerService,
  CreatureLootTemplateComponent,
  CreatureOnkillReputationComponent,
  CreatureQuestitemComponent,
  CreatureSpawnAddonComponent,
  CreatureSpawnComponent,
  CreatureTemplateAddonComponent,
  CreatureTemplateComponent,
  CreatureTemplateModelComponent,
  CreatureTemplateMovementComponent,
  CreatureTemplateResistanceComponent,
  CreatureTemplateSpellComponent,
  CreatureTextComponent,
  CreatureDefaultTrainerComponent,
  NpcVendorComponent,
  PickpocketingLootTemplateComponent,
  SaiCreatureComponent,
  SelectCreatureComponent,
  SkinningLootTemplateComponent,
} from '@keira/features/creature';
import {
  GameobjectHandlerService,
  GameobjectLootTemplateComponent,
  GameobjectQuestitemComponent,
  GameobjectSpawnAddonComponent,
  GameobjectSpawnComponent,
  GameobjectTemplateAddonComponent,
  GameobjectTemplateComponent,
  SaiGameobjectComponent,
  SelectGameobjectComponent,
} from '@keira/features/gameobject';
import { GossipHandlerService, GossipMenuComponent, GossipMenuOptionComponent, SelectGossipComponent } from '@keira/features/gossip';
import {
  DisenchantLootTemplateComponent,
  ItemEnchantmentTemplateComponent,
  ItemHandlerService,
  ItemLootTemplateComponent,
  ItemTemplateComponent,
  MillingLootTemplateComponent,
  ProspectingLootTemplateComponent,
  SelectItemComponent,
} from '@keira/features/item';
import {
  FishingLootHandlerService,
  FishingLootTemplateComponent,
  MailLootHandlerService,
  MailLootTemplateComponent,
  ReferenceLootHandlerService,
  ReferenceLootTemplateComponent,
  SelectFishingLootComponent,
  SelectMailLootComponent,
  SelectReferenceLootComponent,
  SelectSpellLootComponent,
  SpellLootHandlerService,
  SpellLootTemplateComponent,
} from '@keira/features/other-loots';
import {
  CreatureQuestenderComponent,
  CreatureQueststarterComponent,
  GameobjectQuestenderComponent,
  GameobjectQueststarterComponent,
  QuestChainComponent,
  QuestHandlerService,
  QuestOfferRewardComponent,
  QuestOfferRewardLocaleComponent,
  QuestRequestItemsComponent,
  QuestTemplateAddonComponent,
  QuestTemplateLocaleComponent,
  QuestTemplateComponent,
  SelectQuestComponent,
} from '@keira/features/quest';
import { SaiFullEditorComponent, SaiSearchEntityComponent, SaiSearchExistingComponent } from '@keira/features/smart-scripts';
import { SelectSpellComponent, SpellDbcComponent } from '@keira/features/spell';
import { SessionSqlComponent, SqlEditorComponent } from '@keira/features/sql-editor';
import { SaiHandlerService } from '@keira/shared/sai-editor';
import {
  BroadcastTextComponent,
  BroadcastTextHandlerService,
  NpcTextComponent,
  NpcTextHandlerService,
  PageTextComponent,
  PageTextHandlerService,
  SelectBroadcastTextComponent,
  SelectNpcTextComponent,
  SelectPageTextComponent,
  AcoreStringComponent,
  AcoreStringHandlerService,
  AcoreStringLocaleComponent,
  SelectAcoreStringComponent,
} from '@keira/features/texts';
import { GameTeleComponent, GameTeleHandlerService, SelectGameTeleComponent } from '@keira/features/game-tele';
import {
  CreatureImmunitiesComponent,
  CreatureImmunitiesHandlerService,
  SelectCreatureImmunitiesComponent,
} from '@keira/features/creature-immunities';
import { SelectTrainerComponent, TrainerComponent, TrainerHandlerService, TrainerSpellComponent } from '@keira/features/trainer';
import { UnusedGuidSearchComponent } from '@keira/features/unused-guid-search';
import { BlpConverterComponent } from '@keira/features/blp-converter';
import { DbcEditorComponent, dbcEditorCanDeactivate } from '@keira/features/dbc-editor';
import { MpqEditorComponent } from '@keira/features/mpq-editor';
import { OFFLINE_CAPABLE, offlineModeGuard } from '@keira/shared/login-config';

// Offline mode is default-deny: a route needs `data: OFFLINE_CAPABLE` to open without a database connection.
export const KEIRA_ROUTES: Routes = [
  {
    path: '',
    canActivateChild: [offlineModeGuard],
    children: [
      {
        path: '',
        component: DashboardComponent,
        data: OFFLINE_CAPABLE,
      },
      {
        path: 'sql-editor',
        component: SqlEditorComponent,
      },
      {
        path: 'session-sql',
        component: SessionSqlComponent,
      },
      {
        path: 'creature',
        children: [
          {
            path: 'select',
            component: SelectCreatureComponent,
          },
          {
            path: 'creature-template',
            component: CreatureTemplateComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-template-addon',
            component: CreatureTemplateAddonComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-template-model',
            component: CreatureTemplateModelComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-template-resistance',
            component: CreatureTemplateResistanceComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-template-spell',
            component: CreatureTemplateSpellComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-template-movement',
            component: CreatureTemplateMovementComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-onkill-reputation',
            component: CreatureOnkillReputationComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-equip-template',
            component: CreatureEquipTemplateComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'npc-vendor',
            component: NpcVendorComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-questitem',
            component: CreatureQuestitemComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-loot-template',
            component: CreatureLootTemplateComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'pickpocketing-loot-template',
            component: PickpocketingLootTemplateComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'skinning-loot-template',
            component: SkinningLootTemplateComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-default-trainer',
            component: CreatureDefaultTrainerComponent,
            canActivate: [CreatureHandlerService],
          },

          {
            path: 'creature-spawn',
            component: CreatureSpawnComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-spawn-addon',
            component: CreatureSpawnAddonComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'sai-creature',
            component: SaiCreatureComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-text',
            component: CreatureTextComponent,
            canActivate: [CreatureHandlerService],
          },
          {
            path: 'creature-formations',
            component: CreatureFormationsComponent,
            canActivate: [CreatureHandlerService],
          },
        ],
      },
      {
        path: 'quest',
        children: [
          {
            path: 'select',
            component: SelectQuestComponent,
          },
          {
            path: 'quest-template',
            component: QuestTemplateComponent,
            canActivate: [QuestHandlerService],
          },
          {
            path: 'quest-template-addon',
            component: QuestTemplateAddonComponent,
            canActivate: [QuestHandlerService],
          },
          {
            path: 'quest-template-locale',
            component: QuestTemplateLocaleComponent,
            canActivate: [QuestHandlerService],
          },
          {
            path: 'quest-offer-reward',
            component: QuestOfferRewardComponent,
            canActivate: [QuestHandlerService],
          },
          {
            path: 'quest-offer-reward-locale',
            component: QuestOfferRewardLocaleComponent,
            canActivate: [QuestHandlerService],
          },
          {
            path: 'quest-request-items',
            component: QuestRequestItemsComponent,
            canActivate: [QuestHandlerService],
          },
          {
            path: 'creature-queststarter',
            component: CreatureQueststarterComponent,
            canActivate: [QuestHandlerService],
          },
          {
            path: 'creature-questender',
            component: CreatureQuestenderComponent,
            canActivate: [QuestHandlerService],
          },
          {
            path: 'gameobject-queststarter',
            component: GameobjectQueststarterComponent,
            canActivate: [QuestHandlerService],
          },
          {
            path: 'gameobject-questender',
            component: GameobjectQuestenderComponent,
            canActivate: [QuestHandlerService],
          },
          {
            path: 'quest-chain',
            component: QuestChainComponent,
            canActivate: [QuestHandlerService],
          },
        ],
      },
      {
        path: 'gameobject',
        children: [
          {
            path: 'select',
            component: SelectGameobjectComponent,
          },
          {
            path: 'gameobject-template',
            component: GameobjectTemplateComponent,
            canActivate: [GameobjectHandlerService],
          },
          {
            path: 'gameobject-template-addon',
            component: GameobjectTemplateAddonComponent,
            canActivate: [GameobjectHandlerService],
          },
          {
            path: 'gameobject-questitem',
            component: GameobjectQuestitemComponent,
            canActivate: [GameobjectHandlerService],
          },
          {
            path: 'gameobject-loot-template',
            component: GameobjectLootTemplateComponent,
            canActivate: [GameobjectHandlerService],
          },
          {
            path: 'gameobject-spawn',
            component: GameobjectSpawnComponent,
            canActivate: [GameobjectHandlerService],
          },
          {
            path: 'gameobject-spawn-addon',
            component: GameobjectSpawnAddonComponent,
            canActivate: [GameobjectHandlerService],
          },
          {
            path: 'sai-gameobject',
            component: SaiGameobjectComponent,
            canActivate: [GameobjectHandlerService],
          },
        ],
      },
      {
        path: 'item',
        children: [
          {
            path: 'select',
            component: SelectItemComponent,
          },
          {
            path: 'item-template',
            component: ItemTemplateComponent,
            canActivate: [ItemHandlerService],
          },
          {
            path: 'item-enchantment-template',
            component: ItemEnchantmentTemplateComponent,
            canActivate: [ItemHandlerService],
          },
          {
            path: 'item-loot-template',
            component: ItemLootTemplateComponent,
            canActivate: [ItemHandlerService],
          },
          {
            path: 'disenchant-loot-template',
            component: DisenchantLootTemplateComponent,
            canActivate: [ItemHandlerService],
          },
          {
            path: 'prospecting-loot-template',
            component: ProspectingLootTemplateComponent,
            canActivate: [ItemHandlerService],
          },
          {
            path: 'milling-loot-template',
            component: MillingLootTemplateComponent,
            canActivate: [ItemHandlerService],
          },
        ],
      },
      {
        path: 'other-loots',
        children: [
          {
            path: 'select-reference',
            component: SelectReferenceLootComponent,
          },
          {
            path: 'reference',
            component: ReferenceLootTemplateComponent,
            canActivate: [ReferenceLootHandlerService],
          },
          {
            path: 'select-spell',
            component: SelectSpellLootComponent,
          },
          {
            path: 'spell',
            component: SpellLootTemplateComponent,
            canActivate: [SpellLootHandlerService],
          },
          {
            path: 'select-fishing',
            component: SelectFishingLootComponent,
          },
          {
            path: 'fishing',
            component: FishingLootTemplateComponent,
            canActivate: [FishingLootHandlerService],
          },
          {
            path: 'select-mail',
            component: SelectMailLootComponent,
          },
          {
            path: 'mail',
            component: MailLootTemplateComponent,
            canActivate: [MailLootHandlerService],
          },
        ],
      },
      {
        path: 'texts',
        children: [
          {
            path: 'select-page-text',
            component: SelectPageTextComponent,
          },
          {
            path: 'page-text',
            component: PageTextComponent,
            canActivate: [PageTextHandlerService],
          },
          {
            path: 'select-broadcast-text',
            component: SelectBroadcastTextComponent,
          },
          {
            path: 'broadcast-text',
            component: BroadcastTextComponent,
            canActivate: [BroadcastTextHandlerService],
          },
          {
            path: 'select-npc-text',
            component: SelectNpcTextComponent,
          },
          {
            path: 'npc-text',
            component: NpcTextComponent,
            canActivate: [NpcTextHandlerService],
          },
          {
            path: 'acore-string',
            component: AcoreStringComponent,
            canActivate: [AcoreStringHandlerService],
          },
          {
            path: 'acore-string-locale',
            component: AcoreStringLocaleComponent,
            canActivate: [AcoreStringHandlerService],
          },
          {
            path: 'select-acore-string',
            component: SelectAcoreStringComponent,
          },
        ],
      },
      {
        path: 'gossip',
        children: [
          {
            path: 'select',
            component: SelectGossipComponent,
          },
          {
            path: 'gossip-menu',
            component: GossipMenuComponent,
            canActivate: [GossipHandlerService],
          },
          {
            path: 'gossip-menu-option',
            component: GossipMenuOptionComponent,
            canActivate: [GossipHandlerService],
          },
        ],
      },
      {
        path: 'conditions',
        children: [
          {
            path: 'select',
            component: SelectConditionsComponent,
          },
          {
            path: 'conditions',
            component: ConditionsComponent,
            canActivate: [ConditionsHandlerService],
          },
        ],
      },
      {
        path: 'smart-ai',
        children: [
          {
            path: 'search-existing',
            component: SaiSearchExistingComponent,
          },
          {
            path: 'search-entity',
            component: SaiSearchEntityComponent,
          },
          {
            path: 'editors',
            component: SaiFullEditorComponent,
            canActivate: [SaiHandlerService],
          },
        ],
      },
      {
        path: 'spell',
        children: [
          {
            path: 'select',
            component: SelectSpellComponent,
          },
          {
            path: 'spell-dbc',
            component: SpellDbcComponent,
          },
        ],
      },
      {
        path: 'game-tele',
        children: [
          {
            path: 'select',
            component: SelectGameTeleComponent,
          },
          {
            path: 'tele',
            component: GameTeleComponent,
            canActivate: [GameTeleHandlerService],
          },
        ],
      },
      {
        path: 'creature-immunities',
        children: [
          {
            path: 'select',
            component: SelectCreatureImmunitiesComponent,
          },
          {
            path: 'creature-immunities',
            component: CreatureImmunitiesComponent,
            canActivate: [CreatureImmunitiesHandlerService],
          },
        ],
      },
      {
        path: 'trainer',
        children: [
          {
            path: 'select',
            component: SelectTrainerComponent,
          },
          {
            path: 'trainer',
            component: TrainerComponent,
            canActivate: [TrainerHandlerService],
          },
          {
            path: 'trainer-spell',
            component: TrainerSpellComponent,
            canActivate: [TrainerHandlerService],
          },
        ],
      },
      {
        path: 'unused-guid-search',
        component: UnusedGuidSearchComponent,
      },
      {
        path: 'blp-converter',
        component: BlpConverterComponent,
        data: OFFLINE_CAPABLE,
      },
      {
        path: 'dbc-editor',
        component: DbcEditorComponent,
        data: OFFLINE_CAPABLE,
        canDeactivate: [dbcEditorCanDeactivate],
      },
      {
        path: 'mpq-editor',
        component: MpqEditorComponent,
        data: OFFLINE_CAPABLE,
      },
    ],
  },
];
