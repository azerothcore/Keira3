# Editor pattern

Base classes in `@keira/shared/base-abstract-classes`:

```
SubscriptionHandler (@keira/shared/utils)
├── EditorService<T>
│   ├── SingleRowEditorService<T> → SingleRowComplexKeyEditorService<T>
│   ├── MultiRowEditorService<T>  → MultiRowComplexKeyEditorService<T>
│   └── MultiRowExternalEditorService<T>
├── HandlerService<T> → ComplexKeyHandlerService<T>
└── SearchService<T>  → SelectService<T>

EditorComponent<T>
├── SingleRowEditorComponent<T>
└── MultiRowEditorComponent<T> → LootTemplateComponent<T> → LootTemplateIdComponent<T>

SelectComponent<T>, SelectComplexKeyComponent<T>
```

Flavour:
- One row per main entity → `SingleRowEditorService` (+ component). Emits diff `UPDATE … SET … WHERE entityIdField = ?`.
- Many rows per main entity → `MultiRowEditorService` (+ component). Emits atomic `DELETE … WHERE entityIdField = ?` + `INSERT INTO … VALUES …` to replace the row set.
- Composite PK (e.g. `smart_scripts`) → `*ComplexKey*` variants (key serialised to JSON).
- `*_loot_template` table → extend `LootTemplateComponent<T>` / `LootTemplateIdComponent<T>`.

`EditorService` rebuilds `_diffQuery` / `_fullQuery` on every `form.valueChanges`. A concrete subclass declares only:
- `_entityClass`, `_entityTable`, `_entityIdField` (required)
- `_entityNameField` (optional)
- `_entitySecondIdField`, `_entityExtraIdField` (multi-row, when needed; `_entityExtraIdField` only when the secondary key alone isn't unique)
- `protected override isMainEntity = true;` for main-entity services
- inject the feature's `*HandlerService`
- call `this.init()` in the constructor

`HandlerService` (one per main entity, shared by all its editors — e.g. all Creature editors use `CreatureHandlerService`):
- Holds `_selected` entity id.
- Tracks per-table unsaved status in `_statusMap`; exposes `is*Unsaved` readonly Signals consumed by the sidebar.
- Registered as `canActivate` guard on its editor routes; redirects to `/` when no entity selected.

Select pair (`Select*Component` + `Select*Service`):
- Service declares `entityTable`, `entityIdField`, optional `entityNameField`, `fieldList` (searchable fields).
- Component renders search via `@siemens/ngx-datatable`.
- Row click → `handlerService.select(false, id, name)`. `CreateComponent` button → `handlerService.select(true, newId)` (new-entity mode).

## SQL generation

`MysqlQueryService` (`@keira/shared/db-layer`) generates SQL. Key methods:
- `getUpdateQuery<T>(table, idField, currentRow, newRow)` — diff `UPDATE`.
- `getFullDeleteInsertQuery<T>(table, rows, idField, [secondIdField], [extraIdField])` — atomic `DELETE` + `INSERT`.
- `query<T>(sql)` — custom query.

Build with `squel` and the query service's `this.squelConfig`: `squelConfig` from `@keira/shared/config` escapes strings via `sqlstring.escape` for MySQL; `SqliteQueryService` overrides it with `sqliteSquelConfig`. Bind string values as parameters (`` where('`x` LIKE ?', value) ``), never interpolate them into the condition: squel reads every `?` there as a placeholder, and only bound values get escaped. Numeric ids and keys may be interpolated.

`MysqlService` / `SqliteService` only load under Electron; guard Electron-only code with `ElectronService.isElectron()`. Under `ng:serve:web` they no-op.

## Selectors

Add a "..." picker next to a field:
- Single value → `SingleValueSelectorBtnComponent` + an `Option[]` in `libs/shared/acore-world-model/src/options/`.
- Bitmask → `FlagsSelectorBtnComponent` + a `Flag[]` in `libs/shared/acore-world-model/src/flags/` (bits start at 0).
- MySQL/DBC search → matching component under `libs/shared/selectors/src/selectors/`.

Add the selector component to the host's standalone `imports: [...]`. Common inputs: `[control]` (FormControl), `[config]` (`{ options | flags, name }`), optional `[modalClass]`, optional `[disabled]`.

## Adding a new editor

1. Model row in `libs/shared/acore-world-model/src/entities/<table>.type.ts`: class with field defaults + `*_TABLE`, `*_ID` (and optional `*_NAME`, `*_SEARCH_FIELDS`). Re-export from `src/index.ts`.
2. Pick flavour (above).
3. Place under an existing feature lib if it shares a main entity; otherwise create `libs/features/<name>` mirroring `libs/features/game-tele`, tagged `"scope:features"` in `project.json`.
4. Service: extend the base, set `_entity*` fields, inject `*HandlerService`, call `this.init()`.
5. Component: extend matching base; template uses `keira-top-bar`, `keira-query-output`, field inputs, selectors.
6. Handler: add `*_TABLE` to `_statusMap`; expose `is*Unsaved` Signal.
7. Route: append to the root route's `children` in `apps/keira/src/app/routes.ts` (DB editors stay without `OFFLINE_CAPABLE`) with `canActivate: [TheHandlerService]`; re-export component from feature lib `src/index.ts`.
8. Sidebar entry: `libs/main/main-window/src/sidebar/`.
9. Tests: `.service.spec.ts` (unit) + `.integration.spec.ts` (PageObject from `@keira/shared/test-utils`).

## Game client editors (offline mode)

Game client editors (BLP converter, DBC editor, MPQ editor) must also work in offline mode, where the user skipped the MySQL login (`AppModeService.offline()`, `@keira/shared/login-config`). A new one needs:

1. Route in `apps/keira/src/app/routes.ts` with `data: OFFLINE_CAPABLE`; `offlineModeGuard` sends every other route to `/` while offline. It checks each activated route, componentless parents included, so a nested editor marks its parent (which opens every child under it).
2. Sidebar link inside the "Game Client Editor" dropdown + `ROUTE_MENUS` entry → `gameClientEditor`.
3. No `MysqlService`/`MysqlQueryService` on the main path. Optional DB extras (e.g. item names from `item_template`) check `appModeService.offline()` and degrade. `SqliteQueryService` is fine.
4. A spec covering the offline case.
5. Unsaved state held in the routed component → a `canDeactivate` guard on its route reusing the editor's discard-changes prompt (e.g. `dbcEditorCanDeactivate`); without it, any other sidebar link silently drops the edits. Not needed when the state lives in an always-flushed root service. Also register the dirty check with `UnsavedWorkService` (`@keira/shared/login-config`) in the component's constructor, unregistering in `ngOnDestroy`: it's consulted by app-wide exits that bypass the router entirely (leaving offline mode, logout, closing the window).
