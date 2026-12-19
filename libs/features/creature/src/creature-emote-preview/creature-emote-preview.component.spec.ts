import { vi } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { KEIRA_APP_CONFIG_TOKEN, KEIRA_MOCK_CONFIG } from '@keira/shared/config';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { Model3DViewerComponent, Model3DViewerService } from '@keira/shared/model-3d-viewer';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { CreatureEmotePreviewComponent } from './creature-emote-preview.component';

describe(CreatureEmotePreviewComponent.name, () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CreatureEmotePreviewComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: KEIRA_APP_CONFIG_TOKEN, useValue: KEIRA_MOCK_CONFIG },
        { provide: Model3DViewerService, useValue: { generateModels: () => Promise.resolve({ destroy: () => {} }) } },
      ],
    }).compileComponents();
  });

  async function setup(displayId: number | undefined, emote: number) {
    const queryService = TestBed.inject(MysqlQueryService);
    const getDisplayIdSpy = vi.spyOn(queryService, 'getCreatureDisplayIdById').mockResolvedValue(displayId as number);
    const emoteControl = new FormControl<number>(emote, { nonNullable: true });

    const fixture = TestBed.createComponent(CreatureEmotePreviewComponent);
    fixture.componentRef.setInput('creatureId', '1234');
    fixture.componentRef.setInput('emoteControl', emoteControl);
    fixture.autoDetectChanges(true);
    await fixture.whenStable();
    await getDisplayIdSpy.mock.results[0].value;
    await fixture.whenStable();

    const getText = (selector: string): string => fixture.nativeElement.querySelector(selector)?.textContent.trim();
    const getViewer = (): Model3DViewerComponent | undefined =>
      fixture.debugElement.query(By.directive(Model3DViewerComponent))?.componentInstance;

    return { fixture, emoteControl, getDisplayIdSpy, getText, getViewer };
  }

  it('shows the creature model playing the animation of the emote', async () => {
    const { getDisplayIdSpy, getText, getViewer } = await setup(5678, 10);

    expect(getDisplayIdSpy).toHaveBeenCalledWith('1234');
    expect(getText('.emote-preview-emote')).toBe('STATE_DANCE');
    expect(getText('.emote-preview-animation')).toBe('Emote Dance');
    expect(getViewer()?.displayId()).toBe(5678);
    expect(getViewer()?.animation()).toBe('EmoteDance');
  });

  it('follows the changes of the emote value', async () => {
    const { fixture, emoteControl, getText, getViewer } = await setup(5678, 10);

    emoteControl.setValue(36);
    await fixture.whenStable();

    expect(getText('.emote-preview-emote')).toBe('ONESHOT_ATTACK1H');
    expect(getViewer()?.animation()).toBe('Attack1H');
  });

  it('shows the raw value of an emote missing from the list and plays Stand', async () => {
    const { getText, getViewer } = await setup(5678, 9999);

    expect(getText('.emote-preview-emote')).toBe('9999');
    expect(getViewer()?.animation()).toBe('Stand');
  });

  it('shows no model when the lookup fails, and still follows the next creature', async () => {
    const queryService = TestBed.inject(MysqlQueryService);
    const getDisplayIdSpy = vi.spyOn(queryService, 'getCreatureDisplayIdById').mockRejectedValueOnce(new Error('connection lost'));
    getDisplayIdSpy.mockResolvedValue(5678);
    const fixture = TestBed.createComponent(CreatureEmotePreviewComponent);
    fixture.componentRef.setInput('creatureId', '1234');
    fixture.componentRef.setInput('emoteControl', new FormControl<number>(10, { nonNullable: true }));
    fixture.autoDetectChanges(true);
    await vi.waitFor(() => expect(fixture.nativeElement.querySelector('.emote-preview-no-model')).not.toBeNull());

    fixture.componentRef.setInput('creatureId', '5678');
    await vi.waitFor(() => expect(fixture.debugElement.query(By.directive(Model3DViewerComponent))).not.toBeNull());
  });

  it('tells when the creature has no model', async () => {
    const { getText, getViewer } = await setup(undefined, 10);

    expect(getViewer()).toBeUndefined();
    expect(getText('.emote-preview-no-model')).toBe('CREATURE.EMOTE_PREVIEW.NO_MODEL');
  });
});
