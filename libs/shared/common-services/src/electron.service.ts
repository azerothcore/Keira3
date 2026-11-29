/* v8 ignore file */
import { Service } from '@angular/core';
import * as childProcess from 'child_process';
// If you import a module but never use any of the imported values other than as TypeScript types,
// the resulting javascript file will look as if you never imported the module at all.
import { ipcRenderer, webFrame, webUtils } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

@Service()
export class ElectronService {
  ipcRenderer!: typeof ipcRenderer;
  webFrame!: typeof webFrame;
  webUtils!: typeof webUtils;
  childProcess!: typeof childProcess;
  fs!: typeof fs;
  path!: typeof path;

  constructor() {
    // Conditional imports
    if (this.isElectron()) {
      this.ipcRenderer = window.require('electron').ipcRenderer;
      this.webFrame = window.require('electron').webFrame;
      this.webUtils = window.require('electron').webUtils;

      this.childProcess = window.require('child_process');
      this.fs = window.require('fs');
      this.path = window.require('path');
    }
  }

  isElectron = () => {
    return window && window.process && window.process.type;
  };
}
