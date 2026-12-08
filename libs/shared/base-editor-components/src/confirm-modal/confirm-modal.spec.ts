import { vi } from 'vitest';
import { NEVER, of, Subject } from 'rxjs';
import { askConfirm } from './confirm-modal';

describe(askConfirm.name, () => {
  it('shows the modal with the translated title and content, and resolves with the answer', async () => {
    const modalService = { show: vi.fn(() => ({ content: { onClose: of(true) }, onHidden: NEVER })) };
    const translateService = { instant: vi.fn((key: string) => `translated:${key}`) };

    const result = await askConfirm(modalService as never, translateService as never, 'TITLE_KEY', 'CONTENT_KEY', { name: 'foo' });

    expect(result).toBe(true);
    expect(translateService.instant).toHaveBeenCalledWith('TITLE_KEY');
    expect(translateService.instant).toHaveBeenCalledWith('CONTENT_KEY', { name: 'foo' });
    expect(modalService.show).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        initialState: { title: 'translated:TITLE_KEY', content: 'translated:CONTENT_KEY' },
        ignoreBackdropClick: true,
        keyboard: false,
      }),
    );
  });

  it('resolves with a negative answer too', async () => {
    const modalService = { show: vi.fn(() => ({ content: { onClose: of(false) }, onHidden: NEVER })) };
    const translateService = { instant: vi.fn((key: string) => key) };

    await expect(askConfirm(modalService as never, translateService as never, 'TITLE_KEY', 'CONTENT_KEY')).resolves.toBe(false);
  });

  it('resolves as a negative answer when the modal is hidden without one (e.g. browser Back)', async () => {
    const modalService = { show: vi.fn(() => ({ content: { onClose: NEVER }, onHidden: new Subject<void>() })) };
    const translateService = { instant: vi.fn((key: string) => key) };

    const result = askConfirm(modalService as never, translateService as never, 'TITLE_KEY', 'CONTENT_KEY');
    (modalService.show.mock.results[0].value.onHidden as Subject<void>).next();

    await expect(result).resolves.toBe(false);
  });

  it('still resolves with the answer when the modal ref has no onHidden at all', async () => {
    const modalService = { show: vi.fn(() => ({ content: { onClose: of(true) } })) };
    const translateService = { instant: vi.fn((key: string) => key) };

    await expect(askConfirm(modalService as never, translateService as never, 'TITLE_KEY', 'CONTENT_KEY')).resolves.toBe(true);
  });
});
