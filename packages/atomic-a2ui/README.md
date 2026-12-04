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

Wrap your app in your `ChakraProvider` (Chakra UI v1): atomic uses the host's theme and colour mode, `<A2UISurface>` never
wraps itself in a provider and there is no provider export.

Data files: `atomic-a2ui/catalog.json`, `atomic-a2ui/prompt.md` (the system prompt for an agent) and
`atomic-a2ui/contract-version.json`.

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

## As a project of its own

`atomic-a2ui` builds, tests and lints with nothing outside its folder: `pnpm install --frozen-lockfile` (its own
`pnpm-lock.yaml`, `packageManager` and `pnpm-workspace.yaml`; every version is pinned, the Chakra patches and peer
exceptions are in `pnpm-workspace.yaml`), then `pnpm build`, `pnpm test` (RTL/jsdom, 100% coverage enforced), `pnpm typecheck`, `pnpm lint`
(`.oxlintrc.json`, `lint/oxlint-plugin.mjs`: Chakra only in `src/components/`, no `export *`, block-body effects) and
`pnpm fmt:check`. Every export a host can import has a JSDoc (`tests/docs/public-api.test.ts`); nothing else has a
comment. `atomic-a2ui/raw-text` is the `?raw` build plugin other packages' tsdown or Vite configs use.

## Using it from another project

- As a package (a registry install, or a packed tarball as a `file:` dependency): React, react-dom, Chakra, Emotion
  and framer-motion are peers, so the host's own copies are the only ones. The package ships `patches/` (Chakra v1 on
  React 18.3: the `ChakraProvider` `defaultProps` warning, the toast portal created at import); a host that wants the
  same installs lists them under `patchedDependencies`.
- For development against a checkout of its own: take it as `file:<folder>`, not `link:<folder>`. A `link:` is a bare
  symlink that keeps the folder's own `node_modules`, so the host bundles a second React, Chakra, Emotion, `@a2ui/*` and
  zod next to its own ("Invalid hook call"). A `file:` dependency is installed like a package, in the host's context. A
  host that wants to switch between the registry version and a local folder does it in a pnpm `readPackage` hook behind a
  local switch (this repo's `.pnpmfile.cjs`). The install holds hard links of the folder, so a rebuild of the folder shows
  in the host's tests and builds after the next `pnpm install`.
