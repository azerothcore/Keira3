/* v8 ignore file */
// Entry point of the MPQ utility process, forked by `main.ts`. Each message from the main process carries the
// MessagePort of one renderer connection (a reload opens a new one), or asks the process to quit.
import * as fs from 'fs';
import * as path from 'path';
import * as stormlib from '@jamiephan/stormlib';
import type { MessagePortMain } from 'electron';
import { MpqWorker } from './mpq-worker';
import { MPQ_QUIT } from './mpq-protocol';

const workers = new Set<MpqWorker>();

process.parentPort.on('message', async ({ data, ports }: { data: unknown; ports: MessagePortMain[] }) => {
  if (data === MPQ_QUIT) {
    await Promise.all([...workers].map((worker) => worker.dispose()));
    process.exit(0);
  }
  const [port] = ports;
  const worker = new MpqWorker(stormlib, fs, path, (response) => port.postMessage(response));
  workers.add(worker);
  port.on('message', ({ data: message }) => worker.handle(message));
  // The renderer went away (reload, window closed): stop its requests and close its archives, so StormLib writes
  // out their tables.
  port.on('close', () => worker.dispose().then(() => workers.delete(worker)));
  port.start();
});
