import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { findViolations } from "./scan.mjs";

const roots = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

const manifest = (name, extra = {}) =>
  JSON.stringify({
    name,
    exports: { ".": { types: "./dist/index.d.mts", import: "./dist/index.mjs" } },
    ...extra,
  });

const workspace = (files) => {
  const root = mkdtempSync(join(tmpdir(), "boundaries-"));
  roots.push(root);
  const base = {
    "packages/lib/package.json": manifest("lib"),
    "packages/lib/src/index.ts": "export const lib = 1;\n",
    "packages/app/package.json": manifest("app", { dependencies: { lib: "workspace:*" } }),
    "packages/app/src/index.ts": 'import { lib } from "lib";\nexport const app = lib;\n',
    "scripts/tool.mjs": "export const tool = 1;\n",
  };
  for (const [path, text] of Object.entries({ ...base, ...files })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
};

const rulesOf = (files) =>
  findViolations(workspace(files)).map(
    ({ rule, file }) => `${rule} ${file.split("boundaries-")[1].replace(/^[^/]+\//, "")}`,
  );

test("a workspace whose packages use each other by name, their own files and the repo tooling has no violation", () => {
  assert.deepEqual(
    rulesOf({
      "packages/app/tests/lib.test.ts":
        'import { app } from "../src/index.ts";\nexport const t = app;\n',
      "packages/app/scripts/gate.ts":
        'import { tool } from "../../../scripts/tool.mjs";\nexport const g = tool;\n',
    }),
    [],
  );
});

test("a relative import into another package fails (leaves-package)", () => {
  assert.deepEqual(
    rulesOf({
      "packages/app/src/bad.ts":
        'import { lib } from "../../lib/src/index.ts";\nexport const b = lib;\n',
    }),
    ["leaves-package packages/app/src/bad.ts"],
  );
});

test("an import.meta.glob and a new URL into another package fail (leaves-package)", () => {
  assert.deepEqual(
    rulesOf({
      "packages/app/src/glob.ts": 'export const files = import.meta.glob("../../lib/src/*.ts");\n',
      "packages/app/src/url.ts":
        'export const url = new URL("../../lib/src/index.ts", import.meta.url);\n',
    }).toSorted(),
    ["leaves-package packages/app/src/glob.ts", "leaves-package packages/app/src/url.ts"],
  );
});

test("a join from the file's own folder into another package fails (leaves-package)", () => {
  assert.deepEqual(
    rulesOf({
      "packages/app/src/join.ts":
        'export const dir = join(import.meta.dirname, "../../lib/src");\n',
    }),
    ["leaves-package packages/app/src/join.ts"],
  );
});

test("a tsconfig path or include into another package fails (leaves-package)", () => {
  assert.deepEqual(
    rulesOf({
      "packages/app/tsconfig.json": JSON.stringify({
        compilerOptions: { paths: { lib: ["../lib/src/index.ts"] } },
      }),
      "packages/lib/tsconfig.json": JSON.stringify({ include: ["src", "../app/src"] }),
    }).toSorted(),
    ["leaves-package packages/app/tsconfig.json", "leaves-package packages/lib/tsconfig.json"],
  );
});

test("a tsconfig that extends the root base and keeps to its own folder passes", () => {
  assert.deepEqual(
    rulesOf({
      "tsconfig.base.json": "{}",
      "packages/app/tsconfig.json": JSON.stringify({
        extends: "../../tsconfig.base.json",
        include: ["src"],
      }),
    }),
    [],
  );
});

test("an import of a workspace package the package.json does not list fails (undeclared-import)", () => {
  assert.deepEqual(
    rulesOf({
      "packages/lib/src/uses-app.ts": 'import { app } from "app";\nexport const u = app;\n',
    }),
    ["undeclared-import packages/lib/src/uses-app.ts"],
  );
});

test("an exports target outside dist fails (exports-outside-dist)", () => {
  assert.deepEqual(
    rulesOf({
      "packages/lib/package.json": manifest("lib", {
        exports: {
          ".": { types: "./src/index.ts", import: "./dist/index.mjs" },
          "./examples/*": "./examples/*",
        },
      }),
    }).toSorted(),
    [
      "exports-outside-dist packages/lib/package.json",
      "exports-outside-dist packages/lib/package.json",
    ],
  );
});

test("a main, module or types field outside dist fails (exports-outside-dist)", () => {
  assert.deepEqual(
    rulesOf({ "packages/lib/package.json": manifest("lib", { main: "./src/index.ts" }) }),
    ["exports-outside-dist packages/lib/package.json"],
  );
});

test("comments do not count as imports", () => {
  assert.deepEqual(
    rulesOf({
      "packages/app/src/note.ts":
        '// import { lib } from "../../lib/src/index.ts";\nexport const n = 1;\n',
    }),
    [],
  );
});

test("the repo itself keeps its boundaries", () => {
  assert.deepEqual(findViolations(new URL("../..", import.meta.url).pathname), []);
});
