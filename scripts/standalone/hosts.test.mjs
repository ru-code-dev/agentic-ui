import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { atomicDir } from "../atomic-dir.mjs";
import { hostFiles, HOSTS, literals, peerFloor, peerProblems } from "./host.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const manifest = JSON.parse(readFileSync(join(atomicDir(root), "package.json"), "utf8"));

test("the floor of a peer range is its first ^x.y.z; a range without one is refused", () => {
  assert.equal(peerFloor("^18.2.0 || ^19.0.0"), "18.2.0");
  assert.equal(peerFloor("^19.0.0"), "19.0.0");
  assert.throws(() => peerFloor(">=18"), /no \^x\.y\.z floor/);
});

test("the hosts cover the floor of atomic's peer range on both package managers, and a React 19; atomic's devDependencies pin that floor", () => {
  const floor = peerFloor(manifest.peerDependencies.react);
  const onFloor = HOSTS.find((host) => host.react === floor);
  assert.deepEqual(onFloor?.managers.toSorted(), ["npm", "pnpm"]);
  assert.ok(HOSTS.some((host) => host.react.startsWith("19.")));
  assert.equal(manifest.peerDependencies["react-dom"], manifest.peerDependencies.react);
  assert.equal(manifest.devDependencies.react, floor);
  assert.equal(manifest.devDependencies["react-dom"], floor);
});

test("an install's peer complaints are the lines about a peer, of npm or of pnpm; a clean install has none", () => {
  const npm = [
    "npm error code ERESOLVE",
    "npm error ERESOLVE unable to resolve dependency tree",
    'npm error peer react@"^18.3.0 || ^19.0.0" from atomic-a2ui@0.1.0',
  ].join("\n");
  assert.equal(peerProblems(npm).length, 3);
  const pnpm = [
    " ERR_PNPM_PEER_DEP_ISSUES  Unmet peer dependencies",
    '  ├── ✕ unmet peer react@"^18.3.0 || ^19.0.0": found 18.2.0',
    "  └── ✕ missing peer react-dom@^18",
  ].join("\n");
  assert.equal(peerProblems(pnpm).length, 3);
  assert.deepEqual(peerProblems("added 32 packages in 4s\nProgress: resolved 40, done\n"), []);
});

test("the literal texts and labels of a demo are what the page must show; bound values are not", () => {
  const messages = [
    { version: "v0.9", createSurface: { surfaceId: "s" } },
    {
      version: "v0.9",
      updateComponents: {
        surfaceId: "s",
        components: [
          { id: "root", component: "A", children: ["t", "b"] },
          { id: "t", component: "B", text: "Hello" },
          { id: "b", component: "C", label: "Go", text: { path: "/x" } },
        ],
      },
    },
  ];
  assert.deepEqual(literals(messages), ["Hello", "Go"]);
});

test("a host is a plain Vite app on the React asked for, taking atomic from the tarball and rendering the demo", () => {
  const demo = { name: "D", messages: [{ version: "v0.9" }] };
  const files = hostFiles({ react: "18.2.0", tarball: "/tmp/x/atomic-a2ui-0.1.0.tgz", demo });
  const manifest = JSON.parse(files["package.json"]);
  assert.deepEqual(manifest.dependencies, {
    react: "18.2.0",
    "react-dom": "18.2.0",
    "atomic-a2ui": "file:/tmp/x/atomic-a2ui-0.1.0.tgz",
  });
  assert.deepEqual(Object.keys(manifest.devDependencies), ["vite"]);
  assert.match(files["index.html"], /<script type="module" src="\.\/main\.js">/);
  assert.match(files["main.js"], /from "atomic-a2ui"/);
  assert.match(files["main.js"], /from "react-dom\/client"/);
  assert.doesNotMatch(files["main.js"], /Flex|Title|Button|Grid|Text|Caption/);
  assert.deepEqual(JSON.parse(files["demo.json"]), demo);
});
