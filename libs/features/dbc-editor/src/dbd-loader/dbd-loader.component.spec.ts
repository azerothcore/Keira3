import { vi } from 'vitest';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { DbcSource } from '../dbc-editor.model';
import { buildWdbc, TEST_DBD } from '../dbc-test-files';
import { DbdLoaderComponent } from './dbd-loader.component';
import { DefinitionLoaded } from './dbd-loader.model';

describe('DbdLoaderComponent', () => {
  const source = (fields: number[] = [1, 0]): DbcSource => ({ name: 'Custom.dbc', sourcePath: '', bytes: buildWdbc([fields]) });

  function setup(file = source()) {
    TestBed.configureTestingModule({
      imports: [DbdLoaderComponent, TranslateTestingModule],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(DbdLoaderComponent);
    fixture.componentRef.setInput('source', file);
    fixture.componentRef.setInput('build', '3.3.5.12340');
    const loaded: DefinitionLoaded[] = [];
    fixture.componentInstance.loaded.subscribe((definition) => loaded.push(definition));
    fixture.detectChanges();

    const query = <T extends HTMLElement>(id: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as T | null;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const pick = async (picked?: File) => {
      const input = query<HTMLInputElement>('dbd-input') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: picked ? [picked] : [], configurable: true });
      input.dispatchEvent(new Event('change'));
      await settle();
      await settle();
    };
    const apply = async (build: string) => {
      (query<HTMLInputElement>('dbd-build') as HTMLInputElement).value = build;
      const submit = new Event('submit', { cancelable: true });
      query('dbd-form')?.dispatchEvent(submit);
      await settle();
      return submit;
    };
    return { fixture, loaded, query, settle, pick, apply };
  }

  const dbd = (text = TEST_DBD) => new File([text], 'MyTable.dbd');

  it('proposes a build, then gives the file read with the definition', async () => {
    const { loaded, query, pick, apply } = setup();

    await pick(dbd());
    expect(query<HTMLInputElement>('dbd-build')?.value).toBe('3.3.5.12340');
    const submit = await apply('4.0.6.13623');

    expect(submit.defaultPrevented).toBe(true);
    expect(loaded.length).toBe(1);
    expect(loaded[0].opened).toEqual(expect.objectContaining({ definition: 'MyTable', build: '4.0.6.13623' }));
    expect(loaded[0].definition.build).toBe('4.0.6.13623');
    expect(query('dbd-form')).toBeNull();
  });

  it('opens the file dialog', () => {
    const { query } = setup();
    const click = vi.spyOn(query('dbd-input') as HTMLElement, 'click');

    query('load-definition')?.click();

    expect(click).toHaveBeenCalledTimes(1);
  });

  it('ignores an empty pick', async () => {
    const { query, pick } = setup();

    await pick();

    expect(query('dbd-form')).toBeNull();
    expect(query('dbd-error')).toBeNull();
  });

  it('shows why a .dbd file cannot be read', async () => {
    const { query, pick } = setup();

    await pick(dbd('nope'));

    expect(query('dbd-error')?.textContent).toBe('DBC_EDITOR.DBD_ERROR.BAD_DBD');
    expect(query('dbd-form')).toBeNull();
  });

  it('shows why the definition cannot be used, and lets the user try another build', async () => {
    const { loaded, query, pick, apply } = setup();
    await pick(dbd());

    await apply('1.12.1.5875');
    expect(query('dbd-error')?.textContent).toBe('DBC_EDITOR.DBD_ERROR.NO_DEFINITION');
    expect(loaded).toEqual([]);

    await apply('3.3.5.12340');
    expect(query('dbd-error')).toBeNull();
    expect(loaded.length).toBe(1);
  });

  it('shows that the definition does not match the file', async () => {
    const { query, pick, apply } = setup(source([1, 2, 3]));
    await pick(dbd());

    await apply('3.3.5.12340');

    expect(query('dbd-error')?.textContent).toBe('DBC_EDITOR.DBD_ERROR.MISMATCH');
  });

  it('goes back to the button when cancelled, or when another file is opened', async () => {
    const { fixture, query, settle, pick } = setup();
    await pick(dbd());
    query('dbd-cancel')?.click();
    await settle();
    expect(query('dbd-form')).toBeNull();

    await pick(dbd());
    expect(query('dbd-form')).not.toBeNull();
    fixture.componentRef.setInput('source', source());
    await settle();
    expect(query('dbd-form')).toBeNull();
  });

  describe('with a slow read', () => {
    async function pickSlow(pick: (file: File) => Promise<void>) {
      const file = new File([], 'Slow.dbd');
      let read = (_text: string): void => undefined;
      let fail = (_error: Error): void => undefined;
      vi.spyOn(file, 'text').mockReturnValue(
        new Promise((resolve, reject) => {
          read = resolve;
          fail = reject;
        }),
      );
      await pick(file);
      return { read: (text: string) => read(text), fail: (error: Error) => fail(error) };
    }

    it('keeps the .dbd picked last', async () => {
      const { loaded, settle, pick, apply } = setup();
      const slow = await pickSlow(pick);
      await pick(dbd());

      slow.read(TEST_DBD);
      await settle();
      await apply('3.3.5.12340');

      expect(loaded.map(({ opened }) => opened.definition)).toEqual(['MyTable']);
    });

    it('does not bring the form back after a cancel', async () => {
      const { query, settle, pick } = setup();
      const slow = await pickSlow(pick);
      await pick(dbd());
      query('dbd-cancel')?.click();

      slow.read(TEST_DBD);
      await settle();

      expect(query('dbd-form')).toBeNull();
    });

    it('does not show an old error on another file', async () => {
      const { fixture, query, settle, pick } = setup();
      const slow = await pickSlow(pick);
      fixture.componentRef.setInput('source', source());

      slow.fail(new Error('gone'));
      await settle();
      await settle();

      expect(query('dbd-error')).toBeNull();
    });
  });

  it('ignores a .dbd that is read after another file was opened', async () => {
    const { fixture, query, settle, pick } = setup();
    const slow = dbd();
    let read = (_text: string): void => undefined;
    vi.spyOn(slow, 'text').mockReturnValue(new Promise((resolve) => (read = resolve)));
    await pick(slow);

    fixture.componentRef.setInput('source', source());
    read(TEST_DBD);
    await settle();
    await settle();

    expect(query('dbd-form')).toBeNull();
  });
});
