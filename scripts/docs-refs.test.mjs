// P10 docs: README.md, AGENTS.md, docs/server/DEPLOY.md name only things that exist, and cover what the
// spec asks of them. Run: node --test scripts/docs-refs.test.mjs
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkDoc, repoFacts } from "./docs-refs/check.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const facts = repoFacts(root);
const read = (path) => readFileSync(join(root, path), "utf8");
const README = read("README.md");
const AGENTS = read("AGENTS.md");
const DEPLOY = read("docs/server/DEPLOY.md");
const section = (doc, heading) => {
  const start = doc.indexOf(`\n## ${heading}`);
  assert.ok(start >= 0, `missing section: ${heading}`);
  const end = doc.indexOf("\n## ", start + 4);
  return doc.slice(start, end < 0 ? undefined : end);
};

test("[INT-10, DOC-01, DOC-02, DEC-045, P10-deploy-docs] every path, command, flag, key and symbol the guides name exists", () => {
  assert.deepEqual(checkDoc(facts, README), [], "README.md");
  assert.deepEqual(checkDoc(facts, AGENTS), [], "AGENTS.md");
  assert.deepEqual(checkDoc(facts, DEPLOY, { serverFlags: true }), [], "docs/server/DEPLOY.md");
});

test("[DEC-045] the checker fails a missing path, script, flag, setting, module or symbol", () => {
  // Built at runtime: a literal would be found in this very source file.
  const symbol = ["pick", "Tokens", "Zz"].join("");
  const doc = [
    `\`packages/nope/src/nope.ts\` \`pnpm run nope\` \`${symbol}\` \`agent.nope\``,
    "```sh",
    "python3 agentic-ui-server.pyz --nope --set agent.bim=x",
    'cd apps/agent-server && "$WORKFLOW_PYTHON" -m tests.nope',
    "pnpm --filter @agentic-ui/playground nope",
    "```",
    "```toml",
    "[agent]",
    "binary = 'x'",
    "```",
  ].join("\n");
  assert.deepEqual(checkDoc(facts, doc).toSorted(), [
    "--nope: no such server flag",
    "--set agent.bim=x: no such setting",
    "-m tests.nope: no such module (in apps/agent-server)",
    "[toml] agent.binary: no such setting",
    "agent.nope: no such setting or name",
    "packages/nope/src/nope.ts: no such file",
    `${symbol}: no such symbol in the sources`,
    "pnpm --filter @agentic-ui/playground nope: no such script",
    "pnpm nope: no such root script",
  ]);
  assert.deepEqual(
    checkDoc(
      facts,
      "`src/components/<name>/schema.ts` `src/demos/components/<Name>.json` `apps/playground/dist/`",
    ),
    [],
  );
});

test("[DEC-045, R2-BUILD-NOPY] a guide may name a build output: taken as it is while this checkout has not built it, checked once it has", () => {
  const dir = mkdtempSync(join(root, "WORKFLOW", "tmp", "docs-refs-"));
  try {
    const guide = "See `handover/manifest.json` and `apps/agent-server/fallback.json`.";
    const list = facts.list.filter((file) => !/^handover\/|fallback\.json$/.test(file));
    assert.deepEqual(checkDoc({ ...facts, root: dir, list }, guide), []);
    mkdirSync(join(dir, "handover"));
    assert.deepEqual(checkDoc({ ...facts, root: dir, list }, guide), [
      "handover/manifest.json: no such file",
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("[DOC-01] README: packages, architecture, how A2UI works, run commands", () => {
  for (const heading of ["Packages", "Architecture", "How A2UI works here", "Commands"])
    section(README, heading);
  for (const group of ["packages", "apps"])
    for (const name of readdirSync(join(root, group)))
      assert.ok(section(README, "Packages").includes(`\`${group}/${name}\``), `${group}/${name}`);
  for (const script of ["dev", "build", "test", "test:e2e", "check"])
    assert.ok(README.includes(`pnpm ${script}`), script);
});

test("[DOC-01] README Architecture is a diagram: every part, linked by arrows, in a text block", () => {
  const diagram = /```text\n([\s\S]*?)\n```/.exec(section(README, "Architecture"))?.[1];
  assert.ok(diagram, "the Architecture section holds a ```text diagram");
  for (const part of [
    "atomic-a2ui",
    "apps/playground",
    "apps/agent-server",
    "catalog.json",
    "handover/",
    "ACP",
    "Qwen CLI",
    "LLM",
  ])
    assert.ok(diagram.includes(part), `the diagram shows ${part}`);
  assert.ok((diagram.match(/[▶◀▲▼]/g) ?? []).length >= 6, "parts are linked by arrows");
  assert.ok(diagram.split("\n").length >= 6, "a drawing, not a sentence");
});

test("[DOC-09, R2-STATIC] README Deploy: the static folder works from any folder, the one forwarding rule is in DEPLOY.md", () => {
  const deploy = section(README, "Deploy");
  for (const text of [
    "apps/playground/dist/",
    "any folder",
    "api/",
    "Нет агент-сервера",
    "docs/server/DEPLOY.md",
  ])
    assert.ok(deploy.includes(text), text);
  for (const gone of ["pnpm build:subpath", "PLAYGROUND_BASE", "try_files"])
    assert.ok(!deploy.includes(gone), `${gone} is gone`);
});

test("[DOC-11] README Known quirks: the vite-plus cache self-heal, dual-platform install", () => {
  const quirks = section(README, "Known quirks");
  for (const text of [
    "scripts/vp-cache-heal.mjs",
    "unable to open database file",
    "supportedArchitectures",
    "127.0.0.1",
  ])
    assert.ok(quirks.includes(text), text);
});

test("[DOC-02, DOC-06] AGENTS.md: layout, generated files, rules incl. the report/proof process, commands per task", () => {
  for (const heading of [
    "Layout",
    "Rules",
    "Commands per task",
    "How to add a component, an example, or wire an agent",
  ])
    section(AGENTS, heading);
  const rules = section(AGENTS, "Rules");
  for (const text of [
    "src/components/",
    "DEC-047",
    "DEC-050",
    "DEC-026..030",
    "REPORT-FORMAT.md",
    "pnpm-check.log",
    "DEC-065",
    "DEC-068",
    "WORKFLOW/llm.env",
    "WORKFLOW/secrets",
    "250 lines",
  ])
    assert.ok(rules.includes(text), text);
  for (const generated of ["handover/", "SERVER-CONTRACT.md", "validator-cases/", "fallback.json"])
    assert.ok(section(AGENTS, "Layout").includes(generated), generated);
});

test("[P10-deploy-docs, SV-C15, SV-C16] DEPLOY.md: Python 3.13, pyz, fork TOML without provider defaults, smoke, systemd, nginx, health, logs, upgrade", () => {
  for (const heading of [
    "1. Install Python 3.13",
    "2. Copy the pyz",
    "3. Config for the custom Qwen fork",
    "4. Smoke against the fork",
    "5. systemd unit",
    "6. nginx",
    "7. Health check",
    "8. Logs",
    "9. Upgrade",
  ])
    section(DEPLOY, heading);
  const toml = /```toml\n([\s\S]*?)```/.exec(
    section(DEPLOY, "3. Config for the custom Qwen fork"),
  )[1];
  for (const provider of ["--auth-type", "--openai-base-url", "@preset", "--model"])
    assert.ok(!toml.includes(provider), provider);
  assert.match(toml, /model = ""/);
  assert.ok(section(DEPLOY, "4. Smoke against the fork").includes("--check-agent"));
  assert.ok(section(DEPLOY, "6. nginx").includes("proxy_read_timeout 660s"));
  assert.ok(section(DEPLOY, "8. Logs").includes("journalctl -u agentic-ui"));
});

test("[DEC-057] README starts with Run locally: install, pnpm dev (the local config, no agent CLI), the manual way", () => {
  assert.match(README, /^# agentic-ui\n\n## Run locally\n/);
  const run = section(README, "Run locally");
  const steps = run.match(/^\d\. .+$/gm) ?? [];
  assert.equal(steps.length, 2, run);
  assert.match(steps[0], /pnpm install/);
  assert.match(steps[1], /`pnpm dev`.*http:\/\/127\.0\.0\.1:3458\/agent/);
  assert.match(run, /agent-server\.local\.toml.*`agent\.bin`.*`agent\.env`/s);
  assert.match(run, /With no agent CLI configured `pnpm dev` still starts/);
  assert.ok(
    run.includes("PYTHONPATH=apps/agent-server/src python3.13 -m agentic_ui_server --config"),
    run,
  );
  assert.ok(run.includes("pnpm --filter @agentic-ui/playground dev   # terminal 2"), run);
  assert.ok(!run.includes("workflow-env"), "the owner's flow sources nothing");
});
