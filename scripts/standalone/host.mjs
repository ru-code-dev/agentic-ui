/**
 * What a host of the packed atomic-a2ui is (hosts.mjs runs it): the Reacts proven, the files of the app, the reads of
 * an install's output. Free of the Node 22 env, so the unit tests can load it.
 */

/** The lowest version a peer range admits: the first `^x.y.z` of `a || b`. */
export function peerFloor(range) {
  const floor = /^\^(\d+\.\d+\.\d+)/.exec(range)?.[1];
  if (floor === undefined) throw new Error(`no ^x.y.z floor in the peer range "${range}"`);
  return floor;
}

/** The React versions a host is proven on, and the package managers each is installed with. */
export const HOSTS = [
  { react: "18.2.0", managers: ["npm", "pnpm"] },
  { react: "19.3.1", managers: ["pnpm"] },
];
const VITE = "8.4.1";

/** The lines of an install's output that say a peer is unmet or wrong (npm's ERESOLVE and `peer` warnings, pnpm's `unmet peer` and `missing peer`). */
export const peerProblems = (output) =>
  output.split("\n").filter((line) => /ERESOLVE|peer/i.test(line));

/** The literal `text` and `label` values of the components of a demo: what the page must show. */
export const literals = (messages) =>
  messages
    .flatMap((message) => message.updateComponents?.components ?? [])
    .flatMap((component) => [component.text, component.label])
    .filter((value) => typeof value === "string");

/** The files of a host on `react` that takes atomic from `tarball` and renders `demo` (a demo file's object). */
export function hostFiles({ react, tarball, demo }) {
  return {
    "package.json": `${JSON.stringify(
      {
        name: "atomic-a2ui-host",
        private: true,
        type: "module",
        packageManager: "pnpm@10.15.0",
        dependencies: { react, "react-dom": react, "atomic-a2ui": `file:${tarball}` },
        devDependencies: { vite: VITE },
      },
      null,
      2,
    )}\n`,
    "index.html": `<!doctype html>\n<html><head><meta charset="utf-8"><title>atomic-a2ui host</title></head><body><div id="root"></div><script type="module" src="./main.js"></script></body></html>\n`,
    "main.js": [
      'import { createElement as h, version } from "react";',
      'import { createRoot } from "react-dom/client";',
      'import { A2UISurface } from "atomic-a2ui";',
      'import demo from "./demo.json";',
      "",
      'createRoot(document.getElementById("root")).render(',
      '  h("main", null, [',
      '    h("p", { key: "react", id: "react-version" }, version),',
      '    h("pre", { key: "failure", id: "failure" }, ""),',
      "    h(A2UISurface, {",
      '      key: "surface",',
      '      id: "demo",',
      "      data: demo.messages,",
      '      onError: (failure) => { document.getElementById("failure").textContent = failure.errors.join("\\n"); },',
      "    }),",
      "  ]),",
      ");",
      "",
    ].join("\n"),
    "demo.json": `${JSON.stringify(demo, null, 2)}\n`,
  };
}
