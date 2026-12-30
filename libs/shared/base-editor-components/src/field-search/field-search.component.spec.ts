import { vi } from 'vitest';
import { Component, viewChild, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideLocationMocks } from '@angular/common/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { ElectronService } from '@keira/shared/common-services';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { FieldSearchComponent } from './field-search.component';

describe(FieldSearchComponent.name, () => {
  @Component({
    template: `<keira-field-search />`,
    imports: [FieldSearchComponent],
  })
  class TestHostComponent {
    readonly child = viewChild.required(FieldSearchComponent);
  }

  class Page extends PageObject<TestHostComponent> {
    get box(): HTMLElement | null {
      return this.query<HTMLElement>('.field-search', false);
    }
    get input(): HTMLInputElement {
      return this.query<HTMLInputElement>('#field-search-input');
    }
    get count(): HTMLElement | null {
      return this.query<HTMLElement>('#field-search-count', false);
    }
    get closeBtn(): HTMLButtonElement {
      return this.query<HTMLButtonElement>('#field-search-close-btn');
    }
  }

  let pageContent: HTMLElement;
  let editForm: HTMLElement;
  let entryGroup: HTMLElement;
  let nameGroup: HTMLElement;
  let looseLabel: HTMLElement;
  let scrollIntoView: ReturnType<typeof vi.fn>;
  let isElectron: boolean;
  const ipcRenderer = { on: vi.fn(), removeListener: vi.fn() };

  beforeEach(() => {
    isElectron = false;
    ipcRenderer.on.mockClear();
    ipcRenderer.removeListener.mockClear();

    TestBed.configureTestingModule({
      imports: [FieldSearchComponent, TestHostComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        provideRouter([{ path: 'other-editor', children: [] }]),
        provideLocationMocks(),
        { provide: ElectronService, useValue: { isElectron: () => isElectron, ipcRenderer } },
      ],
    }).compileComponents();

    pageContent = document.createElement('main');
    pageContent.className = 'page-content';
    editForm = document.createElement('form');
    editForm.className = 'edit-form';

    entryGroup = document.createElement('div');
    entryGroup.className = 'form-group';
    entryGroup.innerHTML = '<label class="control-label" for="entry">entry</label>';

    nameGroup = document.createElement('div');
    nameGroup.className = 'form-group';
    nameGroup.innerHTML = '<label class="control-label" for="name">name</label>';

    looseLabel = document.createElement('label');
    looseLabel.className = 'control-label';
    looseLabel.textContent = 'orphan';

    editForm.append(entryGroup, nameGroup, looseLabel);
    pageContent.append(editForm);
    document.body.append(pageContent);

    // vi.spyOn can't override these on jsdom; assign them directly instead.
    scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    HTMLElement.prototype.getClientRects = vi.fn(() => [{} as DOMRect] as unknown as DOMRectList);

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { FIELD_SEARCH: { MATCHES: '{{count}} found' } });
    translate.use('en');
  });

  afterEach(() => {
    pageContent.remove();
    document.body.classList.remove('modal-open');
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    delete (HTMLElement.prototype as { getClientRects?: unknown }).getClientRects;
  });

  const setup = () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    const host = fixture.componentInstance;
    const page = new Page(fixture);
    page.detectChanges();
    return { fixture, host, page };
  };

  const pressFind = (init: KeyboardEventInit = { ctrlKey: true }): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key: 'f', bubbles: true, cancelable: true, ...init });
    document.body.dispatchEvent(event);
    return event;
  };

  const setupOpened = () => {
    const result = setup();
    pressFind();
    result.page.detectChanges();
    return result;
  };

  const MATCH_CLASS = 'keira-field-search-match';

  it('should be created', () => {
    const { page } = setup();
    expect(page).toBeTruthy();
  });

  it('should show the close button but no count while the term is empty', () => {
    const { page } = setupOpened();
    expect(page.count).toBeFalsy();
    expect(page.closeBtn.getAttribute('aria-label')).toBe('FIELD_SEARCH.CLOSE');
  });

  it('should highlight only the .form-group of a matching label (case-insensitive), and scroll it into view', () => {
    const { page } = setupOpened();

    page.setInputValue(page.input, 'ENT');
    page.detectChanges();

    expect(entryGroup.classList).toContain(MATCH_CLASS);
    expect(nameGroup.classList).not.toContain(MATCH_CLASS);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts).toEqual([entryGroup.querySelector('.control-label')]);
  });

  it('should scroll to the first rendered match, skipping one hidden inside e.g. an inactive tab', () => {
    const { page } = setupOpened();
    entryGroup.querySelector('.control-label')!.getClientRects = vi.fn(() => [] as unknown as DOMRectList);

    page.setInputValue(page.input, 'e');
    page.detectChanges();

    expect(entryGroup.classList).toContain(MATCH_CLASS);
    expect(scrollIntoView.mock.contexts).toEqual([nameGroup.querySelector('.control-label')]);
  });

  it('should highlight the label itself when it has no .form-group ancestor', () => {
    const { page } = setupOpened();

    page.setInputValue(page.input, 'orphan');
    page.detectChanges();

    expect(looseLabel.classList).toContain(MATCH_CLASS);
  });

  it('should show the match count once there is a term', () => {
    const { page } = setupOpened();

    page.setInputValue(page.input, 'e');
    page.detectChanges();

    expect(page.count?.textContent).toContain('2 found');
    expect(scrollIntoView.mock.contexts).toEqual([entryGroup.querySelector('.control-label')]);
  });

  it('should show a count of 0 when nothing matches', () => {
    const { page } = setupOpened();

    page.setInputValue(page.input, 'does-not-exist');
    page.detectChanges();

    expect(entryGroup.classList).not.toContain(MATCH_CLASS);
    expect(nameGroup.classList).not.toContain(MATCH_CLASS);
    expect(page.count?.textContent).toContain('0 found');
  });

  it('should re-run the search (clearing stale highlights first) on every keystroke', () => {
    const { page } = setupOpened();

    page.setInputValue(page.input, 'entry');
    page.detectChanges();
    expect(entryGroup.classList).toContain(MATCH_CLASS);

    page.setInputValue(page.input, 'name');
    page.detectChanges();
    expect(entryGroup.classList).not.toContain(MATCH_CLASS);
    expect(nameGroup.classList).toContain(MATCH_CLASS);
  });

  const closeActions: [string, (page: Page) => void][] = [
    ['clicking the X', (page) => page.clickElement(page.closeBtn)],
    [
      'pressing Escape in the box',
      (page) => {
        page.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        page.detectChanges();
      },
    ],
  ];

  for (const [name, closeBox] of closeActions) {
    it(`${name} should hide the box, remove every highlight and give the focus back`, () => {
      const field = document.createElement('input');
      entryGroup.append(field);
      field.focus();
      const { page } = setupOpened();
      expect(document.activeElement).toBe(page.input);

      page.setInputValue(page.input, 'entry');
      page.detectChanges();
      expect(entryGroup.classList).toContain(MATCH_CLASS);

      closeBox(page);

      expect(page.box).toBeFalsy();
      expect(entryGroup.classList).not.toContain(MATCH_CLASS);
      expect(document.activeElement).toBe(field);

      pressFind();
      page.detectChanges();
      expect(page.input.value).toBe('');
      expect(page.count).toBeFalsy();
    });
  }

  it('destroying the component should remove any leftover highlight', () => {
    const { page, fixture } = setupOpened();

    page.setInputValue(page.input, 'entry');
    page.detectChanges();
    expect(entryGroup.classList).toContain(MATCH_CLASS);

    fixture.destroy();

    expect(entryGroup.classList).not.toContain(MATCH_CLASS);
  });

  it('navigating to another editor should keep the box open, clear the term and remove every highlight', async () => {
    const { page, fixture } = setupOpened();

    page.setInputValue(page.input, 'entry');
    page.detectChanges();
    expect(entryGroup.classList).toContain(MATCH_CLASS);

    await TestBed.inject(Router).navigateByUrl('/other-editor');
    await fixture.whenStable();

    expect(page.input.value).toBe('');
    expect(entryGroup.classList).not.toContain(MATCH_CLASS);
    expect(page.count).toBeFalsy();
  });

  it('should be hidden at first', () => {
    const { page } = setup();
    expect(page.box).toBeFalsy();
  });

  it('should select the text when it is already open, and still give the focus back to the field used before', () => {
    const field = document.createElement('input');
    entryGroup.append(field);
    field.focus();
    const { page } = setupOpened();
    page.setInputValue(page.input, 'entry');
    page.input.setSelectionRange(5, 5);

    pressFind();
    page.detectChanges();

    expect(document.activeElement).toBe(page.input);
    expect([page.input.selectionStart, page.input.selectionEnd]).toEqual([0, 5]);

    page.clickElement(page.closeBtn);
    expect(document.activeElement).toBe(field);
  });

  it('should give the focus back to the field used last while the box was open', () => {
    const [first, last] = [document.createElement('input'), document.createElement('input')];
    entryGroup.append(first);
    nameGroup.append(last);
    first.focus();
    const { page } = setupOpened();

    last.focus();
    page.closeBtn.focus();
    page.clickElement(page.closeBtn);

    expect(document.activeElement).toBe(last);
  });

  it('should close without giving the focus to anything when nothing had it before', () => {
    const { page } = setupOpened();

    page.clickElement(page.closeBtn);

    expect(page.box).toBeFalsy();
    expect(document.activeElement).toBe(document.body);
  });

  it('should hide on a page without editor fields, and come back with the next editor', () => {
    const { page, fixture } = setupOpened();

    editForm.remove();
    fixture.componentRef.changeDetectorRef.markForCheck();
    page.detectChanges();
    page.detectChanges();
    expect(page.box).toBeFalsy();

    pageContent.append(editForm);
    fixture.componentRef.changeDetectorRef.markForCheck();
    page.detectChanges();
    page.detectChanges();
    expect(page.box).toBeTruthy();
  });

  describe('Ctrl+F in a browser', () => {
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { ctrlKey: true, key: 'F' }, { ctrlKey: true, key: 'а', code: 'KeyF' }]) {
      it(`should open the box instead of the browser's own search (${JSON.stringify(init)})`, () => {
        const { page } = setup();

        const event = pressFind(init);
        page.detectChanges();

        expect(event.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(page.input);
      });
    }

    for (const init of [
      {},
      { ctrlKey: true, altKey: true },
      { ctrlKey: true, shiftKey: true },
      { ctrlKey: true, key: 'g' },
      { ctrlKey: true, key: 'u', code: 'KeyF' },
    ]) {
      it(`should ignore other keys (${JSON.stringify(init)})`, () => {
        const { page } = setup();

        const event = pressFind(init);
        page.detectChanges();

        expect(event.defaultPrevented).toBe(false);
        expect(page.box).toBeFalsy();
      });
    }

    it('should leave the event alone when something else handled it', () => {
      const { page } = setup();
      document.body.addEventListener('keydown', (event) => event.preventDefault(), { once: true });

      pressFind();
      page.detectChanges();

      expect(page.box).toBeFalsy();
    });

    it("should keep the browser's own search on a page whose labels are not editor fields", () => {
      editForm.classList.remove('edit-form');
      const { page } = setup();

      const event = pressFind();
      page.detectChanges();

      expect(event.defaultPrevented).toBe(false);
      expect(page.box).toBeFalsy();
    });

    it('should not open the box under a modal', () => {
      document.body.classList.add('modal-open');
      const { page } = setup();

      const event = pressFind();
      page.detectChanges();

      expect(event.defaultPrevented).toBe(false);
      expect(page.box).toBeFalsy();
    });

    it('should stop listening once destroyed', () => {
      const { fixture } = setup();
      fixture.destroy();
      expect(pressFind().defaultPrevented).toBe(false);
    });
  });

  describe('Find in the Electron menu', () => {
    beforeEach(() => (isElectron = true));

    it('should open the box and leave the key to the menu', () => {
      const { page } = setup();

      expect(pressFind().defaultPrevented).toBe(false);
      page.detectChanges();
      expect(page.box).toBeFalsy();

      const [channel, listener] = ipcRenderer.on.mock.calls[0];
      expect(channel).toBe('field-search:find');
      listener();
      page.detectChanges();

      expect(document.activeElement).toBe(page.input);
    });

    it('should stop listening once destroyed', () => {
      const { fixture } = setup();
      const [channel, listener] = ipcRenderer.on.mock.calls[0];

      fixture.destroy();

      expect(ipcRenderer.removeListener).toHaveBeenCalledWith(channel, listener);
    });
  });
});
