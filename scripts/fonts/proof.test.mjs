// R2-STATIC, fonts (ATOMIC-R11 F4/F5): every relative `url()` of the kit's CSS — `./`, `../`, no dot (`sub/x.woff2`),
// bare (`x.woff2`), a quoted name with a space — reaches the kit's `dist/` and the static playground, an absolute or
// a scheme URL (the host's) stays as written, and a font URL the kit's build cannot carry fails that build with a
// message naming it (never a URL left in the CSS that 404s on a static host). A scratch CSS with those forms and
// three distinct font files is wired into the kit's preview page;
// the kit's build (tsdown + `scripts/fonts.ts`) and the playground's `vp build` run on it. The scratch files are
// removed and the edited file restored in a `finally`, then the kit and the playground rebuilt. It edits the working
// tree: run it in `pnpm test:integration` (serial), never beside other suites.
// Run: . scripts/workflow-env.sh && node --test scripts/fonts/proof.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const kit = join(root, "packages", "atomic-a2ui-playground");
const playground = join(root, "apps", "playground");
const PAGE = join(kit, "src", "layout", "preview-page.tsx");
const SCRATCH = join(kit, "src", "fonts-proof");
const WIRING = 'import "../fonts-proof/proof.css";\n';

/** Three distinct font files of the kit (the bytes differ, so the playground's content-hashed assets stay apart). */
const sources = () => {
  const dir = join(kit, "src", "fonts", "fonts");
  const files = readdirSync(dir)
    .filter((name) => /\.(?:woff2?|ttf|otf)$/.test(name))
    .toSorted();
  assert.ok(files.length >= 3, `three font files under ${dir}: ${files.join(", ")}`);
  return files.slice(0, 3).map((name) => join(dir, name));
};

/** The host's URLs (absolute or with a scheme): the plugin and both builds leave them as written. */
const HOSTED = [
  "https://fonts.example.test/proof-hosted.woff2",
  "/static/fonts/proof-absolute.woff2",
];

const CSS = [
  '@font-face { font-family: "Proof Bare"; src: url(bare.woff2) format("woff2"); }',
  '@font-face { font-family: "Proof No Dot"; src: url(sub/nodot.woff) format("woff"); }',
  '@font-face { font-family: "Proof Spaced"; src: url("./sub/My Font.woff2") format("woff2"); }',
  `@font-face { font-family: "Proof Hosted"; src: url(${HOSTED[0]}) format("woff2"); }`,
  `@font-face { font-family: "Proof Absolute"; src: url("${HOSTED[1]}") format("woff2"); }`,
  "",
].join("\n");

const MISSING = '@font-face { font-family: "Proof Missing"; src: url(sub/none.woff2); }\n';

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

const URLS = /url\(([^)]*)\)/g;
const urlsOf = (text) => [...text.matchAll(URLS)].map((m) => m[1]);
/** A URL the kit's build leaves to the host (`scripts/fonts.ts` `ABSOLUTE`): a scheme, a leading `/` or `#`. */
const hosted = (url) => /^["']?(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(url);
const unquoted = (url) => url.replace(/^["']|["']$/g, "");

/** The `url()`s of the playground's kits CSS chunk and the folder they are relative to. */
function playgroundCss() {
  const assets = join(playground, "dist", "assets");
  const file = readdirSync(assets).find((name) => /^kits-.*\.css$/.test(name));
  assert.ok(file !== undefined, `a kits-*.css under ${assets}`);
  return { assets, urls: urlsOf(readFileSync(join(assets, file), "utf8")) };
}

function rebuild() {
  ok("kit build", run("pnpm", ["run", "build"], kit));
  ok("playground build", run("pnpm", ["run", "build"], playground));
}

test(
  "[R2-STATIC] every relative font url() of the kit's CSS (no dot and bare included) reaches dist/fonts and the static playground's assets; a font the build cannot carry fails it by name",
  { timeout: 600_000 },
  () => {
    const original = readFileSync(PAGE, "utf8");
    try {
      const [bare, nodot, spaced] = sources();
      mkdirSync(join(SCRATCH, "sub"), { recursive: true });
      copyFileSync(bare, join(SCRATCH, "bare.woff2"));
      copyFileSync(nodot, join(SCRATCH, "sub", "nodot.woff"));
      copyFileSync(spaced, join(SCRATCH, "sub", "My Font.woff2"));
      writeFileSync(join(SCRATCH, "proof.css"), CSS);
      writeFileSync(PAGE, `${WIRING}${original}`);

      ok("kit build with the scratch CSS", run("pnpm", ["run", "build"], kit));
      const css = readFileSync(join(kit, "dist", "index.css"), "utf8");
      for (const name of ["bare.woff2", "nodot.woff", "My Font.woff2"]) {
        assert.ok(css.includes(`url("./fonts/${name}")`), `${name} quoted in dist/index.css`);
        assert.ok(existsSync(join(kit, "dist", "fonts", name)), `dist/fonts/${name}`);
      }
      for (const url of urlsOf(css).filter((url) => !hosted(url)))
        assert.match(url, /^"\.\/fonts\/[^/"]+"$/, url);
      for (const url of HOSTED)
        assert.ok(urlsOf(css).map(unquoted).includes(url), `${url} as written in dist/index.css`);

      const built = run("pnpm", ["run", "build"], playground);
      ok("playground build with the scratch CSS", built);
      // Vite leaves an absolute path to the host with a "didn't resolve" note (the line starts with the URL; the
      // owner's own host fonts in the kit's CSS get one too); a relative URL must never get one.
      const unresolved = built.output
        .split("\n")
        .filter((line) => line.includes("didn't resolve"))
        .filter((line) => !hosted(line.trim().split(/\s+/)[0] ?? ""));
      assert.deepEqual(unresolved, [], built.output);
      const { assets, urls } = playgroundCss();
      assert.ok(
        urls.some((url) => /My%20Font/.test(url)) && urls.some((url) => /bare-/.test(url)),
        urls.join(", "),
      );
      for (const url of urls.filter((url) => !hosted(url))) {
        assert.match(url, /^\.\/[^/]+$/, `${url}: relative to the kits CSS`);
        assert.ok(existsSync(join(assets, decodeURIComponent(url.slice(2)))), `${url} in assets/`);
      }
      for (const url of HOSTED)
        assert.ok(urls.map(unquoted).includes(url), `${url} as written in the kits CSS`);

      writeFileSync(join(SCRATCH, "proof.css"), `${CSS}${MISSING}`);
      const refused = run("pnpm", ["run", "build"], kit);
      assert.notEqual(refused.status, 0, "the kit's build must fail on a font it cannot carry");
      assert.match(refused.output, /proof\.css: url\(sub\/none\.woff2\) names no file/);
    } finally {
      writeFileSync(PAGE, original);
      rmSync(SCRATCH, { recursive: true, force: true });
      rebuild();
    }
  },
);
