# keira-features-dbc-editor

View and edit the DBC and DB2 files of every World of Warcraft client. All reading and writing is done by the
[`@helias32/dbc-ts`](https://github.com/wowgaming/dbc-ts) package, which this lib reaches only through `DbcCodecService`.

- Columns come from the bundled [WoWDBDefs](https://github.com/wowdev/WoWDBDefs) definitions (CC BY-SA 4.0) of the builds
  in `DBC_BUILDS`, from 1.12.1 to 12.1.7 plus modern Classic. Each build is a lazy chunk, loaded when a file needs it.
- Which build is used depends on the format:
  - WDBC, WDB3 and WDB4: the version selected by the user (3.3.5a by default, the last choice is kept).
  - WDB2: the build in its header, or the last one of the same expansion. Changing the version by hand overrides it.
  - WDB5 and later: the build that knows the layout hash of the file, starting from the selected one.
- A table without a definition, or whose definition does not fit the file, opens with one unsigned column per field. It is
  read-only when an edit would damage the file: a WDC2 or later file with strings, which are stored as distances, or a WDB2
  file with an index, which holds the ID and string lengths of each row. A file whose fields cannot be told apart without a
  definition does not open.
- "Load definition" reads the open file with a WoWDBDefs `.dbd` file, for other patches and custom tables. The definition is
  used again for the files of the same table and version until the app closes or the version of the open file is changed by hand.
- Up to 3.x a `locstring` is one column showing the chosen locale; editing it changes only that locale. From 4.x on it is a
  plain string.
- Rows of encrypted sections whose key the extractor did not have are not in the file: the editor shows how many.
- Saving a WDBC or WDB2 file keeps the row order and the bytes of everything that was not changed, so an unchanged table is
  written back byte for byte. The desktop app writes over the opened file; the web build downloads it.
- WDB3 and later files are encoded again after an edit. This was only checked on test files, so they are never overwritten:
  there is only "Save as". The app cannot tell whether that dialog was cancelled, so the changes still count as unsaved.
- `DbcGridComponent` keeps only the visible rows and columns in the DOM, so tables such as `Spell.dbc` (about 50,000
  rows and 170 columns once arrays are split) scroll smoothly. `DbcTable` is mutable, so the editor bumps a `revision`
  signal after each change.
