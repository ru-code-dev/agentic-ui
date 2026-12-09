# AGENTS.md — rules and commands for coding agents

Read first: this file, [`README.md`](README.md), [`packages/atomic-a2ui/README.md`](packages/atomic-a2ui/README.md)
(the kit's consumer API), [`docs/server/DEPLOY.md`](docs/server/DEPLOY.md) (deploying). The workflow records (SPEC §0 rules R1–R10, DECISIONS,
the server INTENT SV-C1..C28, PLAN/RESEARCH/EXPERIMENT, reports, traceability) are not committed product: they live
in the gitignored `WORKFLOW/project/` of a working copy, at the same relative path (e.g.
`WORKFLOW/project/docs/DECISIONS.md`, `WORKFLOW/project/docs/server/INTENT.md`). A fresh clone carries only the
product; the workflow tools below read `WORKFLOW/project/…` and skip cleanly when it is absent.

## Layout

| Path                                       | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Edit by hand?       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- |
| `packages/atomic-a2ui/`                    | `atomic-a2ui` (lean, what a host uses): `src/` consumer API (`components/<name>/` schema + component, `contract/`, `validation/`, `render/`), the Node-safe entry `atomic-a2ui/validate` (`src/validate.ts`), `scripts/` build (`components.mjs`: the generated component registry; `catalog.json`, `prompt.md`, `contract-version.json`), the non-consumer entries `atomic-a2ui/tooling` and `atomic-a2ui/raw-text` (the `?raw` build plugin), its own configs, `lint/` and `tests/` (`components/`: the test-only components every test but the snapshot test uses; `polyfills.ts`: the test environment's DOM stubs) (standalone, see Rules)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | yes                 |
| `packages/atomic-a2ui-playground/`         | `atomic-a2ui-playground`: the atomic kit settings for the playground (`src/`: demos, mock rules, Scripted script, integrations, prompt controls, component docs, chat surfaces, the always-light provider, and the layout files `src/layout/`: preview page, chat container, bubble — plain JSX/CSS the owner edits, each with a plain default in `apps/playground/src/layout/`; the web fonts `src/fonts/`: a CSS file of `@font-face` rules with relative `url()`s next to its font files, imported by a layout file — `packages/atomic-a2ui-playground/scripts/fonts.ts` carries the CSS and every font a relative `url()` names — `./`, `../`, `fonts/x.woff2`, `x.woff2`, a quoted name with a space — into `dist/` for the kit's consumers, quoted `url("./fonts/<file>")`, nothing else to wire; a `url()` naming no font, or one inside a CSS comment, is left alone; a font it cannot carry, or two different files of one name, fail the build by name; a font a dependency imports from JavaScript (`import "./icons.woff2"`) is no CSS `url()` and stops the build the same way — serve it from the host (an absolute or scheme URL stays as written) or declare it in a CSS `@font-face`; `scripts/fonts/proof.test.mjs` in `pnpm test:integration` proves the forms reach the kit's `dist/` and the static playground) | yes                 |
| `apps/playground/src/`                     | playground (workspace, catalog, llm, agent, integration, preview)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | yes                 |
| `apps/playground/src/integration/`         | Integration section: `demos/` (shown as Code), scripted agent, Live/Scripted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | yes                 |
| `apps/playground/e2e/`                     | Playwright specs that run for every kit (`kitTest`; content from the page and the kit's demos, never a kit name); `e2e/agent/` = scripted ACP agent + server launcher                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | yes                 |
| `scripts/e2e/`                             | Playwright helpers the playground's specs share                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | yes                 |
| `apps/agent-server/src/agentic_ui_server/` | server source (one concern per module)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | yes, except `data/` |
| `apps/agent-server/tests/`                 | unittest tiers 1–4 (`tests/support/tiers.py`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | yes                 |
| `scripts/`                                 | gates: size, reports, trace, hand-over, sentinel, cache heal, standalone proof (`standalone/`), `dev.mjs` (`pnpm dev`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | yes                 |
| `WORKFLOW/project/docs/server/reports/`    | one report per phase + `<PHASE>-pnpm-check.log` (gitignored workflow record)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | yes                 |
| `WORKFLOW/`                                | gitignored: tools, builds, caches, temp, secrets, `project/` workflow records                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | never commit        |

Generated by `pnpm build`, never edited, never committed (all gitignored): `packages/atomic-a2ui/dist/`
(`catalog.json`, `prompt.md`, `contract-version.json`), atomic's component registry
`packages/atomic-a2ui/src/components/schemas.generated.ts` + `components.generated.ts` (also by `pnpm i`, see Rules),
`packages/atomic-a2ui-playground/dist/routes.json`,
`apps/agent-server/src/agentic_ui_server/data/`, `apps/agent-server/fallback.json`,
`apps/agent-server/SERVER-CONTRACT.md`, `apps/agent-server/dist/agentic-ui-server.pyz`; by `pnpm run handover` (after
the build; needs the Python): `apps/agent-server/validator-cases/cases.json` and `handover/`; and
`WORKFLOW/project/docs/TRACEABILITY.md` (from `WORKFLOW/project/docs/TRACEABILITY.ids.json` + test tags, `pnpm trace`).
A fresh clone has none of them: run `pnpm build` (with a Python 3.13 on PATH for the Python-made ones) before the server
tests, `pnpm test:integration` and the e2e, and `pnpm run handover` after it before the server tests (their tier 1 reads
`validator-cases/cases.json`: `test_validator_mutants` errors in `setUpClass` without it) (`pnpm dev` writes the server data itself; `pnpm test`, the unit tests, needs no build output). Nothing compares a generated file with a committed copy.

## Rules

- **atomic-a2ui is a project of its own** (E2): it builds, tests (RTL/jsdom, 100% coverage), type-checks, lints and
  format-checks with nothing outside its folder (own `tsconfig`, `tsdown.config.ts`, `.oxlintrc.json` +
  `lint/oxlint-plugin.mjs`, `.oxfmtrc.json`, `packageManager`, `pnpm-lock.yaml`, pnpm settings in its own
  `pnpm-workspace.yaml`; scripts `prepare`, `build`, `test`, `typecheck`, `lint`, `fmt`, `fmt:check`; `prepack`/`postpack`
  (`packages/atomic-a2ui/scripts/pack-manifest.mjs`) strip `prepare` from the packed manifest and put it back, so the tarball — `dist/`
  alone, no `scripts/` — carries no install script a host cannot run). The monorepo uses it only as an
  installed dependency (`workspace:`, a `file:` tarball, or the local switch below): no file outside the folder points into it; root scripts find it with
  `scripts/atomic-dir.mjs`, the root `pnpm lint` skips every package that carries its own `.oxlintrc.json`
  (`scripts/lint.mjs`). `pnpm check:standalone` (the last step of `pnpm check`, `scripts/standalone/proof.mjs`) proves
  both, on a copy in a temporary folder under `/tmp` that keeps its own `node_modules` (no swap): alone (`--frozen-lockfile`
  install, build, test, type-check, lint, format-check), then the two ways an extracted atomic is consumed: **packed**
  (the package packed into a tarball, the monorepo on `"atomic-a2ui": "file:<tarball>"` like a registry install) and
  **local** (the way it is developed: the local switch below points at the copy; adds `pnpm dev` in a browser with a hot
  reload of an edit in the copy's source). Each consumer phase re-runs what reads atomic (packages and playground tests
  and builds, one copy of every package in the playground bundle by its source maps, server data sync, agreement
  suites; not the full server suite); the edited files and the switch are put back, also on failure, and a
  leftover is put back by the next run. `node scripts/standalone/proof.mjs --update-lock` regenerates atomic's lockfile
  after a dependency edit. The proof refuses to run with the switch on. **React (ATOMIC-R10)**: atomic's peer range is
  `^18.2.0 || ^19.0.0` and its `devDependencies` pin the floor (`react`, `react-dom` 18.2.0, kept by its own
  lockfile), so the "alone" phase builds and tests it on 18.2 in every `pnpm check` (the phase checks the installed
  React is the floor; `scripts/standalone/hosts.test.mjs` checks the pin is the floor). Inside the workspace the root
  `pnpm-workspace.yaml` overrides `react`/`react-dom` to the playground's 18.3.1: one React and one `@a2ui/react` in
  the kit's and the playground's tests and bundles (two would mean "Invalid hook call"), so `pnpm test` and the Node
  22 proof run atomic on 18.3. After the packed phase (the monorepo, on 18.3), `scripts/standalone/hosts.mjs` installs
  the tarball into a plain Vite host on React 18.2.0 (npm `--strict-peer-deps` and pnpm strict peers, no peer warning
  or error) and on a React 19 (pnpm), builds it and renders the kit's first component demo in Chromium (`HOSTS` in
  `scripts/standalone/host.mjs`). A transitive peer a host cannot be made to resolve is pinned in atomic's
  `dependencies` (`@a2ui/markdown-it` 0.2.2: `@a2ui/react` 0.14's `^0.2.2` admits 0.2.5, which needs
  `@a2ui/web_core` ^0.17; without the pin a strict install of the tarball fails on it).
- **Developing against an outside atomic-a2ui (local switch)**: `.pnpmfile.cjs` (committed, inert by default) is a pnpm
  `readPackage` hook. With the gitignored symlink `atomic-a2ui-local` at the repo root pointing at the outside folder (the
  one with its `package.json`), `pnpm install` rewrites every `atomic-a2ui` dependency to `file:<real path>`: atomic's
  dependencies are installed in the monorepo's context (one React tree, no `resolve.dedupe`); `link:` would keep
  the folder's own `node_modules` and give two Reacts. `file:` installs hard links, so tests and builds in the monorepo see
  a rebuild of the outside folder after the next `pnpm install`; `pnpm dev` does not need it: `dev-source.ts` serves the
  outside folder's source (hot reload; its dependencies and peers are deduped to the app's and the folder is added to the files the dev server may serve), `dev-contract.ts` and
  `scripts/atomic-dir.mjs` follow its contract files, and the data sync reads its `dist` (`ATOMIC_A2UI_DIR`). Without the
  switch nothing changes. Atomic's own `pnpm-workspace.yaml` holds the install settings of an extracted copy (inside the
  monorepo pnpm reads only the root's, so `pnpm i` prints no warning about atomic's).
- **Plain rendering (ATOMIC-R4)**: `atomic-a2ui` has no UI library, no CSS-in-JS and no CSS file: each
  `src/components/<folder>/component.tsx` renders one plain element (Flex/Grid `div`, Title `h2`, Text/Caption `p`,
  Button `button`) with an inline `style` built by `src/styles/` (`css.ts`: `cssOf(rest)`; `tokens.ts`: the radius,
  shadow and font-size tables in px, the heading weight and line-height (no font family: the host's), the muted colour). The contract (`src/contract/style.ts`,
  `size.ts`, every schema and description) is separate. A `schema.ts` is Zod-only (zod, `@a2ui/web_core`, the contract
  helpers; no React, no component, no style table), and a `component.tsx` imports its `schema.ts` as a type only
  (`atomic/schema-type-only`); every import of a UI library, `@emotion/*`, `framer-motion` or a `.css` file under
  `src/` is an error (atomic's `.oxlintrc.json`, proved by `tests/lint/rules.test.ts`); `src/` never imports
  `scripts/` (`tests/scripts/boundary.test.ts`). Atomic needs no provider and exports none; the components take the
  host's font and colours.
- **Style props (ATOMIC-R17, DEC-128)**: `src/contract/style.ts` keeps names and Zod only: each prop once in `STYLE`,
  a group a name list over it (`GROUPS`: `PADDING`, `MARGIN`, `GAP`, `DIMENSIONS` = `w h minW minH maxW maxH`,
  `SURFACE` = `borderRadius shadow`; a new group is one line), `styleProps(MARGIN, "w")` takes groups and keys mixed.
  Values: a padding or gap length is a JSON integer step `n` (`n` × 4px), `"<n>px"` or `"<n>%"` (a numeric string
  is rejected: a number is a step, a string carries its unit); a margin adds `"auto"`; `w h minW minH` add
  `"fit-content" | "min-content" | "max-content"`; `maxW maxH` add `"none"`; `borderRadius` is a token
  (`none sm md lg xl full`) or `"<n>px"`; `shadow` a token (`none sm md lg xl`). `catalog.json` writes every value
  form once in `$defs` (`Length`, `MarginLength`, `Size`, `MaxSize`, `Radius`, `Shadow`) and every group once
  (`Padding`, …), each prop a `$ref`; a component whose schema holds every key of a group references it in its
  `allOf` like `ComponentCommon` (`schema()` in `src/contract/api.ts`), a single key stays inline; atomic's
  `contract.toJson()` writes those references local (`#/$defs/…`; web_core 0.14's shaper would write them against
  the common types document). The prompt lists each value definition and each group once ("Style props") and a
  component's entry says `` - style: margin + `w` ``. The CSS mapping (`cssOf`, the tables) is `src/styles/`, which
  only `src/components/**` and tests import (`atomic/styles-in-components-only`): a host may replace or delete the
  folder with the components. Grid/Flex: padding + margin + gap + dimensions + surface; Button: margin + `w`;
  Title/Text/Caption: margin.
- **Component registry (ATOMIC-R4)**: a component is one folder `src/components/<folder>/` with `schema.ts`
  (`export default schema({ …props }, "description")`: the props schema with its description, no name) and
  `component.tsx` (`export default` the render, `FC<ComponentProps<typeof schema>>` from `import type schema`); its
  name is the folder's in PascalCase (`flex` → `Flex`, `key-value-table` → `KeyValueTable`). `packages/atomic-a2ui/scripts/components.mjs`
  (plain Node, `pnpm i` through atomic's `prepare`, atomic's `build`, and `pnpm dev`'s contract watcher) scans the
  folders and writes the two gitignored files `src/components/schemas.generated.ts` (Node-safe: the schemas with their
  names, read by the catalog, the prompt, `validate` and `atomic-a2ui/validate`) and `components.generated.ts` (the
  implementations, read by the renderer), in the contract's order (grid, flex, button, title, text, caption; a new
  folder after them, alphabetically; `CONTRACT_ORDER`), writing only what changed; a folder with one of the two files,
  or a name outside `lower-case-words`, fails with a message naming it. No `import * as` anywhere
  (`tests/scripts/components.test.ts`).
- **Node-safe (NODE-SAFE, ATOMIC-R3)**: Node-side code never loads a component implementation or a UI library (their
  modules may touch `window` at import). `atomic-a2ui/validate` (`validate`, `contract`, `CATALOG_ID`, `AtomicStore`,
  `INCREMENTAL_VALIDATION`, `createdSurfaceIds`, `updatedSurfaceIds`) reaches no `component.tsx`, no `src/render/`, no
  React (`tests/scripts/validate-entry.test.ts`); the server's referees (`apps/agent-server/tests/agreement/*.mjs`) and
  every Node script import only it. The playground build lists each kit's pages from the kit package's `routes.json`
  (data its build writes: `packages/atomic-a2ui-playground/scripts/routes.ts`, exported as
  `atomic-a2ui-playground/routes.json`; `apps/playground/scripts/kit-routes.ts`), never by loading the kit. `pnpm build`
  makes artifacts only; the validator cases (the referees) are `pnpm run handover`'s. No DOM stub in Node-side code;
  the only stubs are in the test environments of atomic and of the kit, `packages/atomic-a2ui/tests/polyfills.ts` and
  `packages/atomic-a2ui-playground/tests/polyfills.ts` (each first in its `setupFiles`: minimal `ResizeObserver`,
  `window`, `document`, each only when missing, for a component whose library touches them at import — the kit's
  tests load atomic's built components; the owner adds more stubs there; `tests/polyfills.test.ts` in each loads a
  module that constructs a `ResizeObserver` at import), which no build, script or referee loads.
  `scripts/node-safe/proof.test.mjs` (`pnpm test:integration`) wires a module that throws on `window` at import into a
  component and proves atomic's build, its Node-safe entry, the referees, the kit build, `pnpm build` and
  `pnpm run handover` all pass while the consumer entry does throw.
- **Comments (E2)**: the sources of `atomic-a2ui` carry no comment but a JSDoc on each public export (the consumer
  entry, `./tooling`, `./raw-text`: description, `@param`, `@returns`; `tests/docs/public-api.test.ts` fails on a missing
  one or a stray comment), the components excepted: `src/components/**` is the component authors' and may carry
  comments; `atomic-a2ui-playground` only the one-line JSDoc of its three layout files
  (`tests/comments.test.ts`).
- **Code (DEC-047, DEC-050)**: `pnpm lint` 0 errors 0 warnings (`--deny-warnings`), `pnpm typecheck` 0, `pnpm run
lint:python` (ruff) 0; no `export *` / `export * as` anywhere; `import * as` only as a reasoned lookup table with
  a disable comment (none in `atomic-a2ui` or `atomic-a2ui-playground`); every
  hand-written source file ≤ 250 lines (`pnpm check:size`);
  no `.only`, no unexplained `.skip`, no `@ts-ignore`; formatting is done by `.githooks/pre-commit` on commit.
- **Tests (ATOMIC-R5, ATOMIC-R9)**: tests prove behaviour; no test that only restates a value or checks that something
  exists (an export list, a constant equal to itself). Atomic's tests are independent of its components: every test
  but the generic snapshot test uses the test-only components of `packages/atomic-a2ui/tests/components/` (`Box`,
  `Label`, `Press`, a registry of the same shape as the generated one; `vite.config.ts` has two vitest projects,
  `unit` with the registry aliased to it and `components` with the real one), and a test about "every registered
  component" derives the list from the registry, never from a hard-coded one. Components are covered by DOM snapshots:
  the one generic `tests/src/components/snapshots.test.tsx` renders every registered component from a minimal instance
  derived from its schema (the required props; the first token of an enum, the smallest number, an empty list, the
  prop's name for a string) and, for one with an enum `size` prop, every token, and compares with the committed
  `__snapshots__/snapshots.test.tsx.snap`; an optional sample.json in the component's folder (props merged over that
  instance) is the author's way to give the snapshot a fuller or a valid instance. Adding, changing or removing a
  component needs no test edit: run `pnpm test -u` in atomic and commit the snapshots; tests beyond the snapshot are the
  component author's. Snapshots follow vitest's default (DEC-119): run locally, a missing or deleted one is written and
  the test passes; with `CI` set, a missing or obsolete one fails; a changed one fails everywhere, and `pnpm test -u`
  rewrites them and removes the obsolete ones, on purpose. Coverage: `src/components/**` is reported but outside the
  100% threshold, everything else of `src/` and `scripts/` stays at 100%. A constant is covered when its module loads:
  an unused contract constant needs no test.
- **Package boundaries (DEC-099, DEC-101)**: code in a package or app uses another one only as `import … from "<name>"`
  (listed in its package.json, resolving to the other's built `dist/`); `../` paths only inside its own folder (root
  `scripts/` and `WORKFLOW/` excepted); every `exports` target is under `dist/`; no tsconfig `paths` into another
  package. `pnpm check:boundaries` (in `pnpm check`,
  proven by `scripts/boundaries/scan.test.mjs`) enforces it. Packages build before their consumers: `pnpm build:packages`
  (`typecheck`, `test`, `test:e2e`, `build` do it; `pnpm dev` builds a package only while its `dist`
  is missing).
- **Dev loop (LR-01..LR-04)**: the one exception to "dist only" is `vp dev`: `apps/playground/scripts/dev-source.ts`
  (`DEV_SOURCE`) aliases the exports of `atomic-a2ui` and `atomic-a2ui-playground` to their source (the packages are found through the
  app's `workspace:` dependencies or the local switch's folder; one installed from a registry or a `file:` tarball has
  no source and stays a dist package, `dev-source-installed.test.ts`), only for
  `serve` + mode `development` (never build, `vp preview`, mode `test`; their package.json `exports` stay under
  `dist/`; `dev-resolution.test.ts` proves both sides and that `DEV_SOURCE` lists every JavaScript export). A new
  export of one of them needs its line there. `dev-contract.ts` (same folder) runs atomic's catalog script (`catalog.ts` in its `scripts/`)
  after an edit under its `src/` or `scripts/`, serves `import.meta.env.CONTRACT_VERSION` from
  `dist/contract-version.json` and reloads the page when it changes. `pnpm dev` also watches the three
  contract files (`scripts/dev/refresh.mjs`), runs `apps/agent-server/scripts/sync_data.mjs` and restarts the
  agent server. Saved chats carry the kit's `contractVersion` (`SavedChat`, `apps/playground/src/chats/chat-store.ts`);
  `clearOutdatedChats` (`src/chats/outdated-chats.ts`, called by `main.tsx` before the app renders) deletes those of
  another version and `OutdatedChatsNotice` says so.
  A dev session rewrites only the three data files of atomic's `dist`; `stale-dist.ts` ignores them, so a direct
  `vp build` after a dev session still reports the stale compiled `dist`. `pnpm test:dev-refresh` (a step of
  `pnpm check`, run alone: it edits `packages/atomic-a2ui/src/components/title/` and restores it) proves the loop in a
  real browser for `pnpm dev`.
- **URLs (ATOMIC-R17, DEC-128)**: one rule — a URL is exactly the file or folder name, lower-case with hyphens. The
  Workspace is `/workspace/` (the scratch buffer), a composition `/workspace/examples/<file>/` (the file name without
  `.json`, number included: `/workspace/examples/05-order-checkout/`), a component demo `/workspace/components/<folder>/`
  (the component's folder: `/workspace/components/key-value-table/`; its demo file is named the same); a left-menu
  click sets the URL (`apps/playground/src/workspace/buffer-route.ts`: `bufferPath`, and `installBufferRoute` keeps
  the active buffer in step with the URL on load and after every navigation, Back/Forward included); a reload or a
  pasted link opens the same item and shows the demo's original (edits stay in memory). `/` and any path with no page
  of its own go to `/workspace/` (`replace`, so Back skips it). Full screen: `/preview/examples/<file>/` and
  `/preview/components/<folder>/` render that demo directly (`previewDemoAt`); "Open in new tab" opens that URL for an
  unedited demo and the encoded `/preview/#…` link for edited or scratch content. Component pages: `/components/<folder>/`
  (`KitComponentDoc.slug`). The component's contract name stays PascalCase; the kit's `routes.json` lists its
  component demos, compositions and integrations by those names.
- **Static playground (R2-STATIC)**: `pnpm build`'s `apps/playground/dist/` works from any folder of a plain static host
  with no rule: Vite builds with the relative base, `apps/playground/scripts/static-routes.ts` writes one `index.html` per
  URL (the fixed pages and, per kit from its `routes.json`, every Workspace, full-screen and component page of its
  demos; a new kind of page with its own URL needs its route listed there) and `<meta name="app-root">` tells the app where
  the folder is (`src/app/base-path.ts`); the agent API is `api/` under the folder (`AGENT_API_BASE`). Never an absolute
  `/path` in a URL the page requests, never another origin: `apps/playground/e2e/static-offline.spec.ts` serves the built
  folder under a sub-path and at the root with no agent server and fails on any request outside it;
  `e2e/static-urls.spec.ts` walks every URL under a sub-path (click, reload, Back/Forward, direct load);
  `e2e/static-fonts.spec.ts` proves the kit's font loads there (frame, new tab, direct full-screen URL) and
  `scripts/dev/fonts-smoke.test.mjs` (`pnpm test:dev-refresh`) the same in `pnpm dev`.
- **Server (SV-C1, SV-C3)**: Python 3.13 standard library only at runtime; ruff is a dev tool in `WORKFLOW/`.
- **Models (SV-C15/SV-C17)**: the server has no model or provider in its code defaults; every LLM call goes through
  qwen to the machine's test LLM endpoint, named only by the gitignored `WORKFLOW/llm.env` (generic
  `AGENTIC_UI_LLM_*` variables). No committed file names a model id, provider, provider URL or key;
  `apps/agent-server/tests/unit/test_model_policy.py` enforces it. Provider flags for dev and tests
  are composed only by test setup code (`tests/support/tiers.py`) and the agents' env (`AGENTIC_UI_AGENT_EXTRA_ARGS`,
  `scripts/workflow-env.sh`), or sit in the gitignored `agent-server.local.toml` (SV-C15).
- **Project-local (SV-C18)**: agents run `. scripts/workflow-env.sh` in every shell; nothing is written outside the repo
  (`scripts/project-local.sh` proves it around the server tiers). The owner sources nothing: `pnpm i`, `build`, `lint`,
  `typecheck`, `test`, `fmt`, `fmt:check` and `dev` have no guard, and the commands that need an extra (`test:e2e`,
  `test:server`, `lint:python`, `fmt:python`, `check`, …) go through `scripts/extras.mjs`, which says which part of
  `bash scripts/setup-extras.sh` is missing and runs them in that env itself, like `pnpm dev` does for its children;
  temp files go to `WORKFLOW/tmp/`. Never print, copy or commit `WORKFLOW/secrets/*`.
- **Node and scripts (ROUND §6)**: the owner's CI is Node 22.16 (`engines.node >= 22.16`); no `.ts` file is run directly
  by `node` (22.16 has no unflagged type stripping): scripts are `.mjs`, TypeScript scripts run through `unrun`
  (`packages/atomic-a2ui/scripts/catalog.ts`) or the toolchain. `pnpm check:node22` and `pnpm check:standalone` prove it on the
  project-local Node 22.16; `pnpm build` without a Python 3.13 on PATH skips the Python-made server files with one line.
- **Traceability (DEC-032, DEC-068)**: a test proves a requirement with `[ID]` in its title (Python: in the docstring);
  `pnpm check:trace` fails on an unknown ID, a tag on a skipped test, a `scripts/**.test.mjs` file `pnpm check` does
  not run (A4b-P3), a test file outside every runner's include (`RUNNERS` in `scripts/traceability/run.mjs`; a Python test
  directory needs `__init__.py`, A5-05), or an in-scope ID of a done phase without ≥1 tagged test or listed check; new IDs go into
  `WORKFLOW/project/docs/TRACEABILITY.ids.json`; `pnpm trace` regenerates the matrix (the pre-commit hook does it too).
- **Process (DEC-026..030, DEC-068)**: failures are fixed, never parked; decisions inside the SV constraints are made with
  evidence and logged in `WORKFLOW/project/docs/DECISIONS.md`. Each phase writes one report
  `WORKFLOW/project/docs/server/reports/info-<PHASE>-<slug>.md`
  in the format of `WORKFLOW/project/docs/server/reports/REPORT-FORMAT.md` (zero prose, every entry with evidence), created first
  and updated with every commit; `node scripts/check-report.mjs` must pass. Proof = test names (`test:`), files
  (`file:`) and commands with counts (`cmd: … => …`); a phase's final proof is `pnpm check` green on the final tree,
  its output saved as one plain log `WORKFLOW/project/docs/server/reports/<PHASE>-pnpm-check.log`. No run dumps, content hashes or
  dump-based traceability (DEC-068); `commit:` / `run:` pointers are informational text.
- **Agents (DEC-065)**: only the orchestrator spawns agents; workers and reviewers never spawn subagents or forks. A
  worker that runs out of room commits, marks its report partial and stops.
- **Commits**: conventional message with the phase, explicit pathspecs, never stage `WORKFLOW/`, never push,
  never rewrite history; `pnpm check` green and `git status --porcelain` empty afterwards.

## Remote worker protocol (DEC-076)

A worker on another machine (same shared repo folder, same paths) is steered by the orchestrator through files only:

| File (under `WORKFLOW/remote/<TASK>/`) | Writer       | Content                                                                                                                                                                             |
| -------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BRIEF.md`                             | orchestrator | the complete task (the contract); the worker reads it first, fully                                                                                                                  |
| `STATUS.md`                            | worker       | line 1 exactly `status: running` / `waiting` / `blocked` / `done`; below, append-only, one line per checkpoint: `CP-NN \| <UTC time> \| what is done \| commit \| proof (test/cmd)` |
| `STEER.md`                             | orchestrator | append-only, one answer per checkpoint: `CP-NN \| ok`, `CP-NN \| amend: <change>` (do it, report it as the next checkpoint), `FINAL \| accepted`, `FINAL \| rework: <what>`         |
| `ASK.md`                               | worker       | only when blocked on something only the owner can do (e.g. a system library needing sudo): exactly what is needed and why; then `status: blocked`                                   |

The worker: after each checkpoint it sets `status: waiting`, then polls `STEER.md` (e.g. every 60 s) until the line for that
checkpoint appears and follows it; after the last checkpoint it sets `status: done` and waits for `FINAL` the same way.
Questions never go interactively (no chat prompts to the owner or orchestrator): append `Q-NN | <UTC time> | question |
options | recommendation` to `STATUS.md`, set `status: waiting`, and poll `STEER.md` for `Q-NN | <answer>`. Only physical
owner actions (sudo, network, hardware) go to `ASK.md` with `status: blocked`. Workers never spawn subagents (DEC-065).

## Commands per task

| Task                                | Command                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| fresh machine                       | `. scripts/workflow-env.sh`, `pnpm install --frozen-lockfile`, then `bash scripts/setup-extras.sh` (Playwright Chromium, ruff, the test qwen, Node 22.16; its Playwright step needs `node_modules`)                                                                                                                                                                                                                                                 |
| dev shell                           | `. scripts/workflow-env.sh`                                                                                                                                                                                                                                                                                                                                                                                                                         |
| dev (server + playground)           | `pnpm dev` (agent server with a real LLM through your qwen + playground, source hot reload; config `agent-server.local.toml`, created from `apps/agent-server/agentic-ui-server.example.toml` with every key but `agent.bin` and `server.port` commented out; DEC-057; with no agent CLI it still starts and says what to set; a schema edit regenerates atomic's contract files, re-syncs the server data and restarts the server; see "Dev loop") |
| change the contract / tokens        | edit, `pnpm build`, then `pnpm check`                                                                                                                                                                                                                                                                                                                                                                                                               |
| regenerate everything               | `pnpm build` (the packages' dist, server data, fallback, SERVER-CONTRACT.md, pyz) then `pnpm run handover` (validator cases, `handover/`)                                                                                                                                                                                                                                                                                                           |
| server data after a contract change | `pnpm run server:sync-data` (also part of `pnpm build`)                                                                                                                                                                                                                                                                                                                                                                                             |
| fallback, HTTP doc                  | `pnpm run server:generate` (part of `pnpm build`, before the pyz)                                                                                                                                                                                                                                                                                                                                                                                   |
| hand-over bundle                    | `pnpm run handover` (the validator cases through the Node referees, then `handover/`; a step of `pnpm check` after `build`; needs a Python 3.13)                                                                                                                                                                                                                                                                                                    |
| server tests                        | `pnpm test:server`; tier 4 over HTTP (real LLM, opt-in): `cd apps/agent-server && AGENTIC_UI_TEST_TIERS=4 "$WORKFLOW_PYTHON" -m unittest tests.integration.test_http_llm -v` (other tier-4 suites: `apps/agent-server/README.md`)                                                                                                                                                                                                                   |
| unit tests                          | `pnpm test` (every package, app and script; no Playwright, no Python; lcov + HTML coverage in `<package>/coverage/`, atomic-a2ui enforces 100%)                                                                                                                                                                                                                                                                                                     |
| integration tests                   | `pnpm test:integration` (Python 3.13: the hand-over bundle, `pnpm dev` smoke runs, a fresh clone)                                                                                                                                                                                                                                                                                                                                                   |
| dev loop in a browser               | `pnpm test:dev-refresh`                                                                                                                                                                                                                                                                                                                                                                                                                             |
| e2e                                 | `pnpm test:e2e`; tier 4 through the page: `cd apps/playground && npx playwright test -c playwright.real.config.ts`                                                                                                                                                                                                                                                                                                                                  |
| traceability                        | `pnpm check:trace`, `pnpm trace`                                                                                                                                                                                                                                                                                                                                                                                                                    |
| reports                             | `node scripts/check-report.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                     |
| clean-clone proof                   | `bash scripts/clean-clone.sh`                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Node 22.16 proof                    | `pnpm check:node22` (a fresh copy: install, build with no Python on PATH, lint, typecheck, test, fmt:check on the project-local Node 22.16)                                                                                                                                                                                                                                                                                                         |
| standalone proof                    | `pnpm check:standalone` (atomic-a2ui alone in `/tmp`, then the monorepo with a packed `file:` tarball, the hosts on React 18.2.0 and 19 by npm and pnpm, and the local switch; `--update-lock` regenerates its lockfile)                                                                                                                                                                                                                            |
| full gate                           | `pnpm check`                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## How to add a component, an example, or wire an agent (DOC-06)

- **Component**: one new folder `packages/atomic-a2ui/src/components/<lower-case-name>/` (its PascalCase form is the
  component's name) with `schema.ts` (`export default schema({ …styleProps(…), …props }, "description")`, Zod only;
  `styleProps(…)` is optional — a component without style props is documented with its own props only, no "style
  props" row)
  and `component.tsx` (`export default` an `FC<ComponentProps<typeof schema>>` over `import type schema from
"./schema.ts"`, one plain element with an inline style from `cssOf(rest)` (`src/styles/css.ts`) and the tables of
  `src/styles/tokens.ts`, like `title/`); plus one demo `packages/atomic-a2ui-playground/src/demos/components/<folder>.json`
  (the file is named like the component's folder: `key-value-table.json` for `KeyValueTable`; its `name` is free text). Nothing to
  register: `pnpm build` (or `pnpm i`, or the running `pnpm dev`) regenerates the registry, `catalog.json`,
  `prompt.md`, the contract version, the server data and `handover/` (then `pnpm check`). No test to edit, in
  atomic: `pnpm test -u` there writes the component's snapshot (and drops a removed one's); commit
  `tests/src/components/__snapshots__/snapshots.test.tsx.snap`; an optional sample.json beside the two files gives
  the snapshot the props a valid instance needs; the component's files may carry comments; tests beyond the snapshot
  are yours (see Tests). **Any Zod (DEC-128, ATOMIC-R16)**: a schema is any Zod; atomic's build refuses no form.
  The page validates a reply with the Zod itself; the reference agent server, with the JSON Schema the catalog
  generator writes from it, checks the subset of JSON Schema its `validation/schema.py` names (an unknown keyword
  raises: a string `.min()` emits a length keyword outside it and stops `pnpm run handover` and the server's
  tests, not `pnpm build` or the page); a rewrite of that server in Node on atomic's own `validate` is planned. A UI
  library the component imports goes into atomic's `peerDependencies` (the host's copy)
  or `dependencies`, never only its `devDependencies`: the build (`tsdown.config.ts`, `inlineOnly`) stops on an
  import it may neither bundle nor leave to the host. No test of atomic or of the kit names a component: atomic's tests use the
  test-only components, the kit's tests derive their names from the registry and the demos
  (`packages/atomic-a2ui-playground/tests/support/sample.ts`), the kit's demo tests take their texts, actions and
  "complex data model" compositions from the demos' own data by property (`tests/support/data.ts`; never an id, a
  text or a count), and the playground's component page routes any folder name
  the registry accepts (`/components/detail-card-variant-1/` included); the playground's own tests take the atomic kit as their
  data and do name its components. **Removing a component** (`Name`, folder `name/`) = delete the folder
  `packages/atomic-a2ui/src/components/<name>/` and, in `packages/atomic-a2ui-playground/src/`, delete its demo
  `demos/components/<folder>.json`, delete every composition `demos/compositions/*.json` that uses it and every mock
  rule `demos/mock-rules/*.json` that answers one of those compositions (or names the component), and edit every
  other component demo, the Scripted script `script.ts` and any remaining mock rule that names it (swap it for a
  component of the same kind — another container, another text — or drop the instance and its id from the
  `children` lists); and, in the agent server, edit its fixed fallback surface
  (`apps/agent-server/src/agentic_ui_server/conversation/fallback.py`: a Flex of a Title, a Text and a Button;
  `pnpm build` validates it against the catalog and stops on a component that is gone) and the `SERVER-CONTRACT.md`
  example (`http/contract_examples.py`: Flex, Title, Text), each swapped for a component of the same kind, or dropped
  (removing Button drops the fallback's retry button and its id from `children`: no other component takes an action,
  so the fallback then offers no retry). Then
  `pnpm build`, atomic `pnpm test -u` (drops its snapshot), the kit's `pnpm test`: in atomic and in the kit package no
  test to edit, whichever built-in goes (proven for each of the six in ATOMIC-R11: atomic + kit only); the kit's demos
  test names a stale demo or rule (`Unknown component type`). The playground app's unit tests, its e2e specs (incl.
  the scripted agent `e2e/agent/fake-agent.mjs` and `e2e/support/kits.ts`) and the server's tests use the built-ins
  as fixtures (a Button to press, a Flex to draw in, two compositions to list) and are edited with them: removing a
  built-in is a change of this repo, not only of atomic. Adding a component edits no test anywhere in the repo
  (checked in ATOMIC-R12, R13, R14 and R15: nine scratch components at once — with style props, without, with a nested
  enum in a list of objects, with no text at all, with a text only bound to the data model under a multi-word name
  that sorts first (`BoundNote`), with a required object prop, with an action and no text, with template children,
  and with a boolean prop named `label` — each with its demo → root `pnpm build`, `pnpm run handover`, atomic
  `pnpm test -u`, the kit's and the playground's unit tests, the server's tier 1 and the e2e pass; the demo of a
  text-less component gives its root a width (`"w": "240px"`), as the Components page's card shows the demo shrunk
  to its content and the e2e expects it drawn; the server's catalog tests take the components from atomic's
  `catalog.json`, `tests/unit/test_resources.py`, and walk the style tokens of those that have them — a top-level
  `enum` prop or a `$ref` to a `#/$defs` value definition holding one (a group's props included), never one nested
  in a value — `tests/unit/test_style_tokens.py`; the kit's demo test expects a shown
  text only for the `text`/`label` values the demo's instances carry that are a literal string, a number or a
  binding; the e2e accepts a component's name in a source tab in the folder's form too (`bound-note` for
  `BoundNote`, `bar-3d` for `Bar3d`: `namedLike` in `apps/playground/e2e/support/names.ts`, a Playwright-free helper
  with its unit test beside it — `e2e/support/*.test.ts` run with the playground's unit tests, the specs are
  `*.spec.ts`), as the Contract tab's title is the schema's path and a schema carries no name; checked again in
  ATOMIC-R15 with eighteen scratch components at once — the R14 nine, the reviewer's eight with `.min()`, `.max()`,
  `.url()`, `.int().positive()`, a nested `.strict()` list item, `z.array(z.string())`, and the digit-led `bar-3d` —
  with the R15 server; the reference server at its 77137c5 state (restored in R16, DEC-128) raises on a keyword
  outside its subset, see "Any Zod" above).
- **Example**: add `packages/atomic-a2ui-playground/src/demos/compositions/<NN-name>.json` (`{name, description,
messages}`) or `demos/components/<folder>.json`; the playground sidebar, `handover/examples/` and the validator cases
  pick it up after `pnpm build`. The system prompt (`prompt.md`, `packages/atomic-a2ui/scripts/prompt.ts`) carries no
  example and names no component in its fixed text (its component list is generated); the LLM context page offers
  the compositions and the component demos as the examples one can add to a prompt.
- **Agent**: the playground's `/agent` page (one chat for every kit, `apps/playground/src/agent/chat.ts`: the kit's
  `catalogId` and `contractVersion`, validation and rendering through the kit settings) talks to any server that
  implements our reference server's HTTP API (`apps/agent-server/SERVER-CONTRACT.md`, written by `pnpm build`; the
  server's own doc, not a `handover/` file) (`AGENT_API_BASE` in `apps/playground/src/agent/endpoint.ts`). The
  Agent page and the host-chat integrations keep their chats in the browser (IndexedDB, `apps/playground/src/chats/`,
  one list per kit and page); a server that lost a chat (409 `unknown_chat`) gets it again with the next request. An Integration
  page = one demo component + its `?raw` source in the kit's package (`packages/atomic-a2ui-playground/src/integrations/`)
  - one entry in that package's `integrations.ts`; the shell
    (`apps/playground/src/integration/`) lists them from the kit settings. Our server drives any ACP CLI configured in its TOML (`agent.bin`).
