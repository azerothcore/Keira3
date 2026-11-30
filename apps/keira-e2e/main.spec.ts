import { expect, test } from '@playwright/test';
import PATH from 'path';
import { BrowserContext, ElectronApplication, Page, _electron as electron } from 'playwright';

test.describe('Check Home Page', () => {
  let app: ElectronApplication;
  let firstWindow: Page;
  let context: BrowserContext;

  test.beforeAll(async () => {
    app = await electron.launch({ args: [PATH.join(__dirname, '../../main.js'), PATH.join(__dirname, '../../app/package.json')] });
    context = app.context();
    await context.tracing.start({ screenshots: true, snapshots: true });
    firstWindow = await app.firstWindow();
  });

  test('Launch electron app', async () => {
    const windowState: { isVisible: boolean; isDevToolsOpened: boolean; isCrashed: boolean } = await app.evaluate((process) => {
      const mainWindow = process.BrowserWindow.getAllWindows()[0];

      const getState = () => ({
        isVisible: mainWindow.isVisible(),
        isDevToolsOpened: mainWindow.webContents.isDevToolsOpened(),
        isCrashed: mainWindow.webContents.isCrashed(),
      });

      return new Promise((resolve) => {
        if (mainWindow.isVisible()) {
          resolve(getState());
        } else {
          mainWindow.once('ready-to-show', () => setTimeout(() => resolve(getState()), 0));
        }
      });
    });

    expect(windowState.isVisible).toBeTruthy();
    expect(windowState.isDevToolsOpened).toBeFalsy();
    expect(windowState.isCrashed).toBeFalsy();
  });

  test('sqlite should correctly work', async () => {
    const sleep = (time) => new Promise((r) => setTimeout(r, time));
    await sleep(500);
    const selector = '#sqlite-e2e-test';
    const expectedText = 'Tricks and Treats of Azeroth';
    const element = firstWindow.locator(selector);
    await expect(element).toHaveAttribute('e2e', expectedText);
  });

  test('offline mode shows only the game client editors and goes back to the login form', async () => {
    await firstWindow.locator('#offline-mode-btn').click();

    await expect(firstWindow.locator('#offline-status')).toBeVisible();
    await expect(firstWindow.locator('#sql-editor-toggle')).toHaveCount(0);
    await expect(firstWindow.locator('#offline-info')).toBeVisible();

    await firstWindow.locator('#blp-converter').click();
    await expect(firstWindow.locator('keira-blp-converter')).toBeVisible();

    await firstWindow.locator('#connect-db-btn').click();
    await expect(firstWindow.locator('#host')).toBeVisible();
    expect(await firstWindow.evaluate(() => localStorage.getItem('offlineMode'))).toBeNull();
  });

  test.afterAll(async () => {
    // a failed run must not leave the next one starting offline
    await firstWindow.evaluate(() => localStorage.removeItem('offlineMode'));
    await context.tracing.stop({ path: 'e2e/tracing/trace.zip' });
  });
});
