/* v8 ignore file */
// Entry point of the MPQ utility process, forked by `main.ts`. Each message from the main process carries the
// MessagePort of one renderer connection (a reload opens a new one).
import * as fs from 'fs';
import * as path from 'path';
import * as stormlib from '@jamiephan/stormlib';
import type { MessagePortMain } from 'electron';
import { MpqWorker } from './mpq-worker';

process.parentPort.on('message', ({ ports }: { ports: MessagePortMain[] }) => {
  const [port] = ports;
  const worker = new MpqWorker(stormlib, fs, path, (response) => port.postMessage(response));
  port.on('message', ({ data }) => worker.handle(data));
  // The renderer went away (reload, window closed): close its archives so StormLib writes out their tables.
  port.on('close', () => worker.dispose());
  port.start();
});
