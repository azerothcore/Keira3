# keira-features-mpq-editor

Browse, extract, create and merge the MPQ archives of the World of Warcraft 3.3.5a client (desktop app only). MPQ reading
and writing is done by [StormLib](https://github.com/ladislav-zezula/StormLib) through the
[`@jamiephan/stormlib`](https://www.npmjs.com/package/@jamiephan/stormlib) N-API binding.

## Processes

StormLib's writes are synchronous and opening a client archive takes seconds, so every StormLib call runs in an Electron
utility process, never in the renderer:

- `src/worker/` is plain TypeScript compiled for that process by `tsconfig-worker.json` into `mpq-worker/` (packaged
  by electron-builder). Files there may only import from that folder. `mpq-worker.main.ts` is the entry point,
  `MpqWorker` serves requests, `mpq-protocol.ts` defines the messages.
- `main.ts` forks the process on the first `mpq:connect` from a renderer and answers with a MessagePort to it
  (`mpq:port`). If the process dies, renderers get `mpq:exit` and the next call starts a new one. `dialog:open` /
  `dialog:save` show the native file dialogs.
- In the renderer, `MpqWorkerService` sends typed requests over the port (progress and cancel included) and
  `MpqEditorService` holds the open archive.

## Archive rules

- The open dialogs also list the MPQ archives other Blizzard games ship under another extension (`.SC2Map`, `.w3x`,
  `.scx`, …), see `MPQ_BASED_EXTENSIONS`. New archives and merge outputs are always `.MPQ`.
- Archives open read-only; writing to an existing one is an explicit action behind a warning. A new patch, or a merge
  output, never replaces an existing file.
- New archives use the 3.3.5a patch defaults: MPQ v2, `(listfile)` and `(attributes)`, zlib on every sector, no
  encryption. Each change is flushed right away.
- A full hash table (`ERROR_DISK_FULL`) is grown with `setMaxFileCount` and the file retried.
- `@jamiephan/stormlib` ships prebuilds only, so `patches/` removes its `binding.gyp`: otherwise
  `electron-builder install-app-deps` tries to compile it from sources the package does not include. For the same reason
  `allowScripts` in `package.json` blocks its install script, which compiles when the prebuild cannot load.
- The Linux prebuild needs glibc 2.33 and the libstdc++ of GCC 14, or newer: it loads on Ubuntu 24.04 and Debian 13, not
  on Ubuntu 22.04 or Debian 12, where the editor says why and disables its actions. The e2e skips it on the
  `ubuntu-22.04` runner.
