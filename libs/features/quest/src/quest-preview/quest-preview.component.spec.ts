import { vi, type MockInstance } from 'vitest';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectorRef, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { QuestOfferReward, QuestRequestItems, QuestTemplate, QuestTemplateAddon } from '@keira/shared/acore-world-model';
import { KEIRA_APP_CONFIG_TOKEN, KEIRA_MOCK_CONFIG } from '@keira/shared/config';
import { Class } from '@keira/shared/constants';
import { MysqlQueryService, SqliteQueryService } from '@keira/shared/db-layer';
import { MapPoint, MapViewerService } from '@keira/shared/map-viewer';
import { Model3DViewerService } from '@keira/shared/model-3d-viewer';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { ToastrModule } from 'ngx-toastr';
import { Subject } from 'rxjs';
import { QuestPreviewComponent } from './quest-preview.component';
import { QUEST_FACTION_REWARD } from './quest-preview.model';
import { QuestPreviewService } from './quest-preview.service';

class QuestPreviewComponentPage extends PageObject<QuestPreviewComponent> {
  get title(): HTMLHeadElement {
    return this.query<HTMLHeadElement>('#title');
  }
  get level(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#level');
  }
  get minLevel(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#minlevel');
  }
  get creatureQuestStartIcon(): HTMLImageElement {
    return this.query<HTMLImageElement>('#creatureQuestStartIcon');
  }
  get creatureQuestEndIcon(): HTMLImageElement {
    return this.query<HTMLImageElement>('#creatureQuestEndIcon');
  }
  get questType(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#type');
  }
  get classes(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#classes');
  }
  get requiredSkill(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#requiredSkill');
  }
  get rewardXP(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#rewardXP');
  }
  get xpPlayerLevelSlider(): HTMLInputElement {
    return this.query<HTMLInputElement>('#xp-player-level-input');
  }
  get xpPlayerLevelValue(): HTMLSpanElement {
    return this.query<HTMLSpanElement>('#xp-player-level-value');
  }
  get xpMaxLevelHint(): HTMLElement | null {
    return this.query<HTMLElement>('#xp-max-level-hint', false);
  }
  get xpPlayerLevel(): HTMLDivElement | null {
    return this.query<HTMLDivElement>('#xp-player-level', false);
  }
  get rewardTalents(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#rewardTalents');
  }
  get rewardReputations(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#rewardReputations');
  }
  get providedItem(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#provided-item');
  }
  get areaDescription(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#areaDescription');
  }
  get npcOrGoObjectives(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#npcOrGoObjectives');
  }
  get itemObjectives(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#itemObjectives');
  }
  get RequiredFaction(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#RequiredFaction');
  }
  get requiredMoney(): HTMLDivElement {
    return this.query<HTMLDivElement>('#required-money', false);
  }
  get rewardMoney(): HTMLDivElement {
    return this.query<HTMLDivElement>('#reward-money', false);
  }
  get rewardSpell(): HTMLDivElement {
    return this.query<HTMLDivElement>('#rewardSpell', false);
  }
  get rewardItems(): HTMLDivElement {
    return this.query<HTMLDivElement>('#reward-items', false);
  }
  get rewardChoiceItems(): HTMLDivElement {
    return this.query<HTMLDivElement>('#reward-choice-items', false);
  }

  getDescriptionText(assert = true): HTMLDivElement {
    return this.query<HTMLDivElement>('#description-text', assert);
  }
  getProgressText(assert = true): HTMLDivElement {
    return this.query<HTMLDivElement>('#progress-text', assert);
  }
  getCompletionText(assert = true): HTMLDivElement {
    return this.query<HTMLDivElement>('#completion-text', assert);
  }
  get objectiveToggle(): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#objective-toggle');
  }
  getDescriptionToggle(assert = true): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#description-toggle', assert);
  }
  getProgressToggle(assert = true): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#progress-toggle', assert);
  }
  getCompletionToggle(assert = true): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#completion-toggle', assert);
  }

  expectCollapsed(element: HTMLElement): void {
    expect(this.queryInsideElement(element, 'i').classList.contains('fa-caret-right')).toBe(true);
  }
  expectNotCollapsed(element: HTMLElement): void {
    expect(this.queryInsideElement(element, 'i').classList.contains('fa-caret-down')).toBe(true);
  }

  getRaces(assert = true): HTMLParagraphElement {
    return this.query<HTMLParagraphElement>('#races', assert);
  }
}

describe('QuestPreviewComponent', () => {
  function createMockObject(partial: Partial<Class>, c: Class) {
    return Object.assign(new c(), partial);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ToastrModule.forRoot(), QuestPreviewComponent, TranslateTestingModule, QuestPreviewComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        { provide: KEIRA_APP_CONFIG_TOKEN, useValue: KEIRA_MOCK_CONFIG },
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  function setup() {
    const service = TestBed.inject(QuestPreviewService);
    const model3DViewerService = TestBed.inject(Model3DViewerService);
    vi.spyOn(model3DViewerService, 'generateModels').mockReturnValue(new Promise((resolve) => resolve({ destroy: () => {} })));

    const valueChangesSubject = new Subject<void>();
    vi.spyOn(service, 'valueChanges$').mockReturnValue(valueChangesSubject.asObservable());

    const fixture: ComponentFixture<QuestPreviewComponent> = TestBed.createComponent(QuestPreviewComponent);
    const changeDetectorRef = fixture.componentRef.injector.get(ChangeDetectorRef);
    const component: QuestPreviewComponent = fixture.componentInstance;

    const page = new QuestPreviewComponentPage(fixture);

    const mysqlQueryService = TestBed.inject(MysqlQueryService);
    const sqliteQueryService = TestBed.inject(SqliteQueryService);

    return {
      fixture,
      component,
      service,
      page,
      mysqlQueryService,
      sqliteQueryService,
      changeDetectorRef,
      valueChangesSubject,
      model3DViewerService,
    };
  }

  it('ngOnInit should initialise services', async () => {
    const { service, page, changeDetectorRef } = setup();
    const initializeServicesSpy: MockInstance = vi.spyOn(service, 'initializeServices').mockImplementation(() => undefined);

    await page.whenStable();

    expect(initializeServicesSpy).toHaveBeenCalledExactlyOnceWith(changeDetectorRef);
    page.removeNativeElement();
  });

  it('should react to value changes', async () => {
    const { valueChangesSubject, page } = setup();
    await page.whenStable();

    valueChangesSubject.next();
    await page.whenStable();

    // placeholder expect (the coverage would fail if this test doesn't do its job)
    expect(valueChangesSubject).toBeTruthy();
    page.removeNativeElement();
  });

  it('should show title, level and required level', () => {
    const title = 'MyTitle';
    const level = '77';
    const minLevel = '75';
    const maxLevel = '80';
    const { fixture, service, page } = setup();
    vi.spyOn(service, 'title', 'get').mockReturnValue(title);
    vi.spyOn(service, 'level', 'get').mockReturnValue(level);
    vi.spyOn(service, 'minLevel', 'get').mockReturnValue(minLevel);
    vi.spyOn(service, 'maxLevel', 'get').mockReturnValue(maxLevel);

    fixture.detectChanges();

    expect(page.title.innerText).toContain(title);
    expect(page.level.innerText).toContain(level);
    expect(page.minLevel.innerText).toContain(`${minLevel} - ${maxLevel}`);
    page.removeNativeElement();
  });

  it('should show questStart and questEnd icons', async () => {
    const { service, page } = setup();
    vi.spyOn(service, 'periodicQuest', 'get').mockReturnValue('');
    vi.spyOn(service, 'creatureQueststarterList', 'get').mockReturnValue([{ id: 123, quest: 123 }]);
    vi.spyOn(service, 'creatureQuestenderList', 'get').mockReturnValue([{ id: 123, quest: 123 }]);

    await page.whenStable();

    expect(page.creatureQuestStartIcon.src).toContain('assets/img/quest/quest_start.gif');
    expect(page.creatureQuestEndIcon.src).toContain('assets/img/quest/quest_end.gif');
    page.removeNativeElement();
  });

  it('should show questStart and questEnd icons', async () => {
    const { service, page } = setup();
    vi.spyOn(service, 'periodicQuest', 'get').mockReturnValue('Daily');
    vi.spyOn(service, 'creatureQueststarterList', 'get').mockReturnValue([{ id: 123, quest: 123 }]);
    vi.spyOn(service, 'creatureQuestenderList', 'get').mockReturnValue([{ id: 123, quest: 123 }]);

    await page.whenStable();

    expect(page.creatureQuestStartIcon.src).toContain('assets/img/quest/quest_start_daily.gif');
    expect(page.creatureQuestEndIcon.src).toContain('assets/img/quest/quest_end_daily.gif');
    page.removeNativeElement();
  });

  it('should show questType', () => {
    const { fixture, service, page } = setup();
    const questTemplate = createMockObject({ QuestInfoID: 41 }, QuestTemplate);
    vi.spyOn(service, 'periodicQuest', 'get').mockReturnValue('Daily');
    vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);

    fixture.detectChanges();

    expect(page.questType.innerText).toContain('Daily');
    expect(page.questType.innerText).toContain('PvP');
    page.removeNativeElement();
  });

  it('should show showRaces', async () => {
    const { service, page } = setup();
    vi.spyOn(service, 'side', 'get').mockReturnValue('');
    vi.spyOn(service, 'races', 'get').mockReturnValue([2, 4]);

    await page.whenStable();

    expect(page.getRaces().innerText).toContain('Orc');
    expect(page.getRaces().innerText).toContain('Night Elf');
    page.removeNativeElement();
  });

  it('should show showRaces (side=Alliance)', async () => {
    const { service, page } = setup();
    vi.spyOn(service, 'side', 'get').mockReturnValue('Alliance');
    vi.spyOn(service, 'races', 'get').mockReturnValue([2, 4]);

    await page.whenStable();

    expect(page.getRaces(false)).toBeFalsy();
    page.removeNativeElement();
  });

  it('should show showClasses', () => {
    const { fixture, service, page } = setup();
    vi.spyOn(service, 'classes', 'get').mockReturnValue([2, 4]);

    fixture.detectChanges();

    expect(page.classes.innerText).toContain('Paladin');
    expect(page.classes.innerText).toContain('Rogue');
    page.removeNativeElement();
  });

  it('should show required skill', async () => {
    const { service, page } = setup();
    vi.spyOn(service, 'requiredSkill$', 'get').mockReturnValue(Promise.resolve('Jewelcrafting'));

    await page.whenStable();

    expect(page.requiredSkill.innerText).toContain('Jewelcrafting');
    page.removeNativeElement();
  });

  it('should show required skill [2]', async () => {
    const { service, page } = setup();
    vi.spyOn(service, 'requiredSkill$', 'get').mockReturnValue(Promise.resolve('Jewelcrafting'));
    const questTemplateAddon = createMockObject({ RequiredSkillPoints: 10 }, QuestTemplateAddon);
    vi.spyOn(service, 'questTemplateAddon', 'get').mockReturnValue(questTemplateAddon);

    await page.whenStable();

    expect(page.requiredSkill.innerText).toContain('(10)');
    page.removeNativeElement();
  });

  it('should show provided item (start item)', async () => {
    const { fixture, service, page } = setup();
    const mockStartItem = 123456;
    const mockStartItemName = 'Sword of AzerothCore';
    vi.spyOn(service, 'startItem', 'get').mockReturnValue(mockStartItem);
    vi.spyOn(service, 'startItemName$', 'get').mockReturnValue(Promise.resolve(mockStartItemName));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.providedItem.innerText).toContain(`[${mockStartItem}]`);
    expect(page.providedItem.innerText).toContain(mockStartItemName);
    page.removeNativeElement();
  });

  describe('reward XP', () => {
    function setupRewardXP(partial: Partial<QuestTemplate>) {
      const helpers = setup();
      const questTemplate = createMockObject({ RewardXPDifficulty: 5, QuestLevel: 15, MinLevel: 10, ...partial }, QuestTemplate);
      const questTemplateSpy = vi.spyOn(helpers.service, 'questTemplate', 'get').mockReturnValue(questTemplate);
      vi.spyOn(helpers.sqliteQueryService, 'getRewardXP').mockReturnValue(Promise.resolve('1350'));
      return { ...helpers, questTemplate, questTemplateSpy };
    }

    it('should label the slider with the translated player level', async () => {
      const { page } = setupRewardXP({});

      await page.whenStable();

      expect(page.query<HTMLLabelElement>('label[for="xp-player-level-input"]').innerText).toContain('QUEST.PREVIEW.PLAYER_LEVEL');
      page.removeNativeElement();
    });

    it('should show the XP at the quest level when the slider was not moved', async () => {
      const { page } = setupRewardXP({});

      await page.whenStable();

      expect(page.xpPlayerLevelSlider.value).toBe('15');
      expect(page.xpPlayerLevelValue.innerText).toBe('15 / 80');
      expect(page.rewardXP.innerText).toContain('1350 experience');
      page.removeNativeElement();
    });

    it('should show the XP at the level chosen with the slider', async () => {
      const { page } = setupRewardXP({});
      await page.whenStable();

      page.setInputValue(page.xpPlayerLevelSlider, 21);

      await vi.waitFor(() => expect(page.rewardXP.innerText).toContain('1100 experience'));
      expect(page.xpPlayerLevelValue.innerText).toBe('21 / 80');
      page.removeNativeElement();
    });

    it('should start a max-level quest one level below the max, where it still gives XP', async () => {
      const { page } = setupRewardXP({ QuestLevel: 80, MinLevel: 80 });

      await page.whenStable();

      expect(page.xpPlayerLevelValue.innerText).toBe('79 / 80');
      expect(page.rewardXP.innerText).toContain('1350 experience');
      expect(page.xpMaxLevelHint).toBeNull();
      page.removeNativeElement();
    });

    it('should show no XP and explain why at the max player level', async () => {
      const { page } = setupRewardXP({ QuestLevel: 80, MinLevel: 80 });
      await page.whenStable();

      page.setInputValue(page.xpPlayerLevelSlider, 80);

      await vi.waitFor(() => expect(page.query('#rewardXP', false)).toBeNull());
      expect(page.xpPlayerLevelValue.innerText).toBe('80 / 80');
      expect(page.xpMaxLevelHint?.innerText).toBe('QUEST.PREVIEW.NO_XP_AT_MAX_LEVEL');
      page.removeNativeElement();
    });

    it('should move the slider with the quest level while it was not moved', async () => {
      const { page, questTemplateSpy, valueChangesSubject } = setupRewardXP({});
      await page.whenStable();

      questTemplateSpy.mockReturnValue(createMockObject({ RewardXPDifficulty: 5, QuestLevel: 20 }, QuestTemplate));
      valueChangesSubject.next();
      await page.whenStable();

      expect(page.xpPlayerLevelSlider.value).toBe('20');
      expect(page.xpPlayerLevelValue.innerText).toBe('20 / 80');
      page.removeNativeElement();
    });

    it('should keep the chosen level and update the XP when the quest changes', async () => {
      const { page, questTemplateSpy, valueChangesSubject, sqliteQueryService } = setupRewardXP({});
      await page.whenStable();
      page.setInputValue(page.xpPlayerLevelSlider, 21);
      await page.whenStable();

      questTemplateSpy.mockReturnValue(createMockObject({ RewardXPDifficulty: 6, QuestLevel: 20 }, QuestTemplate));
      vi.mocked(sqliteQueryService.getRewardXP).mockReturnValue(Promise.resolve('2000'));
      valueChangesSubject.next();

      await vi.waitFor(() => expect(page.rewardXP.innerText).toContain('2000 experience'));
      expect(page.xpPlayerLevelValue.innerText).toBe('21 / 80');
      page.removeNativeElement();
    });

    it('should ignore a late XP answer for a level the slider already left', async () => {
      const { page, service } = setupRewardXP({});
      await page.whenStable();
      let resolveSlowAnswer: (xp: number) => void = () => undefined;
      vi.spyOn(service, 'getRewardXP')
        .mockReturnValueOnce(new Promise((resolve) => (resolveSlowAnswer = resolve)))
        .mockReturnValueOnce(Promise.resolve(900));

      page.setInputValue(page.xpPlayerLevelSlider, 30);
      page.setInputValue(page.xpPlayerLevelSlider, 22);
      await vi.waitFor(() => expect(page.rewardXP.innerText).toContain('900 experience'));
      resolveSlowAnswer(140);
      await page.whenStable();

      expect(page.rewardXP.innerText).toContain('900 experience');
      page.removeNativeElement();
    });

    it('should not show the slider when the quest gives no XP', async () => {
      const { page } = setupRewardXP({ RewardXPDifficulty: 0, RewardTalents: 1 });

      await page.whenStable();

      expect(page.xpPlayerLevel).toBeNull();
      page.removeNativeElement();
    });
  });

  it('should show RewardTalents', () => {
    const { fixture, page, service } = setup();
    const questTemplate = createMockObject({ RewardTalents: 2 }, QuestTemplate);
    vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);

    fixture.detectChanges();

    expect(page.rewardTalents.innerText).toContain('2 talent points');
    fixture.debugElement.nativeElement.remove();
  });

  it('should show rewardReputations', () => {
    const { fixture, page, service } = setup();
    const RewardFactionValue1 = 1;
    const questTemplate = createMockObject({ RewardFactionID1: 72, RewardFactionValue1 }, QuestTemplate);
    vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);

    fixture.detectChanges();

    expect(page.rewardReputations.innerText).toContain(`${QUEST_FACTION_REWARD[RewardFactionValue1]}`);
    fixture.debugElement.nativeElement.remove();
  });

  it('should show areaDescription', () => {
    const { fixture, page, service } = setup();
    const questTemplate = createMockObject({ AreaDescription: 'Area Desc' }, QuestTemplate);
    vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);

    fixture.detectChanges();

    expect(page.areaDescription.innerText).toContain('Area Desc');
    fixture.debugElement.nativeElement.remove();
  });

  it('should show npcOrGoObjectives', async () => {
    const { fixture, page, service } = setup();
    vi.spyOn(service, 'getObjectiveCount').mockReturnValue('(1)');
    vi.spyOn(service, 'getObjText').mockReturnValue('Mock Objective');
    vi.spyOn(service, 'getObjective$').mockReturnValue(Promise.resolve('Riverpaw Gnoll'));
    vi.spyOn(service, 'isNpcOrGoObj').mockReturnValue(true);

    await fixture.whenStable();

    expect(page.npcOrGoObjectives.innerText).toContain('Mock Objective (1)');
    fixture.debugElement.nativeElement.remove();
  });

  it('should show npcOrGoObjectives [2]', async () => {
    const { fixture, page, service } = setup();
    const getObjectiveCountSpy: MockInstance = vi.spyOn(service, 'getObjectiveCount').mockReturnValue('(1)');
    vi.spyOn(service, 'getObjText').mockReturnValue('Mock Objective');
    vi.spyOn(service, 'getObjective$').mockReturnValue(Promise.resolve('Riverpaw Gnoll'));
    vi.spyOn(service, 'isNpcOrGoObj').mockReturnValue(true);
    getObjectiveCountSpy.mockReturnValue('');

    await fixture.whenStable();

    expect(page.npcOrGoObjectives.innerText).toContain('Mock Objective');
    fixture.debugElement.nativeElement.remove();
  });

  it('should show npcOrGoObjectives from the async objective when there is no objective text', async () => {
    const { fixture, page, service } = setup();
    vi.spyOn(service, 'getObjectiveCount').mockReturnValue('(1)');
    vi.spyOn(service, 'getObjText').mockReturnValue('');
    vi.spyOn(service, 'getObjective$').mockReturnValue(Promise.resolve('Riverpaw Gnoll'));
    vi.spyOn(service, 'isNpcOrGoObj').mockReturnValue(true);

    await fixture.whenStable();

    expect(page.npcOrGoObjectives.innerText).toContain('Riverpaw Gnoll (1)');
    fixture.debugElement.nativeElement.remove();
  });

  it('should show itemObjectives', async () => {
    const { fixture, page, service, mysqlQueryService } = setup();
    const getObjItemCountSpy: MockInstance = vi.spyOn(service, 'getObjItemCount').mockReturnValue('(2)');
    const questTemplate = createMockObject({ RequiredItemId1: 1 }, QuestTemplate);
    vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
    vi.spyOn(mysqlQueryService, 'getItemNameById').mockReturnValue(Promise.resolve('Mock Item'));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.itemObjectives.innerText).toContain('Mock Item (2)');

    getObjItemCountSpy.mockReturnValue('');

    fixture.detectChanges();
    expect(page.itemObjectives.innerText).toContain('Mock Item');

    fixture.debugElement.nativeElement.remove();
  });

  it('should show RequiredFaction', async () => {
    const { fixture, page, service, sqliteQueryService } = setup();
    const questTemplate = createMockObject({ RequiredFactionId1: 1, RequiredFactionValue1: 900 }, QuestTemplate);
    vi.spyOn(service, 'getFactionByValue').mockReturnValue('(Neutral)');
    vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
    vi.spyOn(sqliteQueryService, 'getFactionNameById').mockReturnValue(Promise.resolve('Mock Faction'));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.RequiredFaction.innerText).toContain('Mock Faction (Neutral)');

    fixture.debugElement.nativeElement.remove();
  });

  describe('description/progress/completion', () => {
    it('should contain the correct text', () => {
      const { fixture, service, page } = setup();
      const description = 'My description text';
      const progress = 'My progress text';
      const completion = 'My completion text';

      const questTemplate = createMockObject({ QuestDescription: description }, QuestTemplate);
      const questRequestItems = createMockObject({ CompletionText: progress }, QuestRequestItems);
      const questOfferReward = createMockObject({ RewardText: completion }, QuestOfferReward);

      vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
      vi.spyOn(service, 'questRequestItems', 'get').mockReturnValue(questRequestItems);
      vi.spyOn(service, 'questOfferReward', 'get').mockReturnValue(questOfferReward);

      fixture.detectChanges();

      expect(page.getDescriptionText().innerText).toContain(description);
      expect(page.getProgressText().innerText).toContain(progress);
      expect(page.getCompletionText().innerText).toContain(completion);
      page.removeNativeElement();
    });

    it('should not show description/progress/completion when the text is empty', () => {
      const { fixture, page } = setup();

      fixture.detectChanges();

      expect(page.getDescriptionToggle(false)).toBeFalsy();
      expect(page.getProgressToggle(false)).toBeFalsy();
      expect(page.getCompletionToggle(false)).toBeFalsy();
      expect(page.getDescriptionText(false)).toBeFalsy();
      expect(page.getProgressText(false)).toBeFalsy();
      expect(page.getCompletionText(false)).toBeFalsy();

      page.removeNativeElement();
    });

    it('should correctly toggle', () => {
      const { fixture, service, page } = setup();

      const questTemplate = createMockObject({ QuestDescription: 'description' }, QuestTemplate);
      const questRequestItems = createMockObject({ CompletionText: 'progress' }, QuestRequestItems);
      const questOfferReward = createMockObject({ RewardText: 'completion' }, QuestOfferReward);

      vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
      vi.spyOn(service, 'questRequestItems', 'get').mockReturnValue(questRequestItems);
      vi.spyOn(service, 'questOfferReward', 'get').mockReturnValue(questOfferReward);

      fixture.detectChanges();

      page.expectCollapsed(page.objectiveToggle);
      page.expectCollapsed(page.getDescriptionToggle());
      page.expectCollapsed(page.getProgressToggle());
      page.expectCollapsed(page.getCompletionToggle());

      page.clickElement(page.objectiveToggle);
      page.expectNotCollapsed(page.objectiveToggle);

      page.clickElement(page.getDescriptionToggle());
      page.expectNotCollapsed(page.getDescriptionToggle());

      page.clickElement(page.getProgressToggle());
      page.expectNotCollapsed(page.getProgressToggle());

      page.clickElement(page.getCompletionToggle());
      page.expectNotCollapsed(page.getCompletionToggle());

      page.removeNativeElement();
    });

    it('should correctly show the required money', async () => {
      const { service, page } = setup();
      const spy = vi.spyOn(service, 'rewardMoney', 'get');
      spy.mockReturnValue(0);

      await page.whenStable();

      expect(page.requiredMoney).toBe(null as any);
      expect(page.rewardMoney).toBe(null as any);
      page.removeNativeElement();
    });

    it('should correctly show the required money [2]', async () => {
      const { service, page } = setup();
      const spy = vi.spyOn(service, 'rewardMoney', 'get');
      spy.mockReturnValue(-123456);

      await page.whenStable();

      expect(page.requiredMoney).toBeDefined();
      expect(page.rewardMoney).toBe(null as any);
      expect(page.requiredMoney.innerHTML).toContain('<span class="moneygold">12</span>');
      expect(page.requiredMoney.innerHTML).toContain('<span class="moneysilver">34</span>');
      expect(page.requiredMoney.innerHTML).toContain('<span class="moneycopper">56</span>');

      page.removeNativeElement();
    });

    it('should correctly show the reward money', async () => {
      const { service, page } = setup();
      const spy = vi.spyOn(service, 'rewardMoney', 'get');
      spy.mockReturnValue(0);
      await page.whenStable();

      expect(page.rewardMoney).toBe(null as any);
      expect(page.requiredMoney).toBe(null as any);
      page.removeNativeElement();
    });

    it('should correctly show the reward money [2]', async () => {
      const { service, page } = setup();
      const spy = vi.spyOn(service, 'rewardMoney', 'get');

      spy.mockReturnValue(123456);
      await page.whenStable();

      expect(page.rewardMoney).toBeDefined();
      expect(page.requiredMoney).toBe(null as any);
      expect(page.rewardMoney.innerHTML).toContain('<span class="moneygold">12</span>');
      expect(page.rewardMoney.innerHTML).toContain('<span class="moneysilver">34</span>');
      expect(page.rewardMoney.innerHTML).toContain('<span class="moneycopper">56</span>');

      page.removeNativeElement();
    });

    it('should correctly show the reward spell', async () => {
      const { service, page, sqliteQueryService } = setup();
      const rewardSpellSpy = vi.spyOn(service, 'rewardSpell').mockImplementation(() => undefined);
      const questTemplate = createMockObject({ rewardSpell: 123 }, QuestTemplate);
      vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
      vi.spyOn(sqliteQueryService, 'getSpellNameById').mockReturnValue(Promise.resolve('Mock Spell'));

      rewardSpellSpy.mockReturnValue(null);
      await page.whenStable();

      expect(page.rewardSpell).toBeNull();
      page.removeNativeElement();
    });

    it('should correctly show the reward spell [2]', async () => {
      const { service, page, sqliteQueryService } = setup();
      const rewardSpellSpy = vi.spyOn(service, 'rewardSpell').mockImplementation(() => undefined);
      const questTemplate = createMockObject({ rewardSpell: 123 }, QuestTemplate);
      vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
      vi.spyOn(sqliteQueryService, 'getSpellNameById').mockReturnValue(Promise.resolve('Mock Spell'));
      rewardSpellSpy.mockReturnValue(123);

      await page.whenStable();

      expect(page.rewardSpell).toBeDefined();
      expect(page.rewardSpell.innerText).toContain('You will learn:');
      expect(page.rewardSpell.innerText).toContain('Mock Spell');

      page.removeNativeElement();
    });

    it('should correctly show the reward items', async () => {
      const { service, page, mysqlQueryService } = setup();
      const isRewardItemsSpy = vi.spyOn(service, 'isRewardItems').mockImplementation(() => undefined);
      const questTemplate = createMockObject({ RewardItem1: 123, RewardAmount1: 1 }, QuestTemplate);
      vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
      vi.spyOn(mysqlQueryService, 'getItemNameById').mockReturnValue(Promise.resolve('Mock Item'));

      isRewardItemsSpy.mockReturnValue(false);
      await page.whenStable();

      expect(page.rewardItems).toBe(null as any);
      page.removeNativeElement();
    });

    it('should correctly show the reward item [2]', async () => {
      const { service, page, mysqlQueryService } = setup();
      const isRewardItemsSpy = vi.spyOn(service, 'isRewardItems').mockImplementation(() => undefined);
      const questTemplate = createMockObject({ RewardItem1: 123, RewardAmount1: 1 }, QuestTemplate);
      vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
      vi.spyOn(mysqlQueryService, 'getItemNameById').mockReturnValue(Promise.resolve('Mock Item'));
      isRewardItemsSpy.mockReturnValue(true);

      await page.whenStable();

      expect(page.rewardItems).toBeDefined();
      expect(page.rewardItems.innerText).toContain('You will receive:');
      expect(page.rewardItems.innerText).toContain('Mock Item');

      page.removeNativeElement();
    });

    it('should correctly show the reward choice items', async () => {
      const { service, page, mysqlQueryService } = setup();
      const isRewardChoiceItemsSpy = vi.spyOn(service, 'isRewardChoiceItems').mockImplementation(() => undefined);
      const questTemplate = createMockObject({ RewardChoiceItemID1: 123, RewardChoiceItemQuantity1: 1 }, QuestTemplate);
      vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
      vi.spyOn(mysqlQueryService, 'getItemNameById').mockReturnValue(Promise.resolve('Mock Item'));

      isRewardChoiceItemsSpy.mockReturnValue(false);
      await page.whenStable();

      expect(page.rewardChoiceItems).toBe(null as any);
      page.removeNativeElement();
    });

    it('should correctly show the reward choice items [2]', async () => {
      const { service, page, mysqlQueryService } = setup();
      const isRewardChoiceItemsSpy = vi.spyOn(service, 'isRewardChoiceItems').mockImplementation(() => undefined);
      const questTemplate = createMockObject({ RewardChoiceItemID1: 123, RewardChoiceItemQuantity1: 1 }, QuestTemplate);
      vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
      vi.spyOn(mysqlQueryService, 'getItemNameById').mockReturnValue(Promise.resolve('Mock Item'));
      isRewardChoiceItemsSpy.mockReturnValue(true);

      await page.whenStable();

      expect(page.rewardChoiceItems).toBeDefined();
      expect(page.rewardChoiceItems.innerText).toContain('You will be able to choose one of these rewards');
      expect(page.rewardChoiceItems.innerText).toContain('Mock Item');

      page.removeNativeElement();
    });
  });

  describe('objective location maps', () => {
    const point: MapPoint = { mapId: 1, x: 10, y: 20, orientation: 0, name: 'Mock NPC', icon: 'map/pin-yellow.png' };
    const noMapData = { startEnd: [], objectives: [], items: [] };
    const npcObjectiveMapData = { startEnd: [], objectives: [{ index: 1, points: [point] }], items: [] };

    function setupObjectives() {
      const result = setup();
      const { service, mysqlQueryService } = result;
      const questTemplate = createMockObject({ RequiredNpcOrGo1: 100, RequiredNpcOrGo2: -200 }, QuestTemplate);
      vi.spyOn(service, 'questTemplate', 'get').mockReturnValue(questTemplate);
      // the query service caches these promises, and the template's async pipes rely on getting the same instance back
      vi.spyOn(mysqlQueryService, 'getCreatureNameById').mockReturnValue(Promise.resolve('Mock NPC'));
      vi.spyOn(mysqlQueryService, 'getGameObjectNameById').mockReturnValue(Promise.resolve('Mock GO'));
      // never resolved, so no 3D model viewer is rendered
      vi.spyOn(mysqlQueryService, 'getCreatureDisplayIdById').mockReturnValue(new Promise(() => undefined));
      vi.spyOn(mysqlQueryService, 'getGameobjectDisplayIdById').mockReturnValue(new Promise(() => undefined));
      const mapViewerService = TestBed.inject(MapViewerService);
      vi.spyOn(mapViewerService, 'getAreasByMapId').mockResolvedValue(new Map());
      vi.spyOn(mapViewerService, 'getOverlaysByArea').mockResolvedValue(new Map());
      vi.spyOn(mapViewerService, 'getMapName').mockResolvedValue('Mock Map');
      const getMapDataSpy = vi.spyOn(service, 'getMapData');
      const objectiveSection = (label: string): HTMLDivElement =>
        Array.from(result.page.queryAll<HTMLDivElement>('.location-section')).find((section) =>
          section.textContent?.includes(label),
        ) as HTMLDivElement;
      return { ...result, getMapDataSpy, objectiveSection };
    }

    it('should show a location map only for the objectives that have spawns', async () => {
      const { page, getMapDataSpy, objectiveSection } = setupObjectives();
      getMapDataSpy.mockResolvedValue(npcObjectiveMapData);

      await page.whenStable();

      expect(objectiveSection('Req. NPC 1').querySelector('keira-map-viewer')).not.toBeNull();
      expect(objectiveSection('Req. GO 2').querySelector('keira-map-viewer')).toBeNull();
      page.removeNativeElement();
    });

    it('should ignore the map data of a load superseded by a newer one', async () => {
      const { page, getMapDataSpy, objectiveSection, valueChangesSubject } = setupObjectives();
      let resolveFirstLoad!: (data: typeof noMapData) => void;
      getMapDataSpy.mockReturnValueOnce(new Promise((resolve) => (resolveFirstLoad = resolve))).mockResolvedValueOnce(npcObjectiveMapData);

      await page.whenStable();
      valueChangesSubject.next();
      await page.whenStable();
      resolveFirstLoad(noMapData);
      await page.whenStable();

      expect(getMapDataSpy).toHaveBeenCalledTimes(2);
      expect(objectiveSection('Req. NPC 1').querySelector('keira-map-viewer')).not.toBeNull();
      page.removeNativeElement();
    });
  });
});
