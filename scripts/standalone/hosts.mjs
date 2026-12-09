/**
 * A host of the packed atomic-a2ui on each React the peer range admits at its ends (`HOSTS`: the floor 18.2.0 and a
 * React 19; the monorepo itself, on 18.3, is the packed phase), a step of the standalone proof: a plain Vite app in a
 * scratch folder with `react`, `react-dom` and `atomic-a2ui: file:<tarball>` is installed by npm (`--strict-peer-deps`)
 * and by pnpm (strict peers), each with no peer warning or error, built, and opened in Chromium, where the kit's first
 * component demo is rendered through `<A2UISurface>`: its texts are on the page, the host's React is the one asked for,
 * no page error, no failure reported by the surface.
 */
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join } from "node:path";
import { chromium } from "@playwright/test";
import { node22, root, runner } from "../node22/run.mjs";
import { hostFiles, HOSTS, literals, peerProblems } from "./host.mjs";

const DEMOS = join(root, "packages", "atomic-a2ui-playground", "src", "demos", "components");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };

/** The kit's first component demo, by file name. */
function firstDemo() {
  const name = readdirSync(DEMOS)
    .filter((file) => file.endsWith(".json"))
    .toSorted((a, b) => a.localeCompare(b))[0];
  if (name === undefined) throw new Error(`hosts: no component demo under ${DEMOS}`);
  return JSON.parse(readFileSync(join(DEMOS, name), "utf8"));
}

/** Serves `folder` on a free port of 127.0.0.1; `close()` stops it. */
function serve(folder) {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://host");
    const file = join(folder, pathname === "/" ? "index.html" : pathname);
    if (!file.startsWith(folder) || !existsSync(file)) {
      response.writeHead(404).end("Not Found");
      return;
    }
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () =>
      resolve({
        origin: `http://127.0.0.1:${server.address().port}`,
        close: () => new Promise((done) => server.close(() => done())),
      }),
    );
  });
}

/** Opens the built host in Chromium: the demo's texts, the React version, no page error, no surface failure. */
async function render(label, folder, { react, demo }) {
  const host = await serve(folder);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error.stack ?? error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto(`${host.origin}/`);
    for (const text of literals(demo.messages))
      await page.getByText(text, { exact: true }).first().waitFor({ timeout: 15_000 });
    const version = await page.locator("#react-version").textContent();
    if (version !== react)
      throw new Error(`${label}: the page runs React ${version}, not ${react}`);
    const failure = await page.locator("#failure").textContent();
    if (failure !== "") throw new Error(`${label}: the surface reported a failure:\n${failure}`);
    if (errors.length > 0)
      throw new Error(`${label}: the page logged errors:\n${errors.join("\n")}`);
  } finally {
    await browser.close();
    await host.close();
  }
}

/**
 * Proves every host of `HOSTS` on the tarball: for each package manager, a fresh folder under `scratch` is written,
 * installed, built and rendered. Throws on the first failure, naming the host.
 */
export async function proveHosts({ tarball, scratch }) {
  const { step } = runner("standalone");
  const demo = firstDemo();
  const npm = join(dirname(node22), "npm");
  for (const { react, managers } of HOSTS)
    for (const manager of managers) {
      const label = `host react ${react} (${manager})`;
      const folder = join(scratch, `host-${react}-${manager}`);
      rmSync(folder, { recursive: true, force: true });
      mkdirSync(folder, { recursive: true });
      for (const [name, text] of Object.entries(hostFiles({ react, tarball, demo })))
        writeFileSync(join(folder, name), text);
      const installed =
        manager === "npm"
          ? step(
              `${label}: npm install`,
              npm,
              ["install", "--no-audit", "--no-fund", "--strict-peer-deps"],
              folder,
            )
          : step(
              `${label}: pnpm install`,
              "pnpm",
              [
                "install",
                "--no-frozen-lockfile",
                "--config.strict-peer-dependencies=true",
                "--config.confirmModulesPurge=false",
              ],
              folder,
            );
      const problems = peerProblems(installed);
      if (problems.length > 0)
        throw new Error(`${label}: the install complained about a peer:\n${problems.join("\n")}`);
      step(
        `${label}: vite build`,
        node22,
        [join(folder, "node_modules", "vite", "bin", "vite.js"), "build"],
        folder,
      );
      await render(label, join(folder, "dist"), { react, demo });
      console.log(`standalone: ok ${label}: renders a surface in a browser`);
    }
}
