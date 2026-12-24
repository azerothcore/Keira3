import { expect, test } from '@playwright/test';
import FS from 'fs';
import OS from 'os';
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

  test('DBC editor opens a DBC file, edits a cell and saves it', async () => {
    const dir = FS.mkdtempSync(PATH.join(OS.tmpdir(), 'keira-e2e-dbc-'));
    const file = PATH.join(dir, 'KeiraTest.dbc');
    // WDBC header (magic, 3 records, 3 fields, 12-byte records, 1-byte string block), the records, then the string block
    const fields = [1, 10, 100, 2, 20, 200, 3, 30, 300];
    const bytes = Buffer.alloc(20 + fields.length * 4 + 1);
    bytes.write('WDBC', 0, 'latin1');
    [3, 3, 12, 1].forEach((value, i) => bytes.writeUInt32LE(value, 4 + i * 4));
    fields.forEach((value, i) => bytes.writeUInt32LE(value, 20 + i * 4));
    FS.writeFileSync(file, bytes);

    await firstWindow.locator('#offline-mode-btn').click();
    await firstWindow.locator('#dbc-editor').click();
    await firstWindow.getByTestId('file-input').setInputFiles(file);
    await expect(firstWindow.getByTestId('file-name')).toHaveText('KeiraTest.dbc');
    await expect(firstWindow.getByTestId('fallback')).toBeVisible();

    await firstWindow.locator('[data-testid="cell"][data-row="1"][data-col="1"]').dblclick();
    await firstWindow.getByTestId('cell-editor').fill('42');
    await firstWindow.getByTestId('cell-editor').press('Enter');
    await expect(firstWindow.getByTestId('modified')).toBeVisible();
    await firstWindow.getByTestId('save').click();
    await expect(firstWindow.getByTestId('modified')).toHaveCount(0);
    expect(FS.readFileSync(file).readUInt32LE(20 + 12 + 4)).toBe(42);

    await firstWindow.getByTestId('search').fill('42');
    await expect(firstWindow.getByTestId('grid-row')).toHaveCount(1);

    await firstWindow.getByTestId('close').click();
    await firstWindow.locator('#connect-db-btn').click();
    FS.rmSync(dir, { recursive: true, force: true });
  });

  test('MPQ editor creates a patch, adds a file and reads it back', async () => {
    // eslint-disable-next-line playwright/no-skipped-test
    test.skip(
      process.env['ImageOS'] === 'ubuntu22',
      'the StormLib prebuild needs the libstdc++ of GCC 14, Ubuntu 22.04 has the one of GCC 12',
    );

    const dir = FS.mkdtempSync(PATH.join(OS.tmpdir(), 'keira-e2e-mpq-'));
    const patch = PATH.join(dir, 'patch-4.MPQ');
    const source = PATH.join(dir, 'Spell.txt');
    FS.writeFileSync(source, 'Keira Fireball');
    // Native dialogs cannot be driven: answer them from the main process.
    await app.evaluate(
      ({ dialog }, paths) => {
        dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath: paths.patch });
        dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [paths.source] });
      },
      { patch, source },
    );

    await firstWindow.locator('#offline-mode-btn').click();
    await firstWindow.locator('#mpq-editor').click();
    await firstWindow.getByTestId('new-patch').click();
    await expect(firstWindow.getByTestId('mode-writable')).toBeVisible();

    await firstWindow.getByTestId('add-files').click();
    await firstWindow.getByTestId('prompt-input').fill('DBFilesClient');
    await firstWindow.getByTestId('prompt-ok').click();
    await expect(firstWindow.getByTestId('file-count')).toContainText('1');

    await firstWindow.getByTestId('search').fill('spell');
    await firstWindow.getByTestId('file-row').click();
    await expect(firstWindow.getByTestId('preview-text')).toHaveText('Keira Fireball');
    expect(FS.readFileSync(patch).subarray(0, 4).toString('latin1')).toBe('MPQ\x1a');

    await firstWindow.getByTestId('close').click();
    await firstWindow.locator('#connect-db-btn').click();
    FS.rmSync(dir, { recursive: true, force: true });
  });

  test.afterAll(async () => {
    // a failed run must not leave the next one starting offline
    await firstWindow.evaluate(() => localStorage.removeItem('offlineMode'));
    await context.tracing.stop({ path: 'e2e/tracing/trace.zip' });
  });
});
