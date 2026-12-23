import { vi } from 'vitest';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { KEIRA_APP_CONFIG_TOKEN, KEIRA_MOCK_CONFIG } from '@keira/shared/config';
import { MysqlQueryService } from '@keira/shared/db-layer';
import { GenericOptionSelectorComponent } from '@keira/shared/selectors';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { of } from 'rxjs';
import { Model3DViewerComponent } from './model-3d-viewer.component';
import { CONTENT_WOTLK, Gender, InventoryType, MODEL_TYPE, Race, VIEWER_TYPE } from './model-3d-viewer.model';

describe('Model3DViewerComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ModalDirective, ReactiveFormsModule, GenericOptionSelectorComponent, Model3DViewerComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: KEIRA_APP_CONFIG_TOKEN, useValue: KEIRA_MOCK_CONFIG },
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  const mockDisplayId = 1;

  function setup(
    { displayId, viewerType, itemClass, itemInventoryType } = {
      displayId: 2,
      viewerType: VIEWER_TYPE.ITEM,
      itemClass: 10,
      itemInventoryType: InventoryType.HEAD,
    },
  ) {
    const fixture = TestBed.createComponent(Model3DViewerComponent);
    const component = fixture.componentInstance;

    fixture.componentRef.setInput('displayId', displayId);
    fixture.componentRef.setInput('viewerType', viewerType);
    fixture.componentRef.setInput('itemClass', itemClass);
    fixture.componentRef.setInput('itemInventoryType', itemInventoryType);

    const queryService = TestBed.inject(MysqlQueryService);
    const httpTestingController = TestBed.inject(HttpTestingController);
    const setupViewer3DSpy = vi.spyOn<any>(component, 'setupViewer3D').mockImplementation(() => {});

    setupViewer3DSpy.mockClear();

    return { fixture, component, queryService, httpTestingController };
  }

  it('ngOnInit', () => {
    const { component } = setup();
    vi.spyOn<any>(component, 'resetModel3dElement').mockImplementation(() => undefined);
    vi.spyOn<any>(component, 'viewerDynamic').mockImplementation(() => undefined);

    component.ngOnInit();

    expect(component['resetModel3dElement']).toHaveBeenCalledTimes(1);
    expect(component['viewerDynamic']).toHaveBeenCalledTimes(1);
    expect(component['setupViewer3D']).toHaveBeenCalledTimes(1);
  });

  describe('ngOnChanges', () => {
    it('does not run due to missing jQuery', () => {
      const { component, fixture } = setup();
      (component as any).windowRef.jQuery = undefined;
      fixture.componentRef.setInput('displayId', 2);
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.NPC);

      const resetModel3dElementSpy = vi.spyOn<any>(component, 'resetModel3dElement').mockImplementation(() => undefined);
      const show3DmodelSpy = vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);

      component.ngOnChanges({ displayId: { currentValue: 1, previousValue: 0 } as any });

      expect(resetModel3dElementSpy).toHaveBeenCalledTimes(0);
      expect(show3DmodelSpy).toHaveBeenCalledTimes(0);
    });

    it('should call show3Dmodel if jQuery is present and displayId changed', async () => {
      const { component, fixture } = setup();
      (component as any).windowRef.jQuery = () => {};
      fixture.componentRef.setInput('displayId', 2);
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.NPC);
      const show3DmodelSpy = vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);

      await fixture.whenStable();

      await vi.waitFor(() => expect(show3DmodelSpy).toHaveBeenCalledTimes(1));
    });

    it('should not call show3Dmodel if jQuery is present but displayId did not change', () => {
      const { component } = setup();
      (component as any).windowRef.jQuery = () => {};
      const show3DmodelSpy = vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);
      vi.useFakeTimers();

      component.ngOnChanges({ displayId: { currentValue: 2, previousValue: 2 } as any });
      vi.runOnlyPendingTimers();
      vi.useRealTimers();

      expect(show3DmodelSpy).toHaveBeenCalledTimes(0);
    });
  });

  it('ngOnDestroy', () => {
    const { component } = setup();
    const unsubscribeSpy = vi.spyOn<any>(component['subscriptions'], 'unsubscribe').mockImplementation(() => undefined);
    vi.spyOn<any>(component, 'resetModel3dElement').mockImplementation(() => undefined);

    component.ngOnDestroy();

    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    expect(component['resetModel3dElement']).toHaveBeenCalledTimes(1);
  });

  describe('animations', () => {
    function mockModel(animations: string[], loaded = true) {
      const method = vi.fn((name: string, args: unknown[] = []) => {
        switch (name) {
          case 'isLoaded':
            return loaded;
          case 'getNumAnimations':
            return animations.length;
          case 'getAnimation':
            return animations[args[0] as number];
        }
        return undefined;
      });
      return { method, setLoaded: (value: boolean) => (loaded = value) };
    }

    function setupAnimations(animation?: string) {
      const result = setup({ displayId: 2, viewerType: VIEWER_TYPE.NPC, itemClass: 0, itemInventoryType: InventoryType.NON_EQUIP });
      (result.component as any).windowRef.jQuery = undefined; // keeps ngOnChanges from loading a model
      vi.spyOn<any>(result.component, 'viewerDynamic').mockImplementation(() => undefined);
      result.fixture.componentRef.setInput('enableAnimationSelect', true);
      if (animation) {
        result.fixture.componentRef.setInput('animation', animation);
      }
      result.fixture.detectChanges();
      return result;
    }

    function loadModel(component: Model3DViewerComponent, model: ReturnType<typeof mockModel>) {
      (component as any).currentModel = model;
      (component as any).watchAnimations(model);
      vi.advanceTimersByTime(100);
    }

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('lists the animations of the loaded model and plays the requested one', () => {
      const { component, fixture } = setupAnimations('EmoteDance');
      const model = mockModel(['Stand', 'EmoteDance', 'DressingRoom']);

      loadModel(component, model);
      fixture.detectChanges();

      expect(component['animations']()).toEqual(['EmoteDance', 'Stand']);
      expect(model.method).toHaveBeenCalledWith('setAnimation', ['EmoteDance']);
      const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
      expect(Array.from(select.options).map((option) => option.textContent?.trim())).toEqual(['Emote Dance', 'Stand']);
      expect(fixture.nativeElement.querySelector('.model-3d-missing-animation')).toBeNull();
    });

    it('plays the animation picked in the select', () => {
      const { component, fixture } = setupAnimations();
      const model = mockModel(['Stand', 'Walk']);
      loadModel(component, model);
      fixture.detectChanges();

      const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
      select.value = 'Walk';
      select.dispatchEvent(new Event('change'));

      expect(model.method).toHaveBeenCalledWith('setAnimation', ['Walk']);
    });

    it('hides the select when the model has less than two animations', () => {
      const { component, fixture } = setupAnimations();
      loadModel(component, mockModel(['Stand']));
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('select')).toBeNull();
    });

    it('waits for the model files before reading the animations', () => {
      const { component } = setupAnimations();
      const model = mockModel(['Stand', 'Walk'], false);

      loadModel(component, model);
      expect(component['animations']()).toEqual([]);

      model.setLoaded(true);
      vi.advanceTimersByTime(100);
      expect(component['animations']()).toEqual(['Stand', 'Walk']);
    });

    it('stops waiting when the model is replaced or after too many tries', () => {
      const { component } = setupAnimations();
      const model = mockModel(['Stand', 'Walk'], false);
      loadModel(component, model);

      (component as any).currentModel = undefined;
      vi.advanceTimersByTime(100);
      expect(component['animationPoll']).toBeUndefined();

      loadModel(component, model);
      vi.advanceTimersByTime(60_000);
      expect(component['animationPoll']).toBeUndefined();
      model.setLoaded(true);
      vi.advanceTimersByTime(100);
      expect(component['animations']()).toEqual([]);
    });

    it('does not poll for a model that finished loading after the component was destroyed', () => {
      const { component } = setupAnimations();
      component.ngOnDestroy();

      (component as any).watchAnimations(mockModel(['Stand', 'Walk']));

      expect(component['animationPoll']).toBeUndefined();
    });

    it('tells when a loaded model has no animations at all', () => {
      const { component } = setupAnimations('EmoteDance');
      const model = mockModel([]);

      loadModel(component, model);

      expect(model.method).not.toHaveBeenCalledWith('setAnimation', expect.anything());
      expect(component['missingAnimation']()).toBe('EmoteDance');
    });

    it('does not poll without a model', () => {
      const { component } = setupAnimations();

      (component as any).watchAnimations(undefined);

      expect(component['animationPoll']).toBeUndefined();
    });

    it('plays Stand and tells it when the model does not have the requested animation', () => {
      const { component, fixture } = setupAnimations('EmoteDance');
      const model = mockModel(['Walk', 'Stand', 'Attack1H']);

      loadModel(component, model);
      fixture.detectChanges();

      expect(model.method).toHaveBeenCalledWith('setAnimation', ['Stand']);
      expect(model.method).not.toHaveBeenCalledWith('setAnimation', ['Attack1H']);
      expect(fixture.nativeElement.querySelector('.model-3d-missing-animation').textContent).toContain('MODEL_3D_VIEWER.MISSING_ANIMATION');
    });

    it('does not pick another animation when the model has neither the requested one nor Stand', () => {
      const { component } = setupAnimations('EmoteDance');
      const show3DmodelSpy = vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);
      const model = mockModel(['Walk', 'EmoteWave', 'Attack1H']);

      loadModel(component, model);

      expect(model.method).not.toHaveBeenCalledWith('setAnimation', expect.anything());
      expect(show3DmodelSpy).not.toHaveBeenCalled();
      expect(component['missingAnimation']()).toBe('EmoteDance');
    });

    it('loads the model again to leave an animation played earlier when the model has no Stand', () => {
      const { component, fixture } = setupAnimations('EmoteWave');
      const show3DmodelSpy = vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);
      const model = mockModel(['Walk', 'EmoteWave', 'Attack1H']);
      loadModel(component, model);
      expect(model.method).toHaveBeenCalledWith('setAnimation', ['EmoteWave']);

      fixture.componentRef.setInput('animation', 'EmoteDance');
      fixture.detectChanges();

      expect(show3DmodelSpy).toHaveBeenCalledTimes(1);
      expect(component['missingAnimation']()).toBe('EmoteDance');
    });

    it('does not tell that Stand is missing when no animation was requested', () => {
      const { component } = setupAnimations();
      const model = mockModel(['Walk', 'Attack1H']);

      loadModel(component, model);

      expect(model.method).not.toHaveBeenCalledWith('setAnimation', expect.anything());
      expect(component['missingAnimation']()).toBeUndefined();
    });

    it('plays the new requested animation when the input changes', () => {
      const { component, fixture } = setupAnimations('EmoteDance');
      const model = mockModel(['Stand', 'EmoteDance', 'EmoteWave']);
      loadModel(component, model);

      fixture.componentRef.setInput('animation', 'EmoteWave');
      fixture.detectChanges();

      expect(model.method).toHaveBeenCalledWith('setAnimation', ['EmoteWave']);
    });

    it('goes back to the requested animation when the model changes', () => {
      const { component, fixture } = setupAnimations();
      const model = mockModel(['Stand', 'Walk']);
      loadModel(component, model);
      component['animationControl'].setValue('Walk');

      fixture.componentRef.setInput('displayId', 0);
      fixture.detectChanges();

      expect(component['animationControl'].value).toBe('Stand');
      expect(model.method).toHaveBeenLastCalledWith('setAnimation', ['Stand']);
    });

    it('does not reload a model without Stand when the display id becomes invalid', () => {
      const { component, fixture } = setupAnimations();
      const show3DmodelSpy = vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);
      loadModel(component, mockModel(['Walk', 'Attack1H']));
      component['animationControl'].setValue('Walk');

      fixture.componentRef.setInput('displayId', 0);
      fixture.detectChanges();

      expect(show3DmodelSpy).not.toHaveBeenCalled();
    });

    it('ignores animation changes before the model is loaded', () => {
      const { component } = setupAnimations();
      const model = mockModel(['Stand', 'Walk'], false);
      (component as any).currentModel = model;

      component['animationControl'].setValue('Walk');

      expect(model.method).not.toHaveBeenCalled();
    });

    it('clears the animations when the model is reset', () => {
      const { component } = setupAnimations('EmoteDance');
      loadModel(component, mockModel(['Stand']));

      (component as any).resetModel3dElement();

      expect(component['animations']()).toEqual([]);
      expect(component['missingAnimation']()).toBeUndefined();
      expect(component['currentModel']).toBeUndefined();
    });
  });

  describe('viewerDynamic', () => {
    it('should call show3Dmodel when loadedViewer$ emits true', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('itemInventoryType', 1);
      fixture.componentRef.setInput('itemClass', 2);
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.ITEM);
      vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);
      component['loadedViewer$'].next(true);

      component['viewerDynamic']();

      // Emit again to trigger subscription
      component['loadedViewer$'].next(true);
      expect(component['show3Dmodel']).toHaveBeenCalled();
    });
  });

  describe('show3Dmodel', () => {
    it('generate3Dmodel for non-item', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.NPC);
      vi.spyOn<any>(component, 'generate3Dmodel').mockImplementation(() => undefined);

      component['show3Dmodel']();

      expect(component['generate3Dmodel']).toHaveBeenCalledTimes(1);
    });

    it('handles the item 3D model', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.ITEM);
      const subscriptionAddSpy = vi.spyOn<any>(component['subscriptions'], 'add').mockImplementation(() => undefined);
      const mockItemData$ = of([{ entry: 123 }]);
      vi.spyOn<any>(component, 'getItemData$').mockReturnValue(mockItemData$);
      vi.spyOn<any>(component, 'verifyModelAndLoad').mockImplementation(() => undefined);

      component['show3Dmodel']();

      expect(subscriptionAddSpy).toHaveBeenCalledTimes(1);
      expect(component['verifyModelAndLoad']).toHaveBeenCalledTimes(1);
    });

    it('does not load the item 3D model when the item is not found', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.ITEM);
      vi.spyOn<any>(component['subscriptions'], 'add').mockImplementation(() => undefined);
      vi.spyOn<any>(component, 'getItemData$').mockReturnValue(of([]));
      vi.spyOn<any>(component, 'verifyModelAndLoad').mockImplementation(() => undefined);

      component['show3Dmodel']();

      expect(component['verifyModelAndLoad']).toHaveBeenCalledTimes(0);
    });
  });

  describe('getContentPathUrl', () => {
    it('returns armor URL', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('displayId', mockDisplayId);

      expect(component['getContentPathUrl'](3)).toBe(`${CONTENT_WOTLK}meta/armor/3/${mockDisplayId}.json`);
      expect(component['getContentPathUrl'](4)).toBe(`${CONTENT_WOTLK}meta/armor/4/${mockDisplayId}.json`);
    });

    it('returns item URL', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('displayId', mockDisplayId);

      expect(component['getContentPathUrl'](1)).toBe(`${CONTENT_WOTLK}meta/item/${mockDisplayId}.json`);
    });
  });

  describe('getModelType', () => {
    it('uses default params', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('itemInventoryType', 15);
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.ITEM);

      expect(component['getModelType']()).toBe(MODEL_TYPE.WEAPON);
    });

    it('uses custom params', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('itemInventoryType', 1);
      fixture.componentRef.setInput('itemClass', 2);
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.ITEM);

      expect(component['getModelType'](InventoryType.HEAD)).toBe(MODEL_TYPE.HELMET);
      expect(component['getModelType'](InventoryType.SHOULDERS)).toBe(MODEL_TYPE.SHOULDER);
    });

    it('returns object', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.OBJECT);
      expect(component['getModelType']()).toBe(MODEL_TYPE.OBJECT);
    });

    it('returns NPC', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.NPC);
      expect(component['getModelType']()).toBe(MODEL_TYPE.NPC);
    });

    it('returns CHARACTER', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.ITEM);
      expect(component['getModelType'](InventoryType.FEET)).toBe(MODEL_TYPE.CHARACTER);
    });

    it('returns -1', () => {
      const { component, fixture } = setup();
      fixture.componentRef.setInput('viewerType', VIEWER_TYPE.ITEM);
      expect(component['getModelType'](InventoryType.NECK)).toBe(-1);
    });
  });

  describe('show on character', () => {
    const checkboxSelector = 'input[type="checkbox"]';

    async function setupShownItem(viewerType: VIEWER_TYPE, itemInventoryType: InventoryType) {
      const { component, fixture } = setup({ displayId: 2, viewerType, itemClass: 4, itemInventoryType });
      const show3DmodelSpy = vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);
      await fixture.whenStable();
      const element: HTMLElement = fixture.nativeElement;
      return { fixture, element, show3DmodelSpy };
    }

    const itemsShownOnCharacter = [
      { name: 'a head item', itemInventoryType: InventoryType.HEAD },
      { name: 'a shoulders item', itemInventoryType: InventoryType.SHOULDERS },
      { name: 'a two-handed weapon', itemInventoryType: InventoryType.TWO_HANDED_WEAPON },
    ];

    it.each([
      { name: 'a head item', itemInventoryType: InventoryType.HEAD },
      { name: 'a shoulders item', itemInventoryType: InventoryType.SHOULDERS },
      { name: 'a one-handed weapon', itemInventoryType: InventoryType.WEAPON },
    ])('should offer to show $name on the character', async ({ itemInventoryType }) => {
      const { element } = await setupShownItem(VIEWER_TYPE.ITEM, itemInventoryType);

      expect(element.querySelector(checkboxSelector)).not.toBeNull();
    });

    it.each([
      { name: 'a chest item, always shown on the character', viewerType: VIEWER_TYPE.ITEM, itemInventoryType: InventoryType.CHEST },
      { name: 'a neck item, which has no model', viewerType: VIEWER_TYPE.ITEM, itemInventoryType: InventoryType.NECK },
      { name: 'an NPC', viewerType: VIEWER_TYPE.NPC, itemInventoryType: InventoryType.HEAD },
    ])('should not offer to show $name on the character', async ({ viewerType, itemInventoryType }) => {
      const { element } = await setupShownItem(viewerType, itemInventoryType);

      expect(element.querySelector(checkboxSelector)).toBeNull();
    });

    it.each(itemsShownOnCharacter)(
      'should leave the toggle unchecked and hide the race and gender selectors of $name at first',
      async ({ itemInventoryType }) => {
        const { element } = await setupShownItem(VIEWER_TYPE.ITEM, itemInventoryType);

        expect(element.querySelector<HTMLInputElement>(checkboxSelector)?.checked).toBe(false);
        expect(element.querySelector('keira-generic-option-selector')).toBeNull();
      },
    );

    it.each(itemsShownOnCharacter)(
      'should show $name on the character with its race and gender selectors once the toggle is checked',
      async ({ itemInventoryType }) => {
        const { fixture, element } = await setupShownItem(VIEWER_TYPE.ITEM, itemInventoryType);

        element.querySelector<HTMLInputElement>(checkboxSelector)?.click();
        await fixture.whenStable();

        expect(element.querySelectorAll('keira-generic-option-selector').length).toBe(2);
      },
    );

    it.each(itemsShownOnCharacter)('should redraw $name when the toggle is checked', async ({ itemInventoryType }) => {
      const { element, show3DmodelSpy } = await setupShownItem(VIEWER_TYPE.ITEM, itemInventoryType);

      element.querySelector<HTMLInputElement>(checkboxSelector)?.click();

      expect(show3DmodelSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('getItemData$', () => {
    const { component, queryService, fixture } = setup();
    const mockObj = of({} as any);
    vi.spyOn(queryService, 'query').mockReturnValue(mockObj);
    fixture.componentRef.setInput('displayId', mockDisplayId);

    expect(component['getItemData$']()).toBe(mockObj);
    expect(queryService.query).toHaveBeenCalledExactlyOnceWith(
      `SELECT entry, class AS _class, inventoryType FROM item_template WHERE displayid=${mockDisplayId} LIMIT 1`,
    );
  });

  describe('verifyModelAndLoad', () => {
    it('succeed', () => {
      const { component, httpTestingController, fixture } = setup();
      const mockUrl = 'www.mock.com';
      const mockModelType = 2;
      fixture.componentRef.setInput('displayId', mockDisplayId);
      vi.spyOn<any>(component, 'getContentPathUrl').mockReturnValue(mockUrl);
      vi.spyOn<any>(component, 'generate3Dmodel').mockImplementation(() => undefined);
      vi.spyOn<any>(component, 'getModelType').mockReturnValue(mockModelType);

      component['verifyModelAndLoad']({ entry: 1, inventoryType: 2 });

      const req = httpTestingController.expectOne(mockUrl);
      expect(req.request.method).toEqual('GET');
      req.flush({ tag_name: 'some newer version' });

      httpTestingController.verify();

      expect(component['generate3Dmodel']).toHaveBeenCalledExactlyOnceWith(mockModelType, mockDisplayId);
      expect(component['getModelType']).toHaveBeenCalledExactlyOnceWith(2);
    });
  });

  it('clean3DModels', () => {
    const { component } = setup();
    component['models3D'].push({ destroy: vi.fn() });

    component['clean3DModels']();

    expect(component['models3D'][0].destroy).toHaveBeenCalledTimes(1);
  });

  describe('resetModel3dElement', () => {
    it('should clean models and clear element innerHTML', () => {
      const { component } = setup();
      component['models3D'].push({ destroy: vi.fn() });

      component['resetModel3dElement']();

      expect(component['models3D'][0].destroy).toHaveBeenCalledTimes(1);
    });
  });

  describe('initRaceGenderControls', () => {
    const charConf = {
      displayId: 2,
      viewerType: VIEWER_TYPE.ITEM,
      itemClass: 10,
      itemInventoryType: InventoryType.HANDS,
    };
    it('should update CREATURE_GENDER and call show3Dmodel when raceControl changes and model type is CHARACTER', () => {
      const { component, fixture } = setup(charConf);
      vi.spyOn<any>(component, 'getModelType').mockReturnValue(MODEL_TYPE.CHARACTER);
      vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);
      const setSpy = vi.spyOn<any>(component['CREATURE_GENDER'], 'set').mockImplementation(() => undefined);

      fixture.detectChanges();
      component['raceControl'].setValue(Race.ORC);

      expect(setSpy).toHaveBeenCalledExactlyOnceWith([
        { value: 0, name: 'Male', icon: `race/${Race.ORC}-0.gif` },
        { value: 1, name: 'Female', icon: `race/${Race.ORC}-1.gif` },
      ]);
      expect(component['show3Dmodel']).toHaveBeenCalledTimes(1);
    });

    it('should update CREATURE_RACE and call show3Dmodel when genderControl changes and model type is CHARACTER', () => {
      const { component, fixture } = setup(charConf);
      vi.spyOn<any>(component, 'getModelType').mockReturnValue(MODEL_TYPE.CHARACTER);
      vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);
      const setSpy = vi.spyOn<any>(component['CREATURE_RACE'], 'set').mockImplementation(() => undefined);

      fixture.detectChanges();
      component['genderControl'].setValue(Gender.FEMALE);

      expect(setSpy).toHaveBeenCalled();
      expect(component['show3Dmodel']).toHaveBeenCalled();
    });

    it('should not update CREATURE_GENDER or call show3Dmodel if getModelType is not CHARACTER (raceControl)', () => {
      const { component } = setup(charConf);
      vi.spyOn<any>(component, 'getModelType').mockReturnValue(MODEL_TYPE.NPC);
      vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);
      const setSpy = vi.spyOn<any>(component['CREATURE_GENDER'], 'set').mockImplementation(() => undefined);

      component['initRaceGenderControls']();
      component['raceControl'].setValue(Race.ORC);

      expect(setSpy).not.toHaveBeenCalled();
      expect(component['show3Dmodel']).not.toHaveBeenCalled();
    });

    it('should not update CREATURE_RACE or call show3Dmodel if getModelType is not CHARACTER (genderControl)', () => {
      const { component } = setup(charConf);
      vi.spyOn<any>(component, 'getModelType').mockReturnValue(MODEL_TYPE.NPC);
      vi.spyOn<any>(component, 'show3Dmodel').mockImplementation(() => undefined);
      const setSpy = vi.spyOn<any>(component['CREATURE_RACE'], 'set').mockImplementation(() => undefined);

      component['initRaceGenderControls']();
      component['genderControl'].setValue(Gender.FEMALE);

      expect(setSpy).not.toHaveBeenCalled();
      expect(component['show3Dmodel']).not.toHaveBeenCalled();
    });
  });
});
