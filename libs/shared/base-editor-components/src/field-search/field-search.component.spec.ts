import { vi } from 'vitest';
import { Component, viewChild, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideLocationMocks } from '@angular/common/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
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

    // jsdom does not implement scrollIntoView at all.
    scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
  });

  afterEach(() => {
    pageContent.remove();
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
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

  it('should highlight the label itself when it has no .form-group ancestor', () => {
    const { page } = setup();

    page.setInputValue(page.input, 'orphan');
    page.detectChanges();

    expect(looseLabel.classList).toContain(MATCH_CLASS);
  });

  it('should show the match count and the clear button once there is a term', () => {
    const { page, host } = setup();

    page.setInputValue(page.input, 'e');
    page.detectChanges();

    expect(page.count).toBeTruthy();
    expect(host.child().matchCount()).toBe(2);
    expect(page.clearBtn).toBeTruthy();
    // the first match (entry), not the last (name), is the one scrolled into view
    expect(scrollIntoView.mock.contexts).toEqual([entryGroup.querySelector('.control-label')]);
  });

  it('should show a count of 0 when nothing matches', () => {
    const { page, host } = setup();

    page.setInputValue(page.input, 'does-not-exist');
    page.detectChanges();

    expect(entryGroup.classList).not.toContain(MATCH_CLASS);
    expect(nameGroup.classList).not.toContain(MATCH_CLASS);
    expect(host.child().matchCount()).toBe(0);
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
