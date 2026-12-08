import { vi } from 'vitest';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BsModalService } from 'ngx-bootstrap/modal';
import { NEVER, of, Subject } from 'rxjs';
import { TranslateTestingModule } from '@keira/shared/test-utils';
import { UnsavedWorkService } from './unsaved-work.service';

describe(UnsavedWorkService.name, () => {
  const setup = (confirm = true) => {
    const modalService = { show: vi.fn(() => ({ content: { onClose: of(confirm) }, onHidden: NEVER })) };
    TestBed.configureTestingModule({
      imports: [TranslateTestingModule],
      providers: [provideZonelessChangeDetection(), { provide: BsModalService, useValue: modalService }],
    });
    const service = TestBed.inject(UnsavedWorkService);

    return { service, modalService };
  };

  it('should be created', () => {
    const { service } = setup();
    expect(service).toBeTruthy();
  });

  it('hasUnsavedWork() is false when nothing is registered', () => {
    const { service } = setup();
    expect(service.hasUnsavedWork()).toBe(false);
  });

  it('hasUnsavedWork() is true while any registered check is dirty', () => {
    const { service } = setup();
    let firstDirty = false;
    let secondDirty = false;
    service.register(() => firstDirty);
    service.register(() => secondDirty);

    expect(service.hasUnsavedWork()).toBe(false);

    firstDirty = true;
    expect(service.hasUnsavedWork()).toBe(true);

    firstDirty = false;
    secondDirty = true;
    expect(service.hasUnsavedWork()).toBe(true);
  });

  it('register() returns a function that stops consulting the check', () => {
    const { service } = setup();
    const unregister = service.register(() => true);

    expect(service.hasUnsavedWork()).toBe(true);

    unregister();

    expect(service.hasUnsavedWork()).toBe(false);
  });

  it('confirmDiscard() resolves true without asking when nothing is unsaved', async () => {
    const { service, modalService } = setup();

    await expect(service.confirmDiscard()).resolves.toBe(true);
    expect(modalService.show).not.toHaveBeenCalled();
  });

  it('confirmDiscard() asks, and resolves with the answer, when something is unsaved', async () => {
    const { service, modalService } = setup(false);
    service.register(() => true);

    await expect(service.confirmDiscard()).resolves.toBe(false);
    expect(modalService.show).toHaveBeenCalledTimes(1);
  });

  it('confirmDiscard() asks once when a second exit is attempted before the first is answered', async () => {
    const { service, modalService } = setup();
    service.register(() => true);

    const first = service.confirmDiscard();
    const second = service.confirmDiscard();

    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    expect(modalService.show).toHaveBeenCalledTimes(1);

    await service.confirmDiscard();
    expect(modalService.show).toHaveBeenCalledTimes(2);
  });

  it('confirmDiscard() does not stay stuck when the modal is dismissed without an answer (e.g. browser Back)', async () => {
    const { service, modalService } = setup();
    service.register(() => true);
    const hidden = new Subject<void>();
    modalService.show.mockReturnValue({ content: { onClose: NEVER }, onHidden: hidden });

    const first = service.confirmDiscard();
    hidden.next();
    await expect(first).resolves.toBe(false);

    modalService.show.mockReturnValue({ content: { onClose: of(true) }, onHidden: NEVER });
    await expect(service.confirmDiscard()).resolves.toBe(true);
    expect(modalService.show).toHaveBeenCalledTimes(2);
  });

  it('authorizeExit() makes the very next hasUnsavedWork() check false, then protection resumes', () => {
    const { service } = setup();
    service.register(() => true);

    service.authorizeExit();

    expect(service.hasUnsavedWork()).toBe(false);
    expect(service.hasUnsavedWork()).toBe(true);
  });
});
