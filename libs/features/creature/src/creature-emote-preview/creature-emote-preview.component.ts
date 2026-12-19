import { Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { EMOTE } from '@keira/shared/acore-world-model';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { getAnimationLabel, getEmoteAnimation, Model3DViewerComponent, VIEWER_TYPE } from '@keira/shared/model-3d-viewer';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, from, of, startWith, switchMap } from 'rxjs';

/** The creature's first model playing the animation of the emote picked in `emoteControl`, updated as the value changes. */
@Component({
  selector: 'keira-creature-emote-preview',
  templateUrl: './creature-emote-preview.component.html',
  styleUrl: './creature-emote-preview.component.scss',
  imports: [Model3DViewerComponent, TranslatePipe],
})
export class CreatureEmotePreviewComponent {
  private readonly queryService = inject(MysqlQueryService);

  readonly creatureId = input.required<string | number>();
  readonly emoteControl = input.required<FormControl<number>>();

  protected readonly NPC_VIEWER_TYPE = VIEWER_TYPE.NPC;

  protected readonly displayId = toSignal(
    toObservable(this.creatureId).pipe(
      // a failed lookup shows "no model" and keeps the stream alive for the next creature
      switchMap((creatureId) => from(this.queryService.getCreatureDisplayIdById(creatureId)).pipe(catchError(() => of(undefined)))),
    ),
  );

  // valueChanges also covers values set from the selector modal, which does not refresh this view
  private readonly emote = toSignal(
    toObservable(this.emoteControl).pipe(switchMap((control) => control.valueChanges.pipe(startWith(control.value)))),
  );

  protected readonly animation = computed(() => getEmoteAnimation(Number(this.emote())));
  protected readonly animationLabel = computed(() => getAnimationLabel(this.animation()));
  protected readonly emoteName = computed(() => EMOTE.find((option) => option.value === Number(this.emote()))?.name ?? this.emote());
}
