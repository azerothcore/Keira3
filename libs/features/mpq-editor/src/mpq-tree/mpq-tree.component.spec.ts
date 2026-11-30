import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { PageObject } from '@keira/shared/test-utils';
import { buildTree, treeRows } from '../mpq-editor.utils';
import { MpqTreeComponent } from './mpq-tree.component';

class MpqTreePage extends PageObject<MpqTreeComponent> {}

describe('MpqTreeComponent', () => {
  function setup(current?: string) {
    TestBed.configureTestingModule({ imports: [MpqTreeComponent], providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(MpqTreeComponent);
    const root = buildTree(
      ['Interface\\Icons\\a.blp', 'readme.txt'].map((name) => ({ name, size: 1, compressedSize: 1, flags: 0 })),
      'patch.MPQ',
    );
    fixture.componentRef.setInput('rows', treeRows(root, new Set(['', 'interface\\'])));
    fixture.componentRef.setInput('current', current);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const opened = vi.fn();
    const toggled = vi.fn();
    component.opened.subscribe(opened);
    component.toggled.subscribe(toggled);
    return { page: new MpqTreePage(fixture), opened, toggled };
  }

  it('lists the expanded folders, indented, with their file counts, highlighting the open one', () => {
    const { page } = setup('Interface\\');
    const rows = page.getAllDebugElementsByTestId('tree-row').map((row) => row.nativeElement as HTMLElement);

    expect(rows.map((row) => row.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['patch.MPQ 2', 'Interface 1', 'Icons 1']);
    expect(rows.map((row) => row.style.paddingLeft)).toEqual(['0px', '14px', '28px']);
    expect(rows.map((row) => row.classList.contains('active'))).toEqual([false, true, false]);
    // only folders with subfolders get a caret, named after the folder and telling whether it is expanded
    const toggles = page.getAllDebugElementsByTestId('tree-toggle').map((toggle) => toggle.nativeElement as HTMLElement);
    expect(toggles.map((toggle) => [toggle.getAttribute('aria-label'), toggle.getAttribute('aria-expanded')])).toEqual([
      ['patch.MPQ', 'true'],
      ['Interface', 'true'],
    ]);
  });

  it('emits the folder to open and the folder to expand or collapse', () => {
    const { page, opened, toggled } = setup();

    page.getAllDebugElementsByTestId('tree-folder')[2].nativeElement.click();
    page.getAllDebugElementsByTestId('tree-toggle')[1].nativeElement.click();

    expect(opened).toHaveBeenCalledWith('Interface\\Icons\\');
    expect(toggled).toHaveBeenCalledWith('Interface\\');
  });
});
