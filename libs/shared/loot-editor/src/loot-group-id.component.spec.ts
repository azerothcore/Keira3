import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { LootGroupIdComponent } from './loot-group-id.component';

describe('LootGroupIdComponent', () => {
  it('should show the group with the class of its color', () => {
    TestBed.configureTestingModule({
      imports: [LootGroupIdComponent],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(LootGroupIdComponent);
    fixture.componentRef.setInput('groupId', 2);
    fixture.detectChanges();
    const span: HTMLElement = fixture.nativeElement.querySelector('span');

    expect(span.textContent).toBe('2');
    expect(span.className).toBe('group-2');
  });
});
