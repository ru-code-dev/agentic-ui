// ROUND §6: the Node 22.16 proof's helpers. Run: node --test scripts/node22/tree.test.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { cleanEnv, copyTree, PYTHON_OUTPUTS, warningLines } from "./tree.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));

const agents = {
  PATH: "/w/tools/bin:/w/tools/uv:/home/o/.npm-global/bin:/usr/bin:/w2/bin",
  HOME: "/home/o",
  TMPDIR: "/w/tmp",
  XDG_DATA_HOME: "/w/home/.local/share",
  XDG_CACHE_HOME: "/w/cache/xdg",
  XDG_CONFIG_HOME: "/w/home/.config",
  UV_CACHE_DIR: "/w/cache/uv",
  npm_config_cache: "/w/cache/npm",
  VP_HOME: "/w/home/.vite-plus",
  PYTHONPYCACHEPREFIX: "/w/cache/pycache",
  AGENTIC_UI_PYTHON: "/w/tools/bin/python3.13",
  AGENTIC_UI_AGENT_EXTRA_ARGS: "--auth-type openai",
  WORKFLOW_TOOLS: "/w/tools",
};

test("[R2-NODE22] an owner-flow proof's env is the system's: no agent redirect, no workflow tools on PATH, only HOME, Node 22 first, the pnpm store and CI mode", () => {
  const env = cleanEnv({
    base: agents,
    home: "/scratch/home",
    nodeBin: "/n22/bin",
    workflowDir: "/w",
  });
  assert.deepEqual(env, {
    HOME: "/scratch/home",
    PATH: "/n22/bin:/home/o/.npm-global/bin:/usr/bin:/w2/bin",
    XDG_DATA_HOME: "/w/home/.local/share",
    XDG_CACHE_HOME: "/w/cache/xdg",
    CI: "true",
    NO_COLOR: "1",
  });
});

test("[R2-NODE22] an owner-flow proof's PATH keeps only the system's directories: no relative entry, no node_modules/.bin, no pnpm node-gyp-bin", () => {
  const PATH = [
    "./node_modules/.bin",
    "node_modules/.bin",
    "",
    "/repo/apps/playground/node_modules/.bin",
    "/repo/node_modules/.bin",
    "/repo/node_modules/.pnpm/pnpm@10.0.0/node_modules/pnpm/dist/node-gyp-bin",
    "/usr/local/bin",
    "/w/tools/bin",
    "/usr/bin",
  ].join(":");
  const env = cleanEnv({ base: { PATH }, home: "/h", nodeBin: "/n22/bin", workflowDir: "/w" });
  assert.equal(env.PATH, "/n22/bin:/usr/local/bin:/usr/bin");
});

test("[R2-NODE22] an owner-flow proof's env keeps CHOKIDAR_USEPOLLING when the caller set it, and has none when not", () => {
  const set = cleanEnv({
    base: { ...agents, CHOKIDAR_USEPOLLING: "1" },
    home: "/h",
    nodeBin: "/n22/bin",
    workflowDir: "/w",
  });
  assert.equal(set.CHOKIDAR_USEPOLLING, "1");
  const unset = cleanEnv({ base: agents, home: "/h", nodeBin: "/n22/bin", workflowDir: "/w" });
  assert.equal("CHOKIDAR_USEPOLLING" in unset, false);
});

test("[R2-NODE22] an owner-flow proof's env has no TMPDIR, so the tests under it see the system's temp folder", () => {
  const env = cleanEnv({ base: agents, home: "/h", nodeBin: "/n22/bin", workflowDir: "/w" });
  for (const name of Object.keys(agents).filter(
    (key) => !["PATH", "HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME"].includes(key),
  ))
    assert.equal(name in env, false, name);
});

test("[R2-NODE22] an owner-flow proof's env without pnpm folders in the base sets none", () => {
  const { XDG_DATA_HOME: _data, XDG_CACHE_HOME: _cache, ...base } = agents;
  const env = cleanEnv({ base, home: "/h", nodeBin: "/n22/bin", workflowDir: "/w" });
  assert.deepEqual(Object.keys(env).toSorted(), ["CI", "HOME", "NO_COLOR", "PATH"]);
});

test("[R2-NODE22] the proof's copy holds the tracked and the new files of the working tree, not the ignored ones", () => {
  const repo = mkdtempSync(join(root, "WORKFLOW", "tmp", "tree-"));
  try {
    const git = (...args) =>
      execFileSync("git", [
        "-C",
        join(repo, "src"),
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@t",
        ...args,
      ]);
    mkdirSync(join(repo, "src", "pkg"), { recursive: true });
    git("init", "-q");
    writeFileSync(join(repo, "src", ".gitignore"), "ignored.txt\ngone.txt\n");
    writeFileSync(join(repo, "src", "pkg", "a.txt"), "tracked");
    writeFileSync(join(repo, "src", "removed.txt"), "tracked, then deleted");
    git("add", "-A");
    git("commit", "-qm", "x");
    rmSync(join(repo, "src", "removed.txt"));
    writeFileSync(join(repo, "src", "pkg", "a.txt"), "edited");
    writeFileSync(join(repo, "src", "new.txt"), "new");
    writeFileSync(join(repo, "src", "ignored.txt"), "ignored");
    const files = copyTree(join(repo, "src"), join(repo, "copy"));
    assert.deepEqual(files.toSorted(), [".gitignore", "new.txt", "pkg/a.txt"]);
    assert.equal(readFileSync(join(repo, "copy", "pkg", "a.txt"), "utf8"), "edited");
    assert.equal(existsSync(join(repo, "copy", "ignored.txt")), false);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("[R2-NODE22] the Python-made outputs the proof expects to be absent are the ones the build writes", () => {
  const gitignore = readFileSync(join(root, ".gitignore"), "utf8");
  for (const file of PYTHON_OUTPUTS.filter((name) => !name.includes("/dist/")))
    assert.ok(
      gitignore.includes(`/${file.replace(/\/[^/]+$/, "")}`) || gitignore.includes(`/${file}`),
      file,
    );
});

test('[R2-NODE22] the proof reads a pnpm WARN, a warning of any tool and an "experimental" notice as warnings, and nothing else', () => {
  const output = [
    ' WARN  The field "pnpm.overrides" was found in packages/x/package.json. This will not take effect.',
    "The `tsgo` option is experimental and may change in the future.",
    "Found 1 warning and 0 errors.",
    "Done in 2s using pnpm v10.15.0",
    "dist/index.mjs  46.79 kB",
  ].join("\n");
  assert.deepEqual(warningLines(output), output.split("\n").slice(0, 3));
});
