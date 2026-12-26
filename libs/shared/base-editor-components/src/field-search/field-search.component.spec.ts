import { vi } from 'vitest';
import { Component, viewChild, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideLocationMocks } from '@angular/common/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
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
    get input(): HTMLInputElement {
      return this.query<HTMLInputElement>('#field-search-input');
    }
    get count(): HTMLElement | null {
      return this.query<HTMLElement>('#field-search-count', false);
    }
    get clearBtn(): HTMLButtonElement | null {
      return this.query<HTMLButtonElement>('#field-search-clear-btn', false);
    }
  }

  let pageContent: HTMLElement;
  let entryGroup: HTMLElement;
  let nameGroup: HTMLElement;
  let looseLabel: HTMLElement;
  let scrollIntoView: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FieldSearchComponent, TestHostComponent, TranslateTestingModule],
      providers: [
        provideZonelessChangeDetection(),
        provideNoopAnimations(),
        provideRouter([{ path: 'other-editor', children: [] }]),
        provideLocationMocks(),
      ],
    }).compileComponents();

    pageContent = document.createElement('main');
    pageContent.className = 'page-content';

    entryGroup = document.createElement('div');
    entryGroup.className = 'form-group';
    entryGroup.innerHTML = '<label class="control-label" for="entry">entry</label>';

    nameGroup = document.createElement('div');
    nameGroup.className = 'form-group';
    nameGroup.innerHTML = '<label class="control-label" for="name">name</label>';

    looseLabel = document.createElement('label');
    looseLabel.className = 'control-label';
    looseLabel.textContent = 'orphan';

    pageContent.append(entryGroup, nameGroup, looseLabel);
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

  const MATCH_CLASS = 'keira-field-search-match';

  it('should be created', () => {
    const { page } = setup();
    expect(page).toBeTruthy();
  });

  it('should show neither the count nor the clear button while the term is empty', () => {
    const { page } = setup();
    expect(page.count).toBeFalsy();
    expect(page.clearBtn).toBeFalsy();
  });

  it('should highlight only the .form-group of a matching label (case-insensitive), and scroll it into view', () => {
    const { page } = setup();

    page.setInputValue(page.input, 'ENT');
    page.detectChanges();

    expect(entryGroup.classList).toContain(MATCH_CLASS);
    expect(nameGroup.classList).not.toContain(MATCH_CLASS);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts).toEqual([entryGroup.querySelector('.control-label')]);
  });

  it('should scroll to the first rendered match, skipping one hidden inside e.g. an inactive tab', () => {
    const { page } = setup();
    entryGroup.querySelector('.control-label')!.getClientRects = vi.fn(() => [] as unknown as DOMRectList);

    page.setInputValue(page.input, 'e');
    page.detectChanges();

    expect(entryGroup.classList).toContain(MATCH_CLASS);
    expect(scrollIntoView.mock.contexts).toEqual([nameGroup.querySelector('.control-label')]);
  });

  it('should highlight the label itself when it has no .form-group ancestor', () => {
    const { page } = setup();

    page.setInputValue(page.input, 'orphan');
    page.detectChanges();

    expect(looseLabel.classList).toContain(MATCH_CLASS);
  });

  it('should show the match count and the clear button once there is a term', () => {
    const { page } = setup();

    page.setInputValue(page.input, 'e');
    page.detectChanges();

    expect(page.count?.textContent).toContain('2 found');
    expect(page.clearBtn).toBeTruthy();
    expect(scrollIntoView.mock.contexts).toEqual([entryGroup.querySelector('.control-label')]);
  });

  it('should show a count of 0 when nothing matches', () => {
    const { page } = setup();

    page.setInputValue(page.input, 'does-not-exist');
    page.detectChanges();

    expect(entryGroup.classList).not.toContain(MATCH_CLASS);
    expect(nameGroup.classList).not.toContain(MATCH_CLASS);
    expect(page.count?.textContent).toContain('0 found');
  });

  it('should re-run the search (clearing stale highlights first) on every keystroke', () => {
    const { page } = setup();

    page.setInputValue(page.input, 'entry');
    page.detectChanges();
    expect(entryGroup.classList).toContain(MATCH_CLASS);

    page.setInputValue(page.input, 'name');
    page.detectChanges();
    expect(entryGroup.classList).not.toContain(MATCH_CLASS);
    expect(nameGroup.classList).toContain(MATCH_CLASS);
  });

  it('clicking the clear button should reset the term and remove every highlight', async () => {
    const { page } = setup();

    page.setInputValue(page.input, 'entry');
    page.detectChanges();
    expect(entryGroup.classList).toContain(MATCH_CLASS);

    page.clickElement(page.clearBtn!);
    await page.whenStable(); // NgModel writes the model -> view value back in a microtask

    expect(page.input.value).toBe('');
    expect(entryGroup.classList).not.toContain(MATCH_CLASS);
    expect(page.count).toBeFalsy();
  });

  it('destroying the component should remove any leftover highlight', () => {
    const { page, fixture } = setup();

    page.setInputValue(page.input, 'entry');
    page.detectChanges();
    expect(entryGroup.classList).toContain(MATCH_CLASS);

    fixture.destroy();

    expect(entryGroup.classList).not.toContain(MATCH_CLASS);
  });

  it('navigating to another editor should clear the term and remove every highlight', async () => {
    const { page, fixture } = setup();

    page.setInputValue(page.input, 'entry');
    page.detectChanges();
    expect(entryGroup.classList).toContain(MATCH_CLASS);

    await TestBed.inject(Router).navigateByUrl('/other-editor');
    await fixture.whenStable();

    expect(page.input.value).toBe('');
    expect(entryGroup.classList).not.toContain(MATCH_CLASS);
    expect(page.count).toBeFalsy();
  });
});
