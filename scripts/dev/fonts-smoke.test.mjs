// ATOMIC-R17 B2, in a real browser on `pnpm dev`: the kit's web font is loaded (document.fonts, status loaded, every
// font file answered 200 from the dev server) in the Workspace's preview frame and in the full-screen preview, at a
// composition's and a component demo's own URLs (`/workspace/examples/<file>/`, `/workspace/components/<folder>/`,
// `/preview/examples/<file>/`, `/preview/components/<folder>/`). The static build under a sub-path is proven by
// apps/playground/e2e/static-fonts.spec.ts. Run: . scripts/workflow-env.sh && node --test scripts/dev/fonts-smoke.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { cleanup, job, scripted } from "./fixtures/test-lib.mjs";
import { browserOn, env, eventually } from "./fixtures/refresh-lib.mjs";

const FONT_FILE = /\.(woff2?|ttf|otf|eot)(\?.*)?$/;

/** The first family of the node's font stack and how many faces of it the document has loaded. */
const webFontOf = (locator) =>
  locator.evaluate(async (node) => {
    await document.fonts.ready;
    const family = (getComputedStyle(node).fontFamily.split(",")[0] ?? "")
      .replaceAll(/["']/g, "")
      .trim();
    const loaded = [...document.fonts].filter(
      (face) => face.family.replaceAll(/["']/g, "") === family && face.status === "loaded",
    ).length;
    return { family, loaded };
  });

const expectWebFont = async (what, locator) => {
  const font = await eventually(what, async () => {
    const found = await webFontOf(locator);
    assert.ok(found.loaded > 0, `${what}: ${found.family} not loaded (${found.loaded} faces)`);
    return found;
  });
  return font;
};

test(
  "[ATOMIC-R17] dev: the kit's web font loads in the preview frame and in the full-screen preview at the demos' own URLs; every font file is answered 200",
  async () => {
    const run = await scripted();
    const helper = job("pnpm", ["dev", "--config", run.config, "--web-port", String(run.web)], {
      env,
    });
    const origin = `http://127.0.0.1:${run.web}`;
    let session;
    try {
      await helper.waitFor(/\(Ctrl\+C stops both\)/);
      session = await browserOn(origin);
      const { page, url } = session;
      const responses = [];
      page.on("response", (response) =>
        responses.push({ url: response.url(), status: response.status() }),
      );
      await page.goto(url("/workspace/"));
      await page.locator("[data-testid^=example-]").first().waitFor();
      const ids = async (section) =>
        page
          .getByRole("region", { name: section })
          .locator("[data-testid^=example-]")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.getAttribute("data-testid").slice("example-".length)),
          );
      const [composition] = await ids("Compositions");
      const [component] = await ids("Components");
      assert.ok(composition && component, "the menu lists a composition and a component demo");
      const families = new Set();
      for (const [kind, demo] of [
        ["examples", composition],
        ["components", component],
      ]) {
        await page.goto(url(`/workspace/${kind}/${demo}/`));
        await page.getByTestId("editor-status").getByText("Valid").waitFor();
        const frame = page.frameLocator("[data-testid=device-frame]").getByTestId("preview-root");
        await frame.locator("*").first().waitFor();
        families.add(
          (await expectWebFont(`the frame at /workspace/${kind}/${demo}/`, frame)).family,
        );
        const full = await session.browser.newPage({ viewport: { width: 1280, height: 900 } });
        full.on("response", (response) =>
          responses.push({ url: response.url(), status: response.status() }),
        );
        await full.goto(url(`/preview/${kind}/${demo}/`));
        const root = full.getByTestId("preview-root");
        await root.locator("*").first().waitFor();
        families.add((await expectWebFont(`/preview/${kind}/${demo}/`, root)).family);
        assert.equal(
          await full.locator("aside[data-kit]").count(),
          0,
          "no shell in the full-screen preview",
        );
        await full.close();
      }
      assert.equal(families.size, 1, `one kit font: ${[...families]}`);
      const fonts = responses.filter(({ url }) => FONT_FILE.test(new URL(url).pathname));
      assert.ok(fonts.length > 0, "font files were requested");
      // 200, or 304 for a file the browser already holds (the dev server validates its cache).
      for (const { url, status } of fonts)
        assert.ok([200, 304].includes(status), `${url}: ${status}`);
      for (const { url } of fonts) assert.ok(url.startsWith(origin), `${url}: from the dev server`);
      const kitFont = [...families][0];
      const kitFiles = fonts.filter(({ url }) =>
        new URL(url).pathname.toLowerCase().includes(kitFont.toLowerCase()),
      );
      assert.ok(
        kitFiles.length > 0,
        `a file of ${kitFont} was requested: ${fonts.map(({ url }) => url)}`,
      );
      console.log(
        `font ${kitFont}: ${kitFiles.length} file(s) of ${fonts.length} font requests, all 200/304`,
      );
    } finally {
      await session?.browser.close();
      process.kill(-helper.child.pid, "SIGINT");
      await Promise.race([helper.exited, delay(15_000)]);
      cleanup(run, helper);
    }
  },
  { timeout: 180_000 },
);
