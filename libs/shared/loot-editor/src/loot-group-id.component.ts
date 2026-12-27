import { Component, input } from '@angular/core';

@Component({
  selector: 'keira-loot-group-id',
  template: '<span class="group-{{ groupId() }}">{{ groupId() }}</span>',
  styleUrl: './loot-group-id.component.scss',
})
export class LootGroupIdComponent {
  readonly groupId = input.required<number>();
}
