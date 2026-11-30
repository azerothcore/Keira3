import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { MpqFileEntry } from '../worker/mpq-protocol';
import { MpqFileListComponent, ROW_HEIGHT } from './mpq-file-list.component';

class MpqFileListPage extends PageObject<MpqFileListComponent> {
  names(): string[] {
    return this.getAllDebugElementsByTestId('file-name').map((name) => name.nativeElement.textContent.trim());
  }
  rows(): HTMLElement[] {
    return this.getAllDebugElementsByTestId('file-row').map((row) => row.nativeElement);
  }
  byTestId<T extends HTMLElement>(id: string): T {
    return this.getDebugElementByTestId<T>(id).nativeElement;
  }
  scroll(top: number): void {
    const viewport = this.byTestId('viewport');
    viewport.scrollTop = top;
    viewport.dispatchEvent(new Event('scroll'));
    this.detectChanges();
  }
}

describe('MpqFileListComponent', () => {
  const entry = (name: string, size: number, compressedSize: number, flags = 0): MpqFileEntry => ({ name, size, compressedSize, flags });
  const files = [entry('Dir\\b.txt', 2048, 100, 0x80000200), entry('Dir\\a.txt', 10, 300), entry('Dir\\C.txt', 500, 200, 0x84010200)];

  function setup(inputs: Partial<{ files: MpqFileEntry[]; fullPath: boolean; selected: Set<string>; focused: string }> = {}) {
    TestBed.configureTestingModule({
      imports: [MpqFileListComponent, TranslateTestingModule],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(MpqFileListComponent);
    const { componentRef } = fixture;
    componentRef.setInput('files', inputs.files ?? files);
    componentRef.setInput('selected', inputs.selected ?? new Set());
    componentRef.setInput('fullPath', inputs.fullPath ?? false);
    componentRef.setInput('focused', inputs.focused);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const toggled = vi.fn();
    const toggledAll = vi.fn();
    const focused = vi.fn();
    component.toggled.subscribe(toggled);
    component.toggledAll.subscribe(toggledAll);
    component.focusedChange.subscribe(focused);
    return { fixture, page: new MpqFileListPage(fixture), toggled, toggledAll, focused };
  }

  it('lists names sorted, with sizes and flags', () => {
    const { page } = setup({ focused: 'Dir\\C.txt' });

    expect(page.names()).toEqual(['a.txt', 'b.txt', 'C.txt']);
    const [, b, c] = page.rows();
    expect(b.textContent).toContain('2.0 KB');
    expect(b.textContent).toContain('100 B');
    expect(b.textContent).toContain('MPQ_EDITOR.FLAGS.COMPRESS');
    expect(c.textContent).toContain('MPQ_EDITOR.FLAGS.ENCRYPTED');
    expect(c.textContent).toContain('MPQ_EDITOR.FLAGS.SECTOR_CRC');
    expect(c.classList).toContain('focused');
    expect(c.title).toBe('Dir\\C.txt');
  });

  it('shows full paths for search results', () => {
    expect(setup({ fullPath: true }).page.names()).toEqual(['Dir\\a.txt', 'Dir\\b.txt', 'Dir\\C.txt']);
  });

  it('sorts by a column, and again in reverse', () => {
    const { page } = setup();

    page.byTestId('sort-size').click();
    page.detectChanges();
    expect(page.names()).toEqual(['a.txt', 'C.txt', 'b.txt']);
    expect(page.byTestId('sort-size').querySelector('.fa-sort-up')).toBeTruthy();

    page.byTestId('sort-size').click();
    page.detectChanges();
    expect(page.names()).toEqual(['b.txt', 'C.txt', 'a.txt']);
    expect(page.byTestId('sort-size').querySelector('.fa-sort-down')).toBeTruthy();

    page.byTestId('sort-compressedSize').click();
    page.detectChanges();
    expect(page.names()).toEqual(['b.txt', 'C.txt', 'a.txt']);
    page.byTestId('sort-name').click();
    page.detectChanges();
    expect(page.names()).toEqual(['a.txt', 'b.txt', 'C.txt']);
  });

  it('emits the clicked file and the toggled checkbox, without focusing on a checkbox click', () => {
    const { page, toggled, focused } = setup({ selected: new Set(['Dir\\b.txt']) });
    const checks = page.getAllDebugElementsByTestId<HTMLInputElement>('file-check').map((check) => check.nativeElement);

    expect(checks.map((check) => check.checked)).toEqual([false, true, false]);
    checks[0].click();
    page.rows()[2].click();

    expect(toggled).toHaveBeenCalledWith('Dir\\a.txt');
    expect(focused).toHaveBeenCalledTimes(1);
    expect(focused).toHaveBeenCalledWith(files[2]);
  });

  it('focuses a file from the keyboard, and names each checkbox after its file', () => {
    const { page, focused } = setup();

    page.rows()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(focused).toHaveBeenCalledWith(files[0]);
    expect(page.rows().map((row) => row.tabIndex)).toEqual([0, 0, 0]);
    const checks = page.getAllDebugElementsByTestId<HTMLInputElement>('file-check').map((check) => check.nativeElement);
    expect(checks.map((check) => check.getAttribute('aria-label'))).toEqual(['Dir\\a.txt', 'Dir\\b.txt', 'Dir\\C.txt']);
  });

  it('checks or unchecks every listed file', () => {
    const { fixture, page, toggledAll } = setup();
    const checkAll = page.byTestId<HTMLInputElement>('check-all');

    expect(checkAll.checked).toBe(false);
    checkAll.click();
    expect(toggledAll).toHaveBeenLastCalledWith(true);

    fixture.componentRef.setInput('selected', new Set(files.map((file) => file.name)));
    fixture.detectChanges();
    expect(checkAll.checked).toBe(true);
    checkAll.click();
    expect(toggledAll).toHaveBeenLastCalledWith(false);
  });

  it('says so when there are no files', () => {
    const { page } = setup({ files: [] });

    expect(page.byTestId('no-files').textContent).toContain('MPQ_EDITOR.NO_FILES');
    expect(page.byTestId<HTMLInputElement>('check-all').disabled).toBe(true);
  });

  it('renders only the rows around the visible ones, and goes back to the top for another list', () => {
    const many = Array.from({ length: 10_000 }, (_, i) => entry(`f${String(i).padStart(5, '0')}`, i, i));
    const { fixture, page } = setup({ files: many });

    expect(page.rows().length).toBeLessThan(150);
    expect(page.names()[0]).toBe('f00000');

    page.scroll(5_000 * ROW_HEIGHT);
    expect(page.names()).toContain('f05000');
    expect(page.names()).not.toContain('f00000');

    fixture.componentRef.setInput('files', many.slice(0, 5));
    fixture.detectChanges();
    expect(page.byTestId('viewport').scrollTop).toBe(0);
    expect(page.names()).toEqual(['f00000', 'f00001', 'f00002', 'f00003', 'f00004']);
  });
});
