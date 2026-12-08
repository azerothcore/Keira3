import {
  BrowserWindow,
  Menu,
  MenuItem,
  MessageChannelMain,
  OpenDialogOptions,
  SaveDialogOptions,
  UtilityProcess,
  app,
  dialog,
  ipcMain,
  nativeImage,
  shell,
  utilityProcess,
} from 'electron';
import * as settings from 'electron-settings';
import * as path from 'path';
import * as url from 'url';

let win;
const args = process.argv.slice(1);
const serve = args.some((val) => val === '--serve');

interface UnsavedWorkDialogTexts {
  title: string;
  content: string;
  yes: string;
  no: string;
}

// Sent by the renderer (apps/keira/src/app/app.component.ts), reusing UNSAVED_WORK.* and MODAL.YES/NO from the
// i18n files; this process has no access to them. These English defaults only show before that first message.
let unsavedWorkDialogTexts: UnsavedWorkDialogTexts = {
  title: 'Discard changes?',
  content: 'A game client editor has unsaved changes. Discard them?',
  yes: 'Yes',
  no: 'No',
};

// MPQ editor: every StormLib call runs in a utility process, so a multi-GB archive or a synchronous write never
// blocks the UI. Each renderer connection gets its own MessagePort to it. Channel names: `MPQ_CHANNELS` in
// libs/features/mpq-editor/src/worker/mpq-protocol.ts.
let mpqWorker: UtilityProcess | null = null;
/** Only a hung worker waits this long: a synchronous StormLib call, such as compacting a big archive, must finish. */
const MPQ_QUIT_TIMEOUT_MS = 60_000;

function connectMpqWorker(event: Electron.IpcMainEvent): void {
  if (!mpqWorker) {
    const worker = utilityProcess.fork(path.join(__dirname, 'mpq-worker', 'mpq-worker.main.js'), [], { serviceName: 'Keira3 MPQ' });
    worker.on('exit', (code) => {
      mpqWorker = null;
      BrowserWindow.getAllWindows().forEach((window) => window.webContents.send('mpq:exit', code));
    });
    mpqWorker = worker;
  }
  const { port1, port2 } = new MessageChannelMain();
  mpqWorker.postMessage(null, [port1]);
  event.sender.postMessage('mpq:port', null, [port2]);
}

function registerIpcHandlers(): void {
  ipcMain.on('mpq:connect', connectMpqWorker);
  ipcMain.on('unsaved-work:dialog-texts', (_event, texts: UnsavedWorkDialogTexts) => {
    unsavedWorkDialogTexts = texts;
  });
  ipcMain.handle('dialog:open', (event, options: OpenDialogOptions) =>
    dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender) as BrowserWindow, options),
  );
  ipcMain.handle('dialog:save', (event, options: SaveDialogOptions) =>
    dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender) as BrowserWindow, options),
  );
}

function createWindow() {
  const hasPreviousSettings = settings.hasSync('user_settings.width');
  const width = hasPreviousSettings ? Number(settings.getSync('user_settings.width')) : 1024;
  const height = hasPreviousSettings ? Number(settings.getSync('user_settings.height')) : 768;
  const pox_x = hasPreviousSettings ? Number(settings.getSync('user_settings.pos_x')) : 0;
  const pos_y = hasPreviousSettings ? Number(settings.getSync('user_settings.pos_y')) : 0;

  // Create the browser window.
  win = new BrowserWindow({
    x: pox_x,
    y: pos_y,
    width: width,
    height: height,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false, // TODO: change this once Spectron supports it
    },
    icon: nativeImage.createFromPath('src/assets/img/ac.png'),
  });

  if (serve) {
    require('electron-reload')(__dirname, {
      electron: require(`${__dirname}/node_modules/electron`),
    });
    win.loadURL('http://localhost:4200');
  } else {
    win.loadURL(
      url.format({
        pathname: path.join(__dirname, 'dist/browser/index.html'),
        protocol: 'file:',
        slashes: true,
      }),
    );
  }

  if (serve) {
    win.webContents.openDevTools();
  }

  win.on('close', function (e) {
    //Save the settings
    const bounds = win.getBounds();
    settings.setSync('user_settings', {
      width: bounds.width,
      height: bounds.height,
      pos_x: bounds.x,
      pos_y: bounds.y,
    });
  });

  // Emitted when the window is closed.
  win.on('closed', () => {
    // Dereference the window object, usually you would store window
    // in an array if your app supports multi windows, this is the time
    // when you should delete the corresponding element.
    win = null;
  });

  // open links in the default browser
  win.webContents.on('new-window', function (event, link) {
    event.preventDefault();
    shell.openExternal(link);
  });

  // Electron's `beforeunload` cancels the close silently, with no dialog of its own: ask here instead.
  win.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: [unsavedWorkDialogTexts.yes, unsavedWorkDialogTexts.no],
      defaultId: 1,
      cancelId: 1,
      title: unsavedWorkDialogTexts.title,
      message: unsavedWorkDialogTexts.content,
    });
    if (choice === 0) {
      event.preventDefault();
    }
  });
}

try {
  // This method will be called when Electron has finished
  // initialization and is ready to create browser windows.
  // Some APIs can only be used after this event occurs.
  app.on('ready', function () {
    registerIpcHandlers();
    createWindow();

    // Navigation Top Bar
    const navMenu: Electron.MenuItemConstructorOptions[] = [
      {
        label: app.name,
        submenu: [{ role: 'quit' }],
      },
      {
        label: 'Edit',
        submenu: [
          { role: 'undo' },
          { role: 'redo' },
          { type: 'separator' },
          { role: 'cut' },
          { role: 'copy' },
          { role: 'paste' },
          { role: 'delete' },
          { type: 'separator' },
          { role: 'selectAll' },
        ],
      },
      {
        label: 'Window',
        submenu: [
          { role: 'reload' },
          { role: 'forceReload' },
          { type: 'separator' },
          { role: 'toggleDevTools' },
          { type: 'separator' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { role: 'resetZoom' },
          { type: 'separator' },
          { role: 'togglefullscreen' },
          { role: 'minimize' },
          { role: 'close' },
        ],
      },
      {
        label: 'Help',
        submenu: [
          {
            label: 'Keira3',
            submenu: [
              {
                label: 'Keira3 Repository',
                click: () => {
                  shell.openExternal('https://github.com/AzerothCore/Keira3');
                },
                accelerator: process.platform === 'darwin' ? 'Cmd+F+1' : 'F1',
              },
              {
                label: 'Report a Bug',
                click: () => {
                  shell.openExternal('https://github.com/AzerothCore/Keira3/issues/new');
                },
              },
            ],
          },
          {
            label: 'AzerothCore',
            submenu: [
              {
                label: 'AzerothCore Repository',
                click: () => {
                  shell.openExternal('https://github.com/azerothcore/azerothcore-wotlk');
                },
              },
              {
                label: 'Report a Bug',
                click: () => {
                  shell.openExternal('https://github.com/azerothcore/azerothcore-wotlk/issues/new/choose');
                },
              },
            ],
          },
          {
            label: 'Wiki',
            click: () => {
              shell.openExternal('https://www.azerothcore.org/wiki/database-world');
            },
            accelerator: 'CmdorCtrl+H',
          },
          {
            label: 'Join our Discord',
            click: () => {
              shell.openExternal('https://discord.com/channels/217589275766685707/536630256048799744');
            },
          },
        ],
      },
    ];

    const menu = Menu.buildFromTemplate(navMenu);
    Menu.setApplicationMenu(menu);

    // Right-Click Menu
    const ctxMenu = new Menu();
    ctxMenu.append(new MenuItem({ role: 'undo' }));
    ctxMenu.append(new MenuItem({ role: 'redo' }));
    ctxMenu.append(new MenuItem({ type: 'separator' }));
    ctxMenu.append(new MenuItem({ role: 'cut' }));
    ctxMenu.append(new MenuItem({ role: 'copy' }));
    ctxMenu.append(new MenuItem({ role: 'paste' }));
    ctxMenu.append(new MenuItem({ role: 'selectAll' }));
    ctxMenu.append(new MenuItem({ type: 'separator' }));
    ctxMenu.append(new MenuItem({ role: 'toggleDevTools' }));

    win.webContents.on('context-menu', function () {
      ctxMenu.popup(win);
    });

    win.webContents.setWindowOpenHandler(({ url }) => {
      shell.openExternal(url);
      return { action: 'deny' };
    });
  });

  // Killing the worker in the middle of an add would leave the archive without its tables: let it stop its requests
  // and close its archives first ('quit' is MPQ_QUIT in libs/features/mpq-editor/src/worker/mpq-protocol.ts).
  app.on('will-quit', (event) => {
    const worker = mpqWorker;
    if (worker) {
      event.preventDefault();
      const timeout = setTimeout(() => worker.kill(), MPQ_QUIT_TIMEOUT_MS);
      worker.once('exit', () => {
        clearTimeout(timeout);
        app.quit();
      });
      worker.postMessage('quit');
    }
  });

  // Quit when all windows are closed.
  app.on('window-all-closed', () => {
    // On OS X it is common for applications and their menu bar
    // to stay active until the user quits explicitly with Cmd + Q
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('activate', () => {
    // On OS X it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (win === null) {
      createWindow();
    }
  });
} catch (e) {
  // Catch Error
  // throw e;
}
