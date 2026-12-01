import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { MpqPromptModalComponent } from './mpq-prompt-modal.component';

class MpqPromptPage extends PageObject<MpqPromptModalComponent> {
  get input(): HTMLInputElement {
    return this.getDebugElementByTestId<HTMLInputElement>('prompt-input').nativeElement;
  }
  button(id: string): HTMLButtonElement {
    return this.getDebugElementByTestId<HTMLButtonElement>(id).nativeElement;
  }
  type(value: string): void {
    this.input.value = value;
    this.input.dispatchEvent(new Event('input'));
    this.detectChanges();
  }
}

describe('MpqPromptModalComponent', () => {
  function setup(state: Partial<MpqPromptModalComponent> = {}) {
    TestBed.configureTestingModule({
      imports: [MpqPromptModalComponent, TranslateTestingModule],
      providers: [provideZonelessChangeDetection(), BsModalRef],
    });
    const hide = vi.spyOn(TestBed.inject(BsModalRef), 'hide').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(MpqPromptModalComponent);
    Object.assign(fixture.componentInstance, { title: 'Rename', label: 'New path', value: 'a.txt', ...state });
    fixture.detectChanges();
    const closed = vi.fn();
    fixture.componentInstance.onClose.subscribe(closed);
    return { page: new MpqPromptPage(fixture), hide, closed };
  }

  it('shows the title, label and value, and emits the edited value on OK', () => {
    const { page, hide, closed } = setup({ hint: 'Use backslashes' });

    expect(page.query('.modal-title').textContent).toBe('Rename');
    expect(page.query('label').textContent).toContain('New path');
    expect(page.getDebugElementByTestId('prompt-hint').nativeElement.textContent).toContain('Use backslashes');
    expect(page.input.value).toBe('a.txt');
    page.type('Sub\\b.txt');
    page.button('prompt-ok').click();

    expect(closed).toHaveBeenCalledWith('Sub\\b.txt');
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('submits on Enter, and not without a value', () => {
    const { page, closed } = setup();
    page.type('  ');

    expect(page.button('prompt-ok').disabled).toBe(true);
    page.query('form').dispatchEvent(new Event('submit'));
    expect(closed).not.toHaveBeenCalled();
    expect(page.getDebugElementByTestId('prompt-hint', false)).toBeFalsy();

    page.type('b.txt');
    page.query('form').dispatchEvent(new Event('submit'));
    expect(closed).toHaveBeenCalledWith('b.txt');
  });

  it('accepts an empty value when allowed (the archive root)', () => {
    const { page, closed } = setup({ allowEmpty: true, value: '' });

    page.button('prompt-ok').click();

    expect(closed).toHaveBeenCalledWith('');
  });

  it.each(['prompt-cancel', 'prompt-close'])('emits undefined on %s', (id) => {
    const { page, hide, closed } = setup();

    page.button(id).click();

    expect(closed).toHaveBeenCalledWith(undefined);
    expect(hide).toHaveBeenCalledTimes(1);
  });
});
