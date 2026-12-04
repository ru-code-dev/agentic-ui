import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { duplicatedPackages } from "./copies.mjs";

const base = mkdtempSync(join(tmpdir(), "standalone-copies-"));
after(() => rmSync(base, { recursive: true, force: true }));

/** An install folder of `name` at `version` under `where`; a source-map path to a file of it. */
function install(where, name, version) {
  const folder = join(base, where, "node_modules", name);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "package.json"), JSON.stringify({ version }));
  return join(folder, "index.js");
}

/** A build output whose maps list `sources` (absolute paths). */
function build(name, sources) {
  const dir = join(base, name, "dist", "assets");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "a.js.map"), JSON.stringify({ sources: sources.slice(0, 2) }));
  writeFileSync(join(dir, "b.js.map"), JSON.stringify({ sources: sources.slice(2) }));
  writeFileSync(join(dir, "a.js"), "");
  return join(base, name, "dist");
}

test("a package taken from one folder, or two versions of it, is no duplicate", () => {
  const dist = build("one", [
    install("host", "react", "18.3.1"),
    install("host", "@chakra-ui/react", "1.8.9"),
    install("host", "react", "18.3.1"),
    install("host/nested", "react", "17.0.2"),
    "/no/node_modules/at/all.js",
    join(base, "host", "src", "app.tsx"),
  ]);
  assert.deepEqual(duplicatedPackages(dist), []);
});

test("the same package and version from two folders (a linked folder's own node_modules) is named with both", () => {
  const dist = build("two", [
    install("host", "react", "18.3.1"),
    install("linked", "react", "18.3.1"),
    install("host", "@chakra-ui/react", "1.8.9"),
    install("linked", "@chakra-ui/react", "1.8.9"),
    install("host", "zod", "3.25.76"),
  ]);
  assert.deepEqual(duplicatedPackages(dist), [
    `@chakra-ui/react@1.8.9: ${join(base, "host/node_modules/@chakra-ui/react")}, ${join(base, "linked/node_modules/@chakra-ui/react")}`,
    `react@18.3.1: ${join(base, "host/node_modules/react")}, ${join(base, "linked/node_modules/react")}`,
  ]);
});
