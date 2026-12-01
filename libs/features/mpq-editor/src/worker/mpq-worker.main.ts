/* v8 ignore file */
// Entry point of the MPQ utility process, forked by `main.ts`. Each message from the main process carries the
// MessagePort of one renderer connection (a reload opens a new one), or asks the process to quit.
import * as fs from 'fs';
import * as path from 'path';
import type * as StormLib from '@jamiephan/stormlib';
import type { MessagePortMain } from 'electron';
import { loadStormLib, MpqWorker, UnavailableMpqWorker } from './mpq-worker';
import { MPQ_QUIT, MpqResponse } from './mpq-protocol';

// Loaded with `require` inside `loadStormLib`, not imported: a native module that cannot load would otherwise kill the
// process before it could tell the renderer why.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const storm = loadStormLib(() => require('@jamiephan/stormlib') as typeof StormLib);

const workers = new Set<MpqWorker | UnavailableMpqWorker>();

process.parentPort.on('message', async ({ data, ports }: { data: unknown; ports: MessagePortMain[] }) => {
  if (data === MPQ_QUIT) {
    await Promise.all([...workers].map((worker) => worker.dispose()));
    process.exit(0);
  }
  const [port] = ports;
  const send = (response: MpqResponse): void => port.postMessage(response);
  const worker = 'codeName' in storm ? new UnavailableMpqWorker(storm, send) : new MpqWorker(storm, fs, path, send);
  workers.add(worker);
  port.on('message', ({ data: message }) => worker.handle(message));
  // The renderer went away (reload, window closed): stop its requests and close its archives, so StormLib writes
  // out their tables.
  port.on('close', () => worker.dispose().then(() => workers.delete(worker)));
  port.start();
});
