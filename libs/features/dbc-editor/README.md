# keira-features-dbc-editor

View and edit the DBC files of the World of Warcraft 3.3.5a client. All DBC reading and writing is done by the
[`@helias32/dbc-ts`](https://github.com/wowgaming/dbc-ts) package, which this lib reaches only through `DbcCodecService`.

- Columns come from the bundled [WoWDBDefs](https://github.com/wowdev/WoWDBDefs) definitions of build 3.3.5.12340
  (CC BY-SA 4.0), found by file name. A table without a definition, or whose definition does not fit the file, opens
  with one unsigned column per 4-byte field.
- A `locstring` is one column showing the chosen locale; editing it changes only that locale.
- Saving keeps the row order and the bytes of everything that was not changed, so an unchanged table is written back
  byte for byte. The desktop app writes over the opened file; the web build downloads it.
- `DbcGridComponent` keeps only the visible rows and columns in the DOM, so tables such as `Spell.dbc` (about 50,000
  rows and 170 columns once arrays are split) scroll smoothly. `DbcTable` is mutable, so the editor bumps a `revision`
  signal after each change.
