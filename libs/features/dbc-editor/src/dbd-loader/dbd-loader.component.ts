import { Component, inject, input, linkedSignal, output } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { DbcCodecService } from '../dbc-codec.service';
import { DbcSource } from '../dbc-editor.model';
import { DefinitionLoaded, PickedDbd } from './dbd-loader.model';

/** Reads the current file with the definition of a WoWDBDefs `.dbd` file, for a build the user confirms. */
@Component({
  selector: 'keira-dbd-loader',
  templateUrl: './dbd-loader.component.html',
  styleUrl: './dbd-loader.component.scss',
  imports: [TranslatePipe],
})
export class DbdLoaderComponent {
  private readonly codec = inject(DbcCodecService);
  private readonly translateService = inject(TranslateService);

  readonly source = input.required<DbcSource>();
  /** Build proposed when neither the file nor the `.dbd` tells one. */
  readonly build = input.required<string>();
  readonly disabled = input(false);
  readonly loaded = output<DefinitionLoaded>();

  // Both belong to the current file, so they go away with it.
  protected readonly picked = linkedSignal<DbcSource, PickedDbd | undefined>({ source: this.source, computation: () => undefined });
  protected readonly error = linkedSignal<DbcSource, string>({ source: this.source, computation: () => '' });

  /** Tells apart the last file picked from older ones that are read after it. */
  private lastPick = 0;

  protected async onFilePicked(event: Event): Promise<void> {
    const fileInput = event.target as HTMLInputElement;
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) {
      return;
    }
    const source = this.source();
    const name = file.name.replace(/\.dbd$/i, '');
    this.cancel();
    const pick = this.lastPick;
    const isCurrent = () => pick === this.lastPick && source === this.source();
    try {
      const text = await file.text();
      if (isCurrent()) {
        this.picked.set({ name, text, build: this.codec.suggestBuild(text, source.bytes, this.build()) });
      }
    } catch (error) {
      if (isCurrent()) {
        this.showError(error, name, this.build());
      }
    }
  }

  protected apply(event: Event, build: string): void {
    event.preventDefault();
    const { name, text } = this.picked() as PickedDbd;
    const { bytes } = this.source();
    try {
      const definition = this.codec.readDefinition(text, name, bytes, build);
      const opened = this.codec.openWithDefinition(bytes, definition);
      this.cancel();
      this.loaded.emit({ definition, opened });
    } catch (error) {
      this.showError(error, name, build);
    }
  }

  protected cancel(): void {
    this.lastPick++;
    this.picked.set(undefined);
    this.error.set('');
  }

  private showError(error: unknown, name: string, build: string): void {
    const key = `DBC_EDITOR.DBD_ERROR.${this.codec.definitionErrorKey(error)}`;
    this.error.set(this.translateService.instant(key, { name, build, error: this.codec.errorMessage(error) }));
  }
}
