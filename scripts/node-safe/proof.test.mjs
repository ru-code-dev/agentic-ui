// NODE-SAFE (ATOMIC-R3 item 4): Node-side code never loads atomic's component implementations or a UI library. A
// fixture module that touches `window` at import (what a UI library does) is wired into a component of the working
// tree, as a library a component imports would be; then atomic's build, its Node-safe entry, every referee, the kit's
// build (routes.json), `pnpm build` (with Python 3.13: fallback, contract doc, pyz) and `pnpm run handover` (the
// validator cases = the referees) all succeed, while the consumer entry `atomic-a2ui` does throw in Node (the wiring is
// real: before the Node-safe entry every referee and the playground build loaded it). The edited files are restored
// in a `finally` and the packages and the playground rebuilt. It edits the working tree: run it in
// `pnpm test:integration` (serial), never beside other suites.
// Run: . scripts/workflow-env.sh && node --test scripts/node-safe/proof.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { atomicDir } from "../atomic-dir.mjs";
import { SKIP_PREFIX } from "../server-artifacts.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const atomic = atomicDir(root);
const server = join(root, "apps", "agent-server");
const referees = join(server, "tests", "agreement");
const TITLE = join(atomic, "src", "components", "title", "component.tsx");
const FIXTURE = join(atomic, "src", "components", "title", "browser-only.ts");

const FIXTURE_TEXT = "export const viewportWidth: number = window.innerWidth;\n";
const WIRING = 'import { viewportWidth } from "./browser-only.ts";\n';
const DEFAULT = "export default Title;\n";
// The fixture's value goes into the component the registry exports (a stray named export would be tree-shaken).
const USE = "export default Object.assign(Title, { viewportWidth });\n";

/** `{ status, output }` of a command run in `cwd` (the repo's env, no colour, CI mode). */
function run(command, args, cwd = root) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, CI: "true", NO_COLOR: "1" },
    maxBuffer: 1 << 28,
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

const ok = (label, { status, output }) =>
  assert.equal(
    status,
    0,
    `${label} failed (exit ${status}):\n${output.split("\n").slice(-40).join("\n")}`,
  );

/** `node --input-type=module -e <code>` from the agent server's folder (where the referees resolve atomic). */
const nodeIn = (code) => run(process.execPath, ["--input-type=module", "-e", code], server);

const CREATE = [
  { version: "v0.9", createSurface: { surfaceId: "s", catalogId: "urn:atomic-a2ui:v1" } },
  {
    version: "v0.9",
    updateComponents: {
      surfaceId: "s",
      components: [
        { id: "root", component: "Flex", children: ["t"] },
        { id: "t", component: "Title", text: "Hi" },
      ],
    },
  },
];

/** Runs a referee on `input` (as its JSON file) and returns its parsed stdout. */
function referee(script, input, ...args) {
  const dir = mkdtempSync(join(root, "WORKFLOW", "tmp", "node-safe-"));
  try {
    const file = join(dir, "input.json");
    writeFileSync(file, JSON.stringify(input));
    const result = run(process.execPath, [join(referees, script), file, ...args]);
    ok(script, result);
    return JSON.parse(result.output);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const IMPORT = /^import\b[^;]*?from\s+"([^"]+)";|^import\s+"([^"]+)";/gm;

/** `{ chunk: [specifier, …] }` of every `dist/*.mjs` chunk of atomic's build. */
function distImports() {
  const dist = join(atomic, "dist");
  return Object.fromEntries(
    readdirSync(dist)
      .filter((name) => name.endsWith(".mjs"))
      .map((name) => [
        name,
        [...readFileSync(join(dist, name), "utf8").matchAll(IMPORT)].map((m) => m[1] ?? m[2]),
      ]),
  );
}

function rebuild() {
  ok(
    "vp run build (packages and apps)",
    run("pnpm", ["exec", "vp", "run", "--filter", "./packages/*", "--filter", "./apps/*", "build"]),
  );
}

test(
  "[NODE-SAFE] a module that throws on `window` at import, wired into a component, stops nothing on the Node side (and does stop the consumer entry)",
  { timeout: 900_000 },
  () => {
    const original = readFileSync(TITLE, "utf8");
    try {
      writeFileSync(FIXTURE, FIXTURE_TEXT);
      assert.ok(original.endsWith(DEFAULT), `${TITLE} ends with \`${DEFAULT.trim()}\``);
      writeFileSync(TITLE, `${WIRING}${original.slice(0, -DEFAULT.length)}${USE}`);

      ok("atomic build", run("pnpm", ["run", "build"], atomic));
      // The consumer entry, with the bare HTMLElement the deleted dom-stub.mjs gave @a2ui/react: it reaches the fixture.
      const consumer = nodeIn('globalThis.HTMLElement = class {}; await import("atomic-a2ui");');
      assert.notEqual(
        consumer.status,
        0,
        "the consumer entry must reach the fixture (the wiring is real)",
      );
      assert.match(consumer.output, /window is not defined/);
      const safe = nodeIn(
        'const m = await import("atomic-a2ui/validate"); console.log(Object.keys(m).join(","), typeof window);',
      );
      ok("atomic-a2ui/validate in Node", safe);
      assert.match(
        safe.output,
        /^AtomicStore,CATALOG_ID,INCREMENTAL_VALIDATION,contract,createdSurfaceIds,updatedSurfaceIds,validate undefined$/m,
      );

      const validator = referee("validator-referee.mjs", [{ id: "ok", messages: CREATE }]);
      assert.deepEqual(validator.results, [{ id: "ok", valid: true, error: null }]);
      assert.ok(Object.hasOwn(validator.refMap, "Flex"));
      const chat = referee("atomic-chat-referee.mjs", [{ id: "c", steps: [CREATE, "rollback"] }]);
      assert.equal(chat[0].steps[0].valid, true);
      assert.deepEqual(chat[0].steps[1].state, {});
      const parsed = referee("parser-referee.mjs", [{ id: "p", text: "Hello" }]);
      assert.deepEqual(parsed[0].parts, [{ kind: "text", text: "Hello" }]);
      assert.deepEqual(referee("rollback-probe.mjs", []).before, ["root:Flex", "cta:Text"]);

      const kit = join(root, "packages", "atomic-a2ui-playground");
      ok("kit build", run("pnpm", ["run", "build"], kit));
      const routes = JSON.parse(readFileSync(join(kit, "dist", "routes.json"), "utf8"));
      assert.ok(
        routes.componentDemos.some(({ id }) => id === "title"),
        JSON.stringify(routes),
      );

      const built = run("pnpm", ["run", "build"]);
      ok("pnpm build", built);
      assert.equal(
        built.output.includes(SKIP_PREFIX),
        false,
        "pnpm build ran the Python-made artifacts",
      );
      for (const file of [
        "apps/playground/dist/components/title/index.html",
        "apps/agent-server/fallback.json",
        "apps/agent-server/dist/agentic-ui-server.pyz",
      ])
        assert.ok(existsSync(join(root, file)), `${file} written by pnpm build`);
      assert.equal(built.output.includes("window is not defined"), false, built.output);

      const handover = run("pnpm", ["run", "handover"]);
      ok("pnpm run handover", handover);
      assert.match(handover.output, /handover: \d+ files/);
      assert.ok(existsSync(join(root, "apps/agent-server/validator-cases/cases.json")));
    } finally {
      writeFileSync(TITLE, original);
      if (existsSync(FIXTURE)) unlinkSync(FIXTURE);
      rebuild();
    }
  },
);

test("[NODE-SAFE] atomic's built chunks import no Node built-in and not @a2ui/agent's barrel (fs/path): only the ?raw build plugin reads files", () => {
  const chunks = distImports();
  assert.ok(Object.keys(chunks).length >= 5, JSON.stringify(Object.keys(chunks)));
  const forbidden = /^(?:node:)?(?:fs|path)$|^@a2ui\/agent(?:\/|$)/;
  for (const [chunk, specifiers] of Object.entries(chunks)) {
    if (chunk === "raw-text.mjs") continue;
    assert.deepEqual(
      specifiers.filter((s) => forbidden.test(s)),
      [],
      chunk,
    );
  }
  assert.deepEqual(chunks["raw-text.mjs"], ["node:fs", "node:path"]);
});
