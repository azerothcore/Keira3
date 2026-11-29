import { vi } from 'vitest';
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { PageObject, TranslateTestingModule } from '@keira/shared/test-utils';
import { BlpOutputVersion } from '../blp-converter.model';
import { BlpVersionSelectComponent } from './blp-version-select.component';

@Component({
  template: '<keira-blp-version-select [(version)]="version" />',
  imports: [BlpVersionSelectComponent],
})
class HostComponent {
  readonly version = signal<BlpOutputVersion>(2);
}

class HostPage extends PageObject<HostComponent> {
  byTestId(id: string, assert = true): HTMLElement {
    return this.query<HTMLElement>(`[data-testid="${id}"]`, assert);
  }
  async open(): Promise<void> {
    this.clickElement(this.byTestId('blp-version-toggle'));
    // ngx-bootstrap renders the dropdown menu in a later task, outside what whenStable() waits for
    await vi.waitUntil(() => this.byTestId('blp-version-0', false));
  }
}

describe('BlpVersionSelectComponent', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [HostComponent, TranslateTestingModule],
      providers: [provideZonelessChangeDetection()],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      BLP_CONVERTER: { VERSIONS: { BLP0: 'Warcraft III (beta)', BLP1: 'Warcraft III', BLP2: 'World of Warcraft' } },
    });
    translate.use('en');
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    return { host: fixture.componentInstance, page: new HostPage(fixture) };
  }

  it('shows each version with the badge of its game, and marks the current one', async () => {
    const { page } = setup();
    expect(page.byTestId('blp-version-toggle').textContent?.replace(/\s+/g, ' ').trim()).toBe('BLP2 · World of Warcraft');
    expect(page.byTestId('blp-version-toggle').querySelector('img')?.getAttribute('alt')).toBe('World of Warcraft');

    await page.open();

    const items = [0, 1, 2].map((version) => page.byTestId(`blp-version-${version}`));
    expect(items.map((item) => item.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'BLP0 · Warcraft III (beta)',
      'BLP1 · Warcraft III',
      'BLP2 · World of Warcraft',
    ]);
    expect(items.map((item) => item.classList.contains('active'))).toEqual([false, false, true]);
    expect(items.map((item) => item.querySelector('img')?.getAttribute('src'))).toEqual([
      'assets/img/game/warcraft3.png',
      'assets/img/game/warcraft3.png',
      'assets/img/game/world-of-warcraft.png',
    ]);
    expect(items.map((item) => item.querySelector('img')?.getAttribute('alt'))).toEqual([
      'Warcraft III',
      'Warcraft III',
      'World of Warcraft',
    ]);
  });

  it('updates the bound version when an option is picked', async () => {
    const { host, page } = setup();
    await page.open();

    page.clickElement(page.byTestId('blp-version-0'));
    await page.whenStable();
    page.fixture.detectChanges();

    expect(host.version()).toBe(0);
    expect(page.byTestId('blp-version-toggle').textContent).toContain('BLP0');
  });
});
