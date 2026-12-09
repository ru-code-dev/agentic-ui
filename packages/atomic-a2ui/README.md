# atomic-a2ui

A2UI v0.9 for a host chat: six components (Grid, Flex, Button, Title, Text, Caption), a validator and a React renderer.
The package renders and validates; it never sends anything. The host decides which element of its own messages is A2UI
and passes that element's `data` (plain A2UI v0.9 messages).

## Consumer API (`atomic-a2ui`)

| Export                                            | What                                                                                                                                                                                                                                    |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `validate(data)`                                  | `{ ok: true, messages }` or `{ ok: false, errors }` against the atomic catalog; updates of surfaces not created in `data` are rejected                                                                                                  |
| `<A2UISurface id data onAction onError fallback>` | renders one reply; never throws into the host (`fallback(failure)` is shown, `onError(failure)` is called once per failure)                                                                                                             |
| `<A2UIStore>`                                     | optional, around the chat: a later reply updates an earlier surface in place; history re-renders never re-apply; replies apply in the order their `<A2UISurface>` mount: render them oldest first and keep earlier A2UI replies mounted |
| `useA2UIStore().validate(data, id?)`              | `validate` plus the store's checks: updates only to surfaces the store holds, references resolve against this data plus the store                                                                                                       |

No provider: the components are plain elements (`div`, `h2`, `p`, `button`) with inline styles, so they take the host's
font and colours; `<A2UISurface>` wraps itself in nothing and there is no provider export.

Data files: `atomic-a2ui/catalog.json`, `atomic-a2ui/prompt.md` (the system prompt for an agent) and
`atomic-a2ui/contract-version.json`.

Node-safe entry `atomic-a2ui/validate`: `validate`, `contract` (the schema-only catalog), `CATALOG_ID`, `AtomicStore`
(the store over a catalog you pass: `contract` for the state alone), `INCREMENTAL_VALIDATION`, `createdSurfaceIds`,
`updatedSurfaceIds`. It imports no component, no React renderer and no UI library, so a Node script (a referee, a
generator) loads it without a DOM; the consumer entry `atomic-a2ui` is for a browser.

## The optional message id

`<A2UISurface id>` and `validate(data, id)` take the id the host already has for the message (the one it uses as a React
`key`; with several A2UI parts in a message, make it unique per part, e.g. `${message.id}/${index}`).

- With an id the store identifies a reply exactly: the same id with the same data again is the same reply (a history
  re-render: nothing is applied again, no error), and two replies with equal data but different ids both apply. The same
  id with different data is rejected loudly: `validate(data, id)` answers `ok: false` and `<A2UISurface id>` calls
  `onError` with the error `id '<id>' was already used for another reply`; the earlier reply stays as it was. A reply that
  was not applied under that id (it failed) holds nothing: new data under the same id is validated against the store as
  it is now. A later reply with another id still updates an earlier surface by its `surfaceId`.
- Without an id the store recognises a reply by its content (today's behaviour): an identical reply that arrives as another
  message is applied again, an identical one that comes back after a re-render is the same reply. Two cases are ambiguous
  by content alone: `validate` answers `ok` for a reply identical to one the store accepted earlier even when its surface
  was deleted since, and in a virtualized list that remounts out of order an identical later refresh can claim the earlier
  one's entry. Pass the id to avoid both.

## Style props (ATOMIC-R17)

The contract (`src/contract/style.ts`) holds the names and the Zod of the style props, nothing about CSS. Each
prop is defined once in `STYLE`; a group is a name list over it (`GROUPS`: `PADDING` = `p px py pt pb pl pr`,
`MARGIN` = `m mx my mt mb ml mr`, `GAP` = `gap`, `DIMENSIONS` = `w h minW minH maxW maxH`, `SURFACE` =
`borderRadius shadow`); `styleProps(…)` takes groups and single keys mixed (`styleProps(MARGIN, "w")`). The value
forms: a padding or gap length is a JSON integer `n` (a step: `n` × 4px), `"<n>px"` or `"<n>%"` — a bare number is a
step, a string carries its unit, so `4` and `"4"` are never confused (`"4"` is rejected); a margin adds `"auto"`;
`w`, `h`, `minW`, `minH` add `"fit-content"`, `"min-content"`, `"max-content"`; `maxW`, `maxH` add `"none"`;
`borderRadius` is `"none" | "sm" | "md" | "lg" | "xl" | "full"` or `"<n>px"`; `shadow` is
`"none" | "sm" | "md" | "lg" | "xl"`. In `catalog.json` every value form is one `$defs` entry (`Length`,
`MarginLength`, `Size`, `MaxSize`, `Radius`, `Shadow`), every group one `$defs` entry whose props `$ref` those, and a
component whose schema holds every key of a group references the group in its `allOf` (next to A2UI's
`ComponentCommon`) while a single key stays inline; the prompt lists each value definition and each group once
under "Style props" and a component's entry says only `` - style: margin + `w` ``. Adding a group is one line in
`GROUPS`; adding a prop is one line in `STYLE` (and, if it belongs to a group, its name in that list).

The CSS mapping the six components use lives apart, in `src/styles/`: `css.ts` (`cssOf(rest)`: a step → `${n * 4}px`,
pixels, percentages, `auto` and the keywords pass through, `h`/`maxH`/`minH` → `height`/`maxHeight`/`minHeight`) and
`tokens.ts` (the radius, shadow and font-size tables, in px, no rem; the heading weight and line-height, no font family (the host's); the muted colour). Nothing in
atomic's core (`src/contract`, `src/validation`, `src/render`, `src/index.ts`, `src/validate.ts`, `scripts/`) imports
it — atomic's own lint rule `atomic/styles-in-components-only` (`lint/oxlint-plugin.mjs`, proven in
`tests/lint/rules.test.ts`) allows the import from `src/components/**` and tests only — so a host that brings its own
components may replace the folder, or delete it together with the components that use it, and atomic still builds,
validates and passes its core tests.

## Adding a component

One folder `src/components/<lower-case-name>/` (`key-value-table` → the component `KeyValueTable`) with two files:
`schema.ts` — `export default schema({ ...styleProps(MARGIN, "w"), ...props }, "description")`, Zod only; the style
props are optional, a component without them is documented with its own props alone — and
`component.tsx` — `export default` an `FC<ComponentProps<typeof schema>>` (over `import type schema from
"./schema.ts"`) that renders one plain element with an inline style from `cssOf(rest)` (`src/styles/css.ts`) and the
tables of `src/styles/tokens.ts`; `title/` is the model. `scripts/components.mjs` (run by `prepare`, `build` and the
playground's dev server) writes the registry from the folders: `src/components/schemas.generated.ts` (the schemas, for
the catalog and `atomic-a2ui/validate`) and `components.generated.ts` (the renderer's implementations), both gitignored;
`node scripts/components.mjs <package folder>` writes it for a copy of the package (its tests use that, never this tree).

Adding, changing or removing a component needs no test edit in this package: run `pnpm test -u` and commit the snapshots
(`tests/src/components/__snapshots__/snapshots.test.tsx.snap`). The one generic snapshot test
(`tests/src/components/snapshots.test.tsx`) renders every registered component from a minimal instance derived from
its schema (its required props: a string gets the prop's name, an enum its first token, a number its smallest value, a
list stays empty) and, for a component with an enum `size` prop, one instance per token; an optional
sample.json in the component's folder (props merged over that instance) is the author's way to give the snapshot a
fuller or a valid instance when the derived one is refused. Every other test uses the test-only components under
`tests/components/` (`Box`, `Label`, `Press`), never the real ones; tests beyond the snapshot are the component
author's. The test environment loads `tests/polyfills.ts` first: minimal stubs for `ResizeObserver`, `window` and
`document`, each only when missing, for a component whose library touches them at import; add more there. A
component's files may carry comments; coverage of `src/components/**` is reported but not held to 100%.

**Any Zod (ATOMIC-R16, DEC-128).** A schema is any Zod; the build refuses no form. The page validates a reply with
the Zod itself; the reference agent server (`apps/agent-server`), with the JSON Schema the catalog generator
(`@a2ui/web_core`'s spec shaper) writes from it, checks the subset of JSON Schema its `validation/schema.py` names
and raises on a keyword outside it (a string `.min()` emits a length keyword: `pnpm run handover` and the server's
tests stop on it; `pnpm build` and the page do not); a rewrite of that server in Node on atomic's own `validate` is
planned. In
`ComponentProps`, a prop is the resolved child references only when its schema is `ChildListSchema`; a plain
`z.array(z.string())` is a `string[]`, and a `z.record()` (any type with a string index, a `.passthrough()` object
too) is the record the Zod infers.

A UI library the component imports goes into `peerDependencies` (the host's own copy, like React) or
`dependencies` (installed with atomic), never only into `devDependencies`: the build (`tsdown.config.ts`,
`inlineOnly`) keeps dependencies and peers external and stops on an import that is neither — except the one
devDependency it bundles, `@a2ui/agent` (the `inlineOnly` list: its code is inlined into `dist/`, so a host does not
install it).
Removing a component is removing its folder and, in a consumer, every example, script, rule or fixture that still
names it. In this repo: under `packages/atomic-a2ui-playground/src/`, its demo JSON, every composition that uses it
and the mock rules answering those, and an edit of every other component demo, the Scripted script and any remaining
mock rule that names it (swapped for a component of the same kind, or the instance dropped); in the agent server,
its fallback surface (`apps/agent-server/src/agentic_ui_server/conversation/fallback.py`, a Flex of a Title, a Text
and a Button — `pnpm build` refuses a fallback the catalog cannot validate) and the contract example
(`http/contract_examples.py`: Flex, Title, Text), each swapped for a component of the same kind, or dropped (no other
component takes an action: removing Button drops the fallback's retry button, and the fallback then offers no
retry). `pnpm test -u` here
drops its snapshot; in this package and in `atomic-a2ui-playground` no test to edit, whichever built-in goes (proven
for each of the six in ATOMIC-R11, in these two packages); the playground app's unit tests, its e2e specs (the
scripted agent `e2e/agent/fake-agent.mjs` and `e2e/support/kits.ts` included) and the server's tests use the
built-ins as fixtures and are edited with them. Adding a component, with or without style props, with an enum nested
in a value, with no text at all, with a text only bound to the data model, with a boolean prop named `label`, or
under a multi-word name that sorts first in the Components sidebar (`BoundNote`), edits no test anywhere in the repo
(checked in ATOMIC-R12, R13, R14 and R15 — eighteen at once in R15, with the R15 server; see "Any Zod" above for
the reference server's keyword subset: root
`pnpm build`, `pnpm run handover`, `pnpm test -u` here, the kit's and the playground's unit tests, the server's
tier 1 — it reads `validator-cases/cases.json`, `pnpm run handover`'s — and the e2e; a text-less demo gives its root
a width, e.g. `"w": "240px"`, so the Components page's card, shrunk to the demo's content, draws it). The system prompt
(`prompt.md`) names no component in its fixed text: its component list is generated from the registry, and it
carries no example (a consumer adds its own).

## As a project of its own

`atomic-a2ui` builds, tests and lints with nothing outside its folder: `pnpm install --frozen-lockfile` (its own
`pnpm-lock.yaml`, `packageManager` and `pnpm-workspace.yaml`; every version is pinned; its `prepare` writes the
component registry — a repo-only script: `prepack` strips it from the packed manifest and `postpack` puts it back
(`scripts/pack-manifest.mjs`), since the tarball ships `dist/` alone and a host must see no install script), then `pnpm build`, `pnpm test` (RTL/jsdom, 100% coverage enforced outside `src/components/**`), `pnpm typecheck`, `pnpm lint`
(`.oxlintrc.json`, `lint/oxlint-plugin.mjs`: no UI library or CSS in `src/`, a schema is Zod-only, a component imports
its schema as a type only, no `export *`, block-body effects) and `pnpm fmt:check`. Every export a host can import has a JSDoc (`tests/docs/public-api.test.ts`); nothing else has a
comment, the components excepted. `atomic-a2ui/raw-text` is the `?raw` build plugin other packages' tsdown or Vite configs use.

## Using it from another project

- As a package (a registry install, or a packed tarball as a `file:` dependency): React and react-dom are peers, so the
  host's own copies are the only ones.
- For development against a checkout of its own: take it as `file:<folder>`, not `link:<folder>`. A `link:` is a bare
  symlink that keeps the folder's own `node_modules`, so the host bundles a second React, `@a2ui/*` and zod next to its
  own ("Invalid hook call"). A `file:` dependency is installed like a package, in the host's context. A
  host that wants to switch between the registry version and a local folder does it in a pnpm `readPackage` hook behind a
  local switch (this repo's `.pnpmfile.cjs`). The install holds hard links of the folder, so a rebuild of the folder shows
  in the host's tests and builds after the next `pnpm install`.

## Releasing

Versions come from [beachball](https://microsoft.github.io/beachball/) (`beachball.config.cjs`: the base branch
`origin/main`, nothing else; the registry and its token come from the `.npmrc` of the machine that publishes). Every
change that touches the package comes with one change file: `pnpm change` (asks for the bump type and a description,
writes `change/*.json`; commit it with the change). `pnpm check:change` fails when a change since `origin/main` has no
change file. The release runs on CI from `main`:

```sh
pnpm i --frozen-lockfile && pnpm build && pnpm test && pnpm release
```

`pnpm release` (`beachball publish -y`) bumps `version` from the change files, writes `CHANGELOG.md`, publishes
`dist/` (+ `README.md`, `package.json`), commits the bump, tags it and pushes. It works the same inside the
monorepo (run it in this folder) and in an extracted `atomic-a2ui` repository.
