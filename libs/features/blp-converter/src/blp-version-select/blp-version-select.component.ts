import { Component, computed, model } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { BsDropdownDirective, BsDropdownMenuDirective, BsDropdownToggleDirective } from 'ngx-bootstrap/dropdown';
import { BLP_VERSIONS, BlpOutputVersion, BlpVersionOption } from '../blp-converter.model';

/** A native `<select>` cannot show the game badge in its options, hence a dropdown. */
@Component({
  selector: 'keira-blp-version-select',
  templateUrl: './blp-version-select.component.html',
  styleUrl: './blp-version-select.component.scss',
  imports: [TranslatePipe, BsDropdownDirective, BsDropdownToggleDirective, BsDropdownMenuDirective],
})
export class BlpVersionSelectComponent {
  readonly version = model.required<BlpOutputVersion>();

  protected readonly BLP_VERSIONS = BLP_VERSIONS;
  protected readonly current = computed(() => BLP_VERSIONS.find((option) => option.version === this.version()) as BlpVersionOption);
}
