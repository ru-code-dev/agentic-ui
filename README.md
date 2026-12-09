# agentic-ui

## Run locally

Needs Node 22.16 or newer, pnpm 10 and, for the agent server, any Python 3.13 (`python3.13`, `python3`, or
`AGENTIC_UI_PYTHON=/path/to/python`); no setup script.

1. `pnpm install --frozen-lockfile` (JavaScript dependencies only: no download, no browser, no Python). No separate
   build step and no watcher to run: `pnpm dev` builds every package whose `dist` is missing, once (the server and the
   tests read the packages' `dist`).
2. `pnpm dev` (open http://127.0.0.1:3458/agent; Ctrl+C stops both): the agent server, driving a real LLM through your
   qwen CLI, and the playground together. The first run creates `agent-server.local.toml` at the repo root
   (gitignored) from `apps/agent-server/agentic-ui-server.example.toml` (the manual: every key with its default, all
   commented out here except `agent.bin` and `server.port`) and goes on. Edit it for an LLM: `agent.bin` = your
   qwen CLI, `agent.env` = its env, then restart. With no agent CLI configured `pnpm dev` still starts: the page works,
   the terminal says `set agent.bin (the path of your qwen CLI) and agent.env` in that file and so does the Agent
   page's answer (the turn's errors). With no Python 3.13 at all `pnpm dev` still serves the playground and says in one
   line that the agent server was not started; the Agent page then shows "no agent server" (a wrong
   `AGENTIC_UI_PYTHON` stays an error: you chose it).

Edit and save, and the open page follows by itself:

- **Code** (a component, the playground, the demos): the dev server reads the source of `atomic-a2ui` and
  `atomic-a2ui-playground` (a dev-only exception, `apps/playground/scripts/dev-source.ts`, which finds the packages
  through their dependency, a workspace folder or the folder of the local switch of `.pnpmfile.cjs`; the production build, `vp preview`, the
  tests and the package exports stay on `dist`), so the page updates at once, with no rebuild.
- **A schema** (a component's `schema.ts`, the contract): atomic's `dist/catalog.json`, `prompt.md` and
  `contract-version.json` are regenerated within a second (`apps/playground/scripts/dev-contract.ts`) and the page
  reloads with the new props tables, JSON Schema tab, validator and LLM context. `pnpm dev` also syncs the agent
  server's data again and restarts the server (its chats start new), so its `contractVersion` is the page's.
- **Saved chats** (the browser's IndexedDB) record the contract version of the kit. A schema edit changes the version:
  the page then clears the chats saved under the old one and says so in a short notice at the top. An edit of
  component code keeps the version, and so keeps the chats.
- `dist` is only rebuilt by `pnpm build` (or `pnpm build:packages`); after a dev session a direct `vp build` of the
  playground refuses a stale `dist` and names the fix.

`pnpm dev` prints every line of the agent server after `[server]` (cyan) and every line of the web dev server after
`[web]` (magenta); the server logs one line per event there (`log.format = pretty`, see
[`docs/server/DEPLOY.md`](docs/server/DEPLOY.md) §8), and `NO_COLOR` turns all colour off. It keeps its caches and temp
files in the repo's gitignored `WORKFLOW/` (HOME stays yours, so your qwen keeps its login). The manual way, two
terminals (the same config; `python3.13` stands for your Python 3.13: write `python3` or `"$AGENTIC_UI_PYTHON"` when
that is the one you have):

```sh
PYTHONPATH=apps/agent-server/src python3.13 -m agentic_ui_server --config agent-server.local.toml  # terminal 1
pnpm --filter @agentic-ui/playground dev   # terminal 2: web only, proxies /api to http://127.0.0.1:8787
```

Exposes a small React component kit (`atomic-a2ui`: six plain components with inline styles, no UI library) as an
**A2UI v0.9** component catalog, so an LLM agent generates UIs as JSON that the client renders with that kit. Includes a dark playground,
a Python agent server that drives the custom Qwen CLI over ACP and validates every reply, and a generated
hand-over bundle for a production backend.

Guides: [`AGENTS.md`](AGENTS.md) (rules and commands for coding agents),
[`packages/atomic-a2ui/README.md`](packages/atomic-a2ui/README.md) (the kit's consumer API), [`docs/server/DEPLOY.md`](docs/server/DEPLOY.md) (deploy server + playground),
[`docs/LIVE-TEST-ENV.md`](docs/LIVE-TEST-ENV.md) (run a live test machine against a local LLM endpoint). Requirements
and evidence are tracked in the workflow records under the gitignored `WORKFLOW/project/` of a working copy (e.g.
`WORKFLOW/project/docs/SPEC.md`, `WORKFLOW/project/docs/server/INTENT.md`,
`WORKFLOW/project/docs/TRACEABILITY.md` — every requirement ID → proving test); a fresh clone carries only the product.

## Packages

| Package                                                      | Role                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/atomic-a2ui` (`atomic-a2ui`)                       | **The kit**: six components (Grid, Flex, Button, Title, Text, Caption) as contract + React renderer + validator; generates `dist/catalog.json`, `dist/prompt.md`, `dist/contract-version.json`. See [its README](packages/atomic-a2ui/README.md).                                                                                                           |
| `packages/atomic-a2ui-playground` (`atomic-a2ui-playground`) | The kit's playground part: kit settings, demos, mock rules, Scripted script, Integration pages, prompt controls, component docs, chat surfaces.                                                                                                                                                                                                             |
| `packages/kit-settings` (`@agentic-ui/kit-settings`)         | The kit settings types the playground reads (one object per kit).                                                                                                                                                                                                                                                                                           |
| `apps/playground` (`@agentic-ui/playground`)                 | Dark playground (port 3458): workspace (editor + device preview + panels) at `/workspace/`, `/workspace/examples/<file>/`, `/workspace/components/<folder>/`; `/components/<folder>/`, `/llm-context`, `/agent` chat, `/integration/*` (Integration section), `/preview/` and the full-screen `/preview/examples/<file>/`, `/preview/components/<folder>/`. |
| `apps/agent-server`                                          | Python 3.13 stdlib server: ACP → custom Qwen CLI, validation, repair loop, fallback, JSON over HTTP; one file `agentic-ui-server.pyz`. See [`apps/agent-server/README.md`](apps/agent-server/README.md).                                                                                                                                                    |
| `handover/`                                                  | Written by `pnpm run handover` (not committed): the bundle for the production team (contract, prompt, examples, fallback, validator cases, HTTP contract, manifest).                                                                                                                                                                                        |

## Architecture

```text
 the kit (Zod contract + renderer)       playground (static)
 packages/atomic-a2ui ──────────────────▶ apps/playground  (via packages/atomic-a2ui-playground)
   │ pnpm build                           │ /agent page
   ▼                                      │ POST {base}/prompt, /action
 catalog.json + prompt.md ──▶ apps/agent-server (pyz) ◀─┘ (JSON, no streaming)
   │                           │ ACP over stdio (one process per chat)
   ▼                           ▼
 handover/ (bundle + manifest)  custom Qwen CLI ──▶ LLM
                               └─ validated messages (or the fallback surface) back to the page
```

## How A2UI works here

- The agent answers with text plus `<a2ui-json>[ ...messages ]</a2ui-json>` blocks. Messages (v0.9):
  `createSurface` (surface id + `catalogId` `urn:atomic-a2ui:v1`), `updateComponents` (a flat list
  of components linked by id, one `root`), `updateDataModel` (JSON Pointer `path` + `value`), `deleteSurface`.
- Props are literals or data bindings `{ "path": "/note" }`. Style props take their value forms only (SV-C21: a
  length is an integer step `n` = `n` × 4px, `"<n>px"` or `"<n>%"`, a radius or shadow a token); the catalog has no
  functions.
- A button `action.event` `{name, context}` is the only thing sent back: the client sends the standard A2UI action
  `{name, surfaceId, sourceComponentId, timestamp, context}` plus the data model when the surface has
  `sendDataModel: true`. The agent answers with new messages (often a small `updateDataModel`).
- `catalog.json` (JSON Schema of the components) is the single source; the renderer, the prompt, the validator
  data and the docs are generated from the same contract.

## Commands

```sh
pnpm install --frozen-lockfile   # JavaScript dependencies only; nothing is downloaded, no Python, no browser (CI=true and --config.confirmModulesPurge=false when pnpm asks to purge node_modules)
pnpm dev                         # agent server + playground on http://127.0.0.1:3458, source hot reload, schema edits regenerate the contract files and re-sync the server ("Run locally"; agent-server.local.toml)
pnpm build                       # the packages, the server's data and the static playground; with a Python 3.13 on PATH also fallback.json, SERVER-CONTRACT.md and the pyz (without one a single line says they were skipped); artifacts only: no referee runs
pnpm run handover                # the validator cases (Python + the Node referees over atomic-a2ui/validate) and handover/; needs the Python 3.13 and the build
pnpm build:packages              # the packages' dist (what the playground, the server data and the tests read)
pnpm lint                        # oxlint, 0 errors 0 warnings
pnpm typecheck                   # tsgo, every package and app
pnpm fmt                         # oxfmt writes; pnpm fmt:check only checks
pnpm test                        # unit tests of every package, app and script (vitest, node:test; no Playwright, no Python); lcov + HTML coverage in <package>/coverage/, atomic-a2ui must stay at 100%
pnpm check:boundaries            # DEC-099: packages use each other by name, through dist only
bash scripts/setup-extras.sh     # once, by hand, for what follows: Playwright Chromium, ruff, the test qwen-code and Node 22.16 into WORKFLOW/ (SV-C18), and a Python 3.13 when there is none on PATH
pnpm test:e2e                    # Playwright against the production build + the real agent server (scripted agent)
pnpm test:server                 # agent server tiers 1–3 (unittest), inside the SV-C18 sentinel; after pnpm build and pnpm run handover (tier 1 reads the validator cases)
pnpm lint:python                 # ruff check of the server; pnpm fmt:python formats it
pnpm check:node22                # the owner's flow from a fresh copy on Node 22.16 with no Python: install, build, lint, typecheck, test, fmt:check (a step of check)
pnpm check:standalone            # atomic-a2ui alone in a temporary folder on Node 22.16 (install, build, test, lint) and the monorepo using it as a packed tarball and through the local switch of .pnpmfile.cjs (a step of check)
pnpm check                       # the full gate (size, reports, trace, lint, formatting, ruff, types, build, tests, integration tests, server tests, server agreement, e2e, Node 22.16 proof, standalone)
```

A command that needs one of the extras and does not find it says which script installs it.

`pnpm dev` starts the agent server itself. To run the page alone against another one (`AGENT_SERVER_URL`, default
`http://127.0.0.1:8787`): terminal 1 of "Run locally" (your qwen), or "HTTP API" in [`apps/agent-server/README.md`](apps/agent-server/README.md)
(the project's qwen-code against the test LLM endpoint in `WORKFLOW/llm.env`, after `bash scripts/setup-extras.sh`).

## Server / agent integration (hand-over)

Our Python server is the reference implementation. A production backend that replaces it gets
`handover/` (its `README.md` is the recipe) — written by `pnpm run handover` (after `pnpm build`), gitignored:

| File                                     | Use                                                                                                                     |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `handover/catalog.json`                  | the contract (atomic's catalog); validate every payload against it (with `schemas/`, offline; see `handover/README.md`) |
| `handover/system-prompt.md`              | the generated prompt (the component list, the style props, the rules; no example)                                       |
| `handover/examples/*.json`               | valid payloads per composition and component                                                                            |
| `handover/fallback.json`                 | the "sorry" surface after the repair attempts (Повторить → `agent.retry`)                                               |
| `handover/validator-cases/`              | valid + broken payloads with the expected verdict (a production validator must agree)                                   |
| `handover/scripts/bundle-validator.mjs`  | the production validator of `handover/README.md` (SV-C28 stateful), from the bundle files alone                         |
| `handover/scripts/bundle-state.mjs`      | its chat surface state and the merge of one reply (README steps 4–5)                                                    |
| `handover/scripts/bundle-topology.mjs`   | its component tree rules (children, cycles, depth)                                                                      |
| `handover/scripts/run-cases.mjs`         | runs that validator on every `validator-cases/` chat step and compares the verdicts                                     |
| `handover/schemas/server_to_client.json` | the A2UI v0.9 message envelope every message is validated against                                                       |
| `handover/schemas/common_types.json`     | A2UI v0.9 common types, the `$ref` targets of `catalog.json`                                                            |
| `handover/manifest.json`                 | `contentHash` (changes when any file changes), `catalogId`, `contractVersion`, sha256 per file                          |

The HTTP API of our reference server (required `/prompt`, `/action`; optional `/cancel`, `/progress`, `/models`,
`/model`, `/health`) is the server's own doc next to its code, `apps/agent-server/SERVER-CONTRACT.md` (written by
`pnpm build`, not part of `handover/`).

What the server does: builds the prompt from `system-prompt.md`, extracts the `<a2ui-json>` blocks, validates them
(our validator agrees with `@a2ui/agent` `validatePayload` on every case), sends the exact errors back to the agent
up to `repair.max_attempts` times in the same session, then returns the fallback. Transport is JSON over HTTP, no
streaming (SV-C6); the page shows a working state and can cancel. Event names are chosen by the agent inside the
generated JSON; the page posts them with the data model to `{base}/action`. The page names the server in one
constant: `AGENT_API_BASE` in `apps/playground/src/agent/endpoint.ts` (SV-C12), `api/` under the folder the page is deployed in.

Orchestrated flow (text always, UI when needed; SV-C27): [`docs/architecture/orchestrator-flow.md`](docs/architecture/orchestrator-flow.md).

## Web integration (`atomic-a2ui`)

A host app keeps its own chat and its own server calls. It decides which element of its messages is A2UI and gives that
element's `data` to the package, which validates and renders it and never sends anything. Peers: `react`, `react-dom`
^18.3 — nothing else, and no provider: the components are plain elements with inline styles.

```tsx
import { A2UIStore, A2UISurface } from "atomic-a2ui";

export function App({ children }) {
  return <A2UIStore>{children}</A2UIStore>;
}

export function Message({ id, data, send }) {
  return <A2UISurface id={id} data={data} onAction={send} />;
}
```

The server needs only `POST /prompt` and `POST /action`; `/cancel`, `/progress`, `/models`, `/model` are optional. The
full consumer API, the optional message id and the data files (`catalog.json`, `prompt.md`, `contract-version.json`):
[`packages/atomic-a2ui/README.md`](packages/atomic-a2ui/README.md).

The playground's **Integration** section (sidebar «Интеграция», `/integration/<page>`) shows the ways in as running
demos. Each page (Russian, like the Agent page) has the tabs «Демо» / «Код» (the demo's own source file,
`packages/atomic-a2ui-playground/src/integrations/`) / «События» (every request and answer) / «Модель данных» / JSON
(the server's answers), and two modes: **Scripted** (a deterministic agent inside the
browser, no server and no LLM: `apps/playground/src/integration/scripted-server.ts`) and **Live** (our agent server
at `api/` next to the page, e.g. `pnpm dev`). Without an agent server Agent and Live say "Нет агент-сервера" and
stay usable; every other page works.

## Deploy

Full server + nginx guide: [`docs/server/DEPLOY.md`](docs/server/DEPLOY.md). The playground is a folder of plain
static files that works from any folder of any static host, with no server rule (one `index.html` per route, every
URL relative to the folder, the agent API at `api/` next to it):

```sh
pnpm build                                              # → apps/playground/dist/
rsync -a --delete apps/playground/dist/ server:/var/www/site/atomic-a2ui/playground/   # any folder, any host
```

Without an agent server everything works except the Agent page and the Live mode, which show "Нет агент-сервера".
With one, the host forwards the single path `…/playground/api/` to it (the nginx rule is in
[`docs/server/DEPLOY.md`](docs/server/DEPLOY.md) §6). `pnpm test:e2e` serves the built folder under a sub-path and at the
server root with no agent server and fails on any request outside the folder.

## Known quirks

- vite-plus keeps its task cache as SQLite in `node_modules/.vite/task-cache/`; in the shared macOS/Linux folder
  it can become unopenable ("Failed to initialize cache: unable to open database file"). The root `build`,
  `test`, `test:e2e` and `check` scripts run `node --no-warnings scripts/vp-cache-heal.mjs` first, which deletes an
  unopenable cache; run it by hand for a direct `vp run`.
- The repo folder is shared between macOS and a Linux VM: `pnpm-workspace.yaml` installs native binaries for both
  (`supportedArchitectures`), and `WORKFLOW/tools/<os>-<arch>/` keeps both platforms' tools side by side.
- Use `127.0.0.1`, not `localhost`, for local servers in the VM (`::1` probing stalls).
- pnpm may stop on "purge node_modules?" after config changes: install with `CI=true` and
  `--config.confirmModulesPurge=false`.
- An old `/preview` tab from a previous build is ignored and the workspace shows "Stale preview tab — reload it".
- After a contract change, rebuild (`pnpm build`): `vp build` fails on a workspace `dist` older than its `src`.
