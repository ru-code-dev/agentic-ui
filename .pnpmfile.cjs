"use strict";
// Develop against an atomic-a2ui that lives outside this repo (an extracted checkout), local switch only.
//
// Switch: the gitignored symlink `atomic-a2ui-local` at the repo root, pointing at the folder of the outside atomic-a2ui
// (the one with its package.json). Without it this file is inert and every manifest installs as written.
// With it every `atomic-a2ui` dependency of the workspace is rewritten to `file:<real absolute path>` at install time.
//
// WHY `file:` AND NOT `link:`. `link:` is a bare symlink: pnpm does not install the linked package's dependencies, so the
// outside folder resolves React, react-dom, Chakra, Emotion and `@a2ui/*` from its OWN node_modules and the host gets a
// second copy of each (two Reacts: "Invalid hook call"; zod and `@a2ui/react` bundled twice). `file:` imports the folder
// like a package: its dependencies are installed in this workspace's context and its peers resolve to the workspace's,
// one dependency tree, like a registry install (https://pnpm.io/cli/link).
//
// KNOWN COST. `file:` copies the package's published files (`files` in its package.json) into the store as hard links:
// a rebuild of the outside folder (tsdown replaces `dist/`) shows in the workspace's tests and builds only after the
// next `pnpm install`. `pnpm dev` does not need that: the dev server reads the outside folder's source and contract files
// directly (apps/playground/scripts/dev-source.ts, scripts/atomic-dir.mjs use `localPackages` below).

const fs = require("node:fs");
const path = require("node:path");

const NAME = "atomic-a2ui";
const switchPath = path.join(__dirname, "atomic-a2ui-local");
const folder = fs.existsSync(path.join(switchPath, "package.json"))
  ? fs.realpathSync(switchPath)
  : undefined;

function relink(dependencies) {
  if (folder !== undefined && dependencies?.[NAME] !== undefined) {
    dependencies[NAME] = `file:${folder}`;
  }
}

module.exports = {
  /** The symlink that turns the hook on. */
  switchPath,
  /** Package name → the real folder it is developed in; empty while the switch is off. */
  localPackages: folder === undefined ? {} : { [NAME]: folder },
  hooks: {
    readPackage(pkg) {
      relink(pkg.dependencies);
      relink(pkg.devDependencies);
      relink(pkg.optionalDependencies);
      return pkg;
    },
  },
};
