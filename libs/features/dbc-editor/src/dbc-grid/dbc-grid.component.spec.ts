import { vi } from 'vitest';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { CellEdit, HEADER_HEIGHT, ROW_HEIGHT } from '../dbc-editor.model';
import { gridColumns } from '../dbc-editor.utils';
import { buildWdbc, creatureFamily, openCreatureFamily } from '../dbc-test-files';
import { DbcGridComponent } from './dbc-grid.component';

describe('DbcGridComponent', () => {
  let resize: () => void;
  const disconnect = vi.fn();

  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe(): void {}
        disconnect = disconnect;
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  /** 100 rows of CreatureFamily: IDs 1 to 100, names Family1… */
  const table = () =>
    openCreatureFamily(
      buildWdbc(Array.from({ length: 100 }, (_, i) => creatureFamily(i + 1, `Family${i + 1}`, `Icon${i + 1}`, { 2: `Famille${i + 1}` }))),
    );

  async function setup({ rows = Array.from({ length: 100 }, (_, i) => i), empty = false } = {}) {
    TestBed.configureTestingModule({
      imports: [DbcGridComponent, TranslateTestingModule],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(DbcGridComponent);
    const dbc = table();
    const columns = empty ? [] : gridColumns(dbc.columns);
    fixture.componentRef.setInput('table', dbc);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('rows', rows);
    fixture.detectChanges();
    const viewport = fixture.nativeElement.querySelector('[data-testid="grid"]') as HTMLDivElement;
    for (const [name, value] of Object.entries({
      clientWidth: 400,
      clientHeight: HEADER_HEIGHT + 5 * ROW_HEIGHT,
      scrollTop: 0,
      scrollLeft: 0,
    })) {
      Object.defineProperty(viewport, name, { value, writable: true, configurable: true });
    }
    resize();
    await settle(fixture);
    const edits: CellEdit[] = [];
    fixture.componentInstance.edited.subscribe((edit) => edits.push(edit));
    return { fixture, component: fixture.componentInstance, viewport, columns, dbc, edits };
  }

  async function settle(fixture: ComponentFixture<DbcGridComponent>): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const all = (fixture: ComponentFixture<DbcGridComponent>, id: string) =>
    Array.from(fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`)) as HTMLElement[];
  const cell = (fixture: ComponentFixture<DbcGridComponent>, row: number, col: number) =>
    fixture.nativeElement.querySelector(`[data-testid="cell"][data-row="${row}"][data-col="${col}"]`) as HTMLElement | null;
  const editor = (fixture: ComponentFixture<DbcGridComponent>) =>
    fixture.nativeElement.querySelector('[data-testid="cell-editor"]') as HTMLInputElement | null;
  const key = async (fixture: ComponentFixture<DbcGridComponent>, target: HTMLElement, name: string) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    await settle(fixture);
  };
  const scroll = async (fixture: ComponentFixture<DbcGridComponent>, viewport: HTMLDivElement, top: number, left: number) => {
    viewport.scrollTop = top;
    viewport.scrollLeft = left;
    viewport.dispatchEvent(new Event('scroll'));
    await settle(fixture);
  };

  it('renders only the visible rows and columns, with the header and the first column', async () => {
    const { fixture } = await setup();

    expect(all(fixture, 'header-cell').map((header) => header.textContent?.trim())).toEqual([
      'ID',
      'MinScale',
      'MinScaleLevel',
      'MaxScale',
    ]);
    expect(all(fixture, 'grid-row').length).toBe(10);
    expect(cell(fixture, 0, 0)?.textContent?.trim()).toBe('1');
    expect(cell(fixture, 0, 1)?.textContent?.trim()).toBe('0.5');
    expect(cell(fixture, 0, 0)?.classList).toContain('pinned');
    expect(cell(fixture, 0, 1)?.classList).toContain('numeric');
    expect(all(fixture, 'header-cell')[0].title).toBe('int32');
  });

  it('follows the scroll, keeping the first column pinned', async () => {
    const { fixture, viewport, columns } = await setup();

    await scroll(fixture, viewport, 50 * ROW_HEIGHT, columns[10].left);

    expect(cell(fixture, 49, 0)?.textContent?.trim()).toBe('50');
    expect(cell(fixture, 0, 0)).toBeNull();
    expect(cell(fixture, 49, 0)?.style.left).toBe(`${columns[10].left}px`);
    expect(cell(fixture, 49, 10)?.textContent?.trim()).toBe('Family50');
    expect(cell(fixture, 49, 2)).toBeNull();
  });

  it('shows a locstring in the chosen locale and re-reads cells after a change', async () => {
    const { fixture, dbc } = await setup();
    const viewport = fixture.nativeElement.querySelector('[data-testid="grid"]') as HTMLDivElement;
    await scroll(fixture, viewport, 0, 1000);

    fixture.componentRef.setInput('locale', 2);
    await settle(fixture);
    expect(cell(fixture, 0, 10)?.textContent?.trim()).toBe('Famille1');

    dbc.setValue(0, 'ID', 500);
    fixture.componentRef.setInput('revision', 1);
    await settle(fixture);
    expect(cell(fixture, 0, 0)?.textContent?.trim()).toBe('500');
  });

  it('keeps showing the end of the content when it shrinks without a scroll event', async () => {
    const { fixture, viewport, columns } = await setup();
    await scroll(fixture, viewport, 50 * ROW_HEIGHT, 10000);

    fixture.componentRef.setInput('rows', [0, 1, 2]);
    await settle(fixture);

    expect(all(fixture, 'grid-row').length).toBe(3);
    expect(cell(fixture, 2, 0)?.style.left).toBe(`${columns[11].left + columns[11].width - 400}px`);
    expect(cell(fixture, 2, 11)?.textContent?.trim()).toBe('Icon3');
  });

  it('goes back to the top left corner when another table opens', async () => {
    const { fixture, viewport } = await setup();
    await scroll(fixture, viewport, 50 * ROW_HEIGHT, 500);

    fixture.componentRef.setInput('table', table());
    await settle(fixture);

    expect(viewport.scrollTop).toBe(0);
    expect(viewport.scrollLeft).toBe(0);
    expect(cell(fixture, 0, 0)?.textContent?.trim()).toBe('1');
  });

  it('shows only the given rows', async () => {
    const { fixture } = await setup({ rows: [4, 9] });

    expect(all(fixture, 'grid-row').length).toBe(2);
    expect(cell(fixture, 9, 0)?.parentElement?.style.top).toBe(`${HEADER_HEIGHT + ROW_HEIGHT}px`);
  });

  it('renders nothing without columns', async () => {
    const { fixture } = await setup({ empty: true });

    expect(all(fixture, 'header-cell').length).toBe(0);
    expect(all(fixture, 'cell').length).toBe(0);
  });

  it('selects a cell on click and moves with the arrow keys, within the table', async () => {
    const { fixture, component, viewport } = await setup();

    (cell(fixture, 0, 0) as HTMLElement).click();
    await settle(fixture);
    expect(component.selected()).toEqual({ row: 0, col: 0 });
    expect(cell(fixture, 0, 0)?.classList).toContain('active');
    expect(cell(fixture, 0, 1)?.parentElement?.classList).toContain('selected');

    await key(fixture, viewport, 'ArrowUp');
    await key(fixture, viewport, 'ArrowLeft');
    expect(component.selected()).toEqual({ row: 0, col: 0 });
    await key(fixture, viewport, 'ArrowDown');
    await key(fixture, viewport, 'ArrowRight');
    expect(component.selected()).toEqual({ row: 1, col: 1 });
    await key(fixture, viewport, 'Tab');
    expect(component.selected()).toEqual({ row: 1, col: 1 });
  });

  it('ignores keys without a selection', async () => {
    const { fixture, component, viewport } = await setup();

    await key(fixture, viewport, 'ArrowDown');
    await key(fixture, viewport, 'Enter');

    expect(component.selected()).toBeUndefined();
    expect(editor(fixture)).toBeNull();
  });

  it('moves from a selected row that is filtered out to the first shown row', async () => {
    const { fixture, component, viewport } = await setup({ rows: [4, 9] });
    component.selected.set({ row: 0, col: 0 });
    await settle(fixture);

    await key(fixture, viewport, 'ArrowDown');

    expect(component.selected()).toEqual({ row: 9, col: 0 });
  });

  it('scrolls the selected cell into view, clear of the header and the pinned column', async () => {
    const { fixture, component, viewport, columns } = await setup();

    component.selected.set({ row: 20, col: 8 });
    await settle(fixture);
    expect(viewport.scrollTop).toBe(21 * ROW_HEIGHT - 5 * ROW_HEIGHT);
    expect(viewport.scrollLeft).toBe(columns[8].left + columns[8].width - 400);

    component.selected.set({ row: 3, col: 2 });
    await settle(fixture);
    expect(viewport.scrollTop).toBe(3 * ROW_HEIGHT);
    expect(viewport.scrollLeft).toBe(columns[2].left - columns[0].width);

    component.selected.set({ row: 4, col: 3 });
    await settle(fixture);
    expect(viewport.scrollTop).toBe(3 * ROW_HEIGHT);
    expect(viewport.scrollLeft).toBe(columns[2].left - columns[0].width);

    viewport.scrollLeft = 300;
    component.selected.set({ row: 4, col: 0 });
    await settle(fixture);
    expect(viewport.scrollLeft).toBe(300);
  });

  it('does not scroll to a selected row that is not shown', async () => {
    const { fixture, component, viewport } = await setup({ rows: [4, 9] });

    component.selected.set({ row: 50, col: 0 });
    await settle(fixture);

    expect(viewport.scrollTop).toBe(0);
  });

  it('edits a cell on double click and commits it with Enter', async () => {
    const { fixture, component, edits, columns } = await setup();

    (cell(fixture, 2, 1) as HTMLElement).dispatchEvent(new MouseEvent('dblclick'));
    await settle(fixture);
    const input = editor(fixture) as HTMLInputElement;
    expect(input.value).toBe('0.5');
    expect(input.style.top).toBe(`${HEADER_HEIGHT + 2 * ROW_HEIGHT}px`);
    expect(document.activeElement).toBe(input);
    expect(component.selected()).toEqual({ row: 2, col: 1 });

    input.value = '2.5';
    await key(fixture, input, 'a');
    await key(fixture, input, 'Enter');

    expect(editor(fixture)).toBeNull();
    expect(edits).toEqual([{ row: 2, column: columns[1], text: '2.5' }]);
  });

  it('edits the selected cell with Enter or F2, and commits on blur only when the text changed', async () => {
    const { fixture, component, viewport, edits } = await setup();
    component.selected.set({ row: 1, col: 0 });
    await settle(fixture);

    await key(fixture, viewport, 'F2');
    await key(fixture, viewport, 'ArrowDown');
    expect(component.selected()).toEqual({ row: 1, col: 0 });
    (editor(fixture) as HTMLInputElement).dispatchEvent(new Event('blur'));
    await settle(fixture);
    expect(editor(fixture)).toBeNull();
    expect(edits).toEqual([]);

    await key(fixture, viewport, 'Enter');
    const input = editor(fixture) as HTMLInputElement;
    input.value = '7';
    input.dispatchEvent(new Event('blur'));
    await settle(fixture);
    expect(edits.map((edit) => edit.text)).toEqual(['7']);
  });

  it('cancels an edit with Escape', async () => {
    const { fixture, component, viewport, edits } = await setup();
    component.selected.set({ row: 1, col: 0 });
    await settle(fixture);
    await key(fixture, viewport, 'Enter');
    const input = editor(fixture) as HTMLInputElement;
    input.value = '9';

    await key(fixture, input, 'Escape');

    expect(editor(fixture)).toBeNull();
    expect(edits).toEqual([]);
    expect(document.activeElement).toBe(viewport);
  });

  it('does not edit a selected row that is filtered out', async () => {
    const { fixture, component, viewport } = await setup({ rows: [4, 9] });
    component.selected.set({ row: 0, col: 0 });
    await settle(fixture);

    await key(fixture, viewport, 'Enter');

    expect(editor(fixture)).toBeNull();
  });

  it('does not edit a read-only table', async () => {
    const { fixture } = await setup();
    fixture.componentRef.setInput('readOnly', true);

    cell(fixture, 1, 0)?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await settle(fixture);

    expect(editor(fixture)).toBeNull();
  });

  it.each([
    { change: 'another table opens', input: 'table', value: table },
    { change: 'the table becomes read-only', input: 'readOnly', value: () => true },
  ])('drops the edit in progress when $change', async ({ input, value }) => {
    const { fixture, edits } = await setup();
    cell(fixture, 1, 0)?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await settle(fixture);
    const field = editor(fixture) as HTMLInputElement;
    field.value = '99';

    fixture.componentRef.setInput(input, value());
    await settle(fixture);
    field.dispatchEvent(new Event('blur'));

    expect(editor(fixture)).toBeNull();
    expect(edits).toEqual([]);
  });

  it('stops observing the size when destroyed', async () => {
    const { fixture } = await setup();

    fixture.destroy();

    expect(disconnect).toHaveBeenCalled();
  });
});
