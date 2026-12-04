# AGENTS.md — rules and commands for coding agents

Read first: this file, [`README.md`](README.md), [`packages/atomic-a2ui/README.md`](packages/atomic-a2ui/README.md)
(the kit's consumer API), [`docs/server/DEPLOY.md`](docs/server/DEPLOY.md) (deploying). The workflow records (SPEC §0 rules R1–R10, DECISIONS,
the server INTENT SV-C1..C28, PLAN/RESEARCH/EXPERIMENT, reports, traceability) are not committed product: they live
in the gitignored `WORKFLOW/project/` of a working copy, at the same relative path (e.g.
`WORKFLOW/project/docs/DECISIONS.md`, `WORKFLOW/project/docs/server/INTENT.md`). A fresh clone carries only the
product; the workflow tools below read `WORKFLOW/project/…` and skip cleanly when it is absent.

## Layout

| Path                                       | What                                                                                                                                                                                                                                                                                                                                                                                        | Edit by hand?       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `packages/atomic-a2ui/`                    | `atomic-a2ui` (lean, what a host uses): `src/` consumer API (`components/<name>/` schema + component, `contract/`, `validation/`, `render/`), `scripts/` build (`catalog.json`, `prompt.md`, `contract-version.json`), the non-consumer entries `atomic-a2ui/tooling` and `atomic-a2ui/raw-text` (the `?raw` build plugin), its own configs, `lint/` and `patches/` (standalone, see Rules) | yes                 |
| `packages/atomic-a2ui-playground/`         | `atomic-a2ui-playground`: the atomic kit settings for the playground (`src/`: demos, mock rules, Scripted script, integrations, prompt controls, component docs, chat surfaces, the always-light provider, and the layout files `src/layout/`: preview page, chat container, bubble — plain JSX/CSS the owner edits, each with a plain default in `apps/playground/src/layout/`)            | yes                 |
| `apps/playground/src/`                     | playground (workspace, catalog, llm, agent, integration, preview)                                                                                                                                                                                                                                                                                                                           | yes                 |
| `apps/playground/src/integration/`         | Integration section: `demos/` (shown as Code), scripted agent, Live/Scripted                                                                                                                                                                                                                                                                                                                | yes                 |
| `apps/playground/e2e/`                     | Playwright specs that run for every kit (`kitTest`; content from the page and the kit's demos, never a kit name); `e2e/agent/` = scripted ACP agent + server launcher                                                                                                                                                                                                                       | yes                 |
| `scripts/e2e/`                             | Playwright helpers the playground's specs share                                                                                                                                                                                                                                                                                                                                             | yes                 |
| `apps/agent-server/src/agentic_ui_server/` | server source (one concern per module)                                                                                                                                                                                                                                                                                                                                                      | yes, except `data/` |
| `apps/agent-server/tests/`                 | unittest tiers 1–4 (`tests/support/tiers.py`)                                                                                                                                                                                                                                                                                                                                               | yes                 |
| `scripts/`                                 | gates: size, reports, trace, hand-over, sentinel, cache heal, standalone proof (`standalone/`), `dev.mjs` (`pnpm dev`)                                                                                                                                                                                                                                                                      | yes                 |
| `WORKFLOW/project/docs/server/reports/`    | one report per phase + `<PHASE>-pnpm-check.log` (gitignored workflow record)                                                                                                                                                                                                                                                                                                                | yes                 |
| `WORKFLOW/`                                | gitignored: tools, builds, caches, temp, secrets, `project/` workflow records                                                                                                                                                                                                                                                                                                               | never commit        |

Generated by `pnpm build`, never edited, never committed (all gitignored): `packages/atomic-a2ui/dist/`
(`catalog.json`, `prompt.md`, `contract-version.json`), `apps/agent-server/src/agentic_ui_server/data/`,
`apps/agent-server/fallback.json`, `apps/agent-server/validator-cases/cases.json`,
`apps/agent-server/SERVER-CONTRACT.md`, `handover/`, `apps/agent-server/dist/agentic-ui-server.pyz`, and
`WORKFLOW/project/docs/TRACEABILITY.md` (from `WORKFLOW/project/docs/TRACEABILITY.ids.json` + test tags, `pnpm trace`).
A fresh clone has none of them: run `pnpm build` (with a Python 3.13 on PATH for the Python-made ones) before the server
tests, `pnpm test:integration` and the e2e (`pnpm dev` writes the server data itself; `pnpm test`, the unit tests, needs no build output). Nothing compares a generated file with a committed copy.

## Rules

- **atomic-a2ui is a project of its own** (E2): it builds, tests (RTL/jsdom, 100% coverage), type-checks, lints and
  format-checks with nothing outside its folder (own `tsconfig`, `tsdown.config.ts`, `.oxlintrc.json` +
  `lint/oxlint-plugin.mjs`, `.oxfmtrc.json`, `packageManager`, `pnpm-lock.yaml`, `patches/`, pnpm settings in its own
  `pnpm-workspace.yaml`; scripts `build`, `test`, `typecheck`, `lint`, `fmt`, `fmt:check`). The monorepo uses it only as an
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
  after a dependency edit. The proof refuses to run with the switch on.
- **Developing against an outside atomic-a2ui (local switch)**: `.pnpmfile.cjs` (committed, inert by default) is a pnpm
  `readPackage` hook. With the gitignored symlink `atomic-a2ui-local` at the repo root pointing at the outside folder (the
  one with its `package.json`), `pnpm install` rewrites every `atomic-a2ui` dependency to `file:<real path>`: atomic's
  dependencies are installed in the monorepo's context (one React/Chakra tree, no `resolve.dedupe`); `link:` would keep
  the folder's own `node_modules` and give two Reacts. `file:` installs hard links, so tests and builds in the monorepo see
  a rebuild of the outside folder after the next `pnpm install`; `pnpm dev` does not need it: `dev-source.ts` serves the
  outside folder's source (hot reload; its dependencies and peers are deduped to the app's and the folder is added to the files the dev server may serve), `dev-contract.ts` and
  `scripts/atomic-dir.mjs` follow its contract files, and the data sync reads its `dist` (`ATOMIC_A2UI_DIR`). Without the
  switch nothing changes. The Chakra install settings and patches exist in the root `pnpm-workspace.yaml` and in atomic's
  own `pnpm-workspace.yaml` + `patches/` (each project installs alone; inside the monorepo pnpm reads only the root's, so
  `pnpm i` prints no warning about atomic's); `scripts/chakra-settings.test.mjs` fails when they
  differ, reading atomic through its installed package.
- **Kit boundary**: in `atomic-a2ui` only `src/components/` imports `@chakra-ui/*`, `@emotion/*`, `framer-motion`
  (atomic's `.oxlintrc.json`, proved by `tests/lint/rules.test.ts`); `src/` never imports `scripts/`
  (`tests/scripts/boundary.test.ts`). There is no provider export: a host wraps its app in its own `ChakraProvider` (v1).
- **Comments (E2)**: the sources of `atomic-a2ui` carry no comment but a JSDoc on each public export (the consumer
  entry, `./tooling`, `./raw-text`: description, `@param`, `@returns`; `tests/docs/public-api.test.ts` fails on a missing
  one or a stray comment); `atomic-a2ui-playground` only the one-line JSDoc of its three layout files
  (`tests/comments.test.ts`).
- **Chakra patches and peer exceptions (E2)**: `pnpm-workspace.yaml` (and atomic's own) keep only what a
  failing test needs: the `@chakra-ui/react` patch (every `ChakraProvider` test fails without it), the
  `@chakra-ui/toast` patch (`packages/atomic-a2ui/tests/src/import-effects.test.ts`) and the nine peer-version
  exceptions (a fresh install fails with `ERR_PNPM_PEER_DEP_ISSUES` naming each).
- **Code (DEC-047, DEC-050)**: `pnpm lint` 0 errors 0 warnings (`--deny-warnings`), `pnpm typecheck` 0, `pnpm run
lint:python` (ruff) 0; no `export *` / `export * as` anywhere; `import * as` only as a reasoned lookup table
  (atomic's component and schema indexes
  `packages/atomic-a2ui/src/components/index.ts` and `packages/atomic-a2ui/src/components/schemas.ts` read each
  component folder as one; the exception is in atomic's `.oxlintrc.json`); every
  hand-written source file ≤ 250 lines (`pnpm check:size`);
  no `.only`, no unexplained `.skip`, no `@ts-ignore`; formatting is done by `.githooks/pre-commit` on commit.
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
- **Static playground (R2-STATIC)**: `pnpm build`'s `apps/playground/dist/` works from any folder of a plain static host
  with no rule: Vite builds with the relative base, `apps/playground/scripts/static-routes.ts` writes one `index.html` per
  route (a new kind of page with its own URL needs its route listed there) and `<meta name="app-root">` tells the app where
  the folder is (`src/app/base-path.ts`); the agent API is `api/` under the folder (`AGENT_API_BASE`). Never an absolute
  `/path` in a URL the page requests, never another origin: `apps/playground/e2e/static-offline.spec.ts` serves the built
  folder under a sub-path and at the root with no agent server and fails on any request outside it.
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
| regenerate everything               | `pnpm build` (the packages' dist, server data, validator cases, fallback, SERVER-CONTRACT.md, pyz, `handover/`)                                                                                                                                                                                                                                                                                                                                     |
| server data after a contract change | `pnpm run server:sync-data` (also part of `pnpm build`)                                                                                                                                                                                                                                                                                                                                                                                             |
| validator cases, fallback, HTTP doc | `pnpm run server:generate` (part of `pnpm build`, before the pyz and `handover/`)                                                                                                                                                                                                                                                                                                                                                                   |
| hand-over bundle                    | `pnpm run handover` (also the last step of `pnpm build`)                                                                                                                                                                                                                                                                                                                                                                                            |
| server tests                        | `pnpm test:server`; tier 4 over HTTP (real LLM, opt-in): `cd apps/agent-server && AGENTIC_UI_TEST_TIERS=4 "$WORKFLOW_PYTHON" -m unittest tests.integration.test_http_llm -v` (other tier-4 suites: `apps/agent-server/README.md`)                                                                                                                                                                                                                   |
| unit tests                          | `pnpm test` (every package, app and script; no Playwright, no Python; lcov + HTML coverage in `<package>/coverage/`, atomic-a2ui enforces 100%)                                                                                                                                                                                                                                                                                                     |
| integration tests                   | `pnpm test:integration` (Python 3.13: the hand-over bundle, `pnpm dev` smoke runs, a fresh clone)                                                                                                                                                                                                                                                                                                                                                   |
| dev loop in a browser               | `pnpm test:dev-refresh`                                                                                                                                                                                                                                                                                                                                                                                                                             |
| e2e                                 | `pnpm test:e2e`; tier 4 through the page: `cd apps/playground && npx playwright test -c playwright.real.config.ts`                                                                                                                                                                                                                                                                                                                                  |
| traceability                        | `pnpm check:trace`, `pnpm trace`                                                                                                                                                                                                                                                                                                                                                                                                                    |
| reports                             | `node scripts/check-report.mjs`                                                                                                                                                                                                                                                                                                                                                                                                                     |
| clean-clone proof                   | `bash scripts/clean-clone.sh`                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Node 22.16 proof                    | `pnpm check:node22` (a fresh copy: install, build with no Python on PATH, lint, typecheck, test, fmt:check on the project-local Node 22.16)                                                                                                                                                                                                                                                                                                         |
| standalone proof                    | `pnpm check:standalone` (atomic-a2ui alone in `/tmp`, then the monorepo with a packed `file:` tarball and with the local switch; `--update-lock` regenerates its lockfile)                                                                                                                                                                                                                                                                          |
| full gate                           | `pnpm check`                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## How to add a component, an example, or wire an agent (DOC-06)

- **Component**: a new folder next to `packages/atomic-a2ui/src/components/title/` with a `schema.ts` (Zod + prop kinds)
  and a `component.tsx`, one line each in `src/components/index.ts` and `src/components/schemas.ts`; a snippet
  `packages/atomic-a2ui-playground/src/demos/components/<Name>.json`; `pnpm build` regenerates `catalog.json`,
  `prompt.md`, the contract version, the server data and `handover/` (then `pnpm check`).
  `packages/atomic-a2ui/tests/` fails until the registry, the schemas and the docs agree.
- **Example**: add `packages/atomic-a2ui-playground/src/demos/compositions/<NN-name>.json` (`{name, description,
messages}`) or `demos/components/<Name>.json`; the playground sidebar, `handover/examples/` and the validator cases
  pick it up after `pnpm build`. A composition reaches the system prompt's few-shot examples only through
  `PROMPT_EXAMPLES` in `packages/atomic-a2ui/scripts/prompt.ts`.
- **Agent**: the playground's `/agent` page (one chat for every kit, `apps/playground/src/agent/chat.ts`: the kit's
  `catalogId` and `contractVersion`, validation and rendering through the kit settings) talks to any server that
  implements `handover/SERVER-CONTRACT.md` (`AGENT_API_BASE` in `apps/playground/src/agent/endpoint.ts`). The
  Agent page and the host-chat integrations keep their chats in the browser (IndexedDB, `apps/playground/src/chats/`,
  one list per kit and page); a server that lost a chat (409 `unknown_chat`) gets it again with the next request. An Integration
  page = one demo component + its `?raw` source in the kit's package (`packages/atomic-a2ui-playground/src/integrations/`)
  - one entry in that package's `integrations.ts`; the shell
    (`apps/playground/src/integration/`) lists them from the kit settings. Our server drives any ACP CLI configured in its TOML (`agent.bin`).
