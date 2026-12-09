import { expect, test, type Locator } from "@playwright/test";
import { previewFrame } from "../../../scripts/e2e/workspace.ts";
import { deployed, expectOnlyTheFolder } from "./support/deployed.ts";
import { expectRendered, firstComposition, sidebarDemos } from "./support/kit-pages.ts";
import {
  editorMessages,
  expectSomeVisible,
  kitIds,
  showKit,
  visibleTexts,
} from "./support/kits.ts";

/**
 * R2-STATIC: the kit's web fonts (the kit package's `src/fonts/`, imported by its preview page) reach the built
 * folder and load from it under a sub-path, in the preview: a nested route of the folder, shown in the Workspace
 * frame and as its own document. The font files are asked of the host from inside the folder and answered with 200.
 */
const FONT_FILE = /\.(woff2?|ttf|otf|eot)$/;

/** The first family of the element's font stack, and how many faces of that family the document has loaded. */
const webFontOf = (element: Locator) =>
  element.evaluate(async (node) => {
    await document.fonts.ready;
    const family = (getComputedStyle(node).fontFamily.split(",")[0] ?? "")
      .replaceAll(/["']/g, "")
      .trim();
    const faces = [...document.fonts].filter(
      (face) => face.family.replaceAll(/["']/g, "") === family && face.status === "loaded",
    );
    return { family, loaded: faces.length };
  });

/** The text elements of the preview whose first font family differs from the preview root's (the kit's font): none expected. */
const strangers = (root: Locator) =>
  root.evaluate((node) => {
    // Inlined: the page's scope (the browser), not the test's.
    const families = new Map(
      [...node.querySelectorAll("*")]
        .filter((element) =>
          [...element.childNodes].some(
            (child) => child.nodeType === Node.TEXT_NODE && (child.textContent ?? "").trim() !== "",
          ),
        )
        .map((element) => [element, getComputedStyle(element).fontFamily.split(",")[0] ?? ""]),
    );
    const own = getComputedStyle(node).fontFamily.split(",")[0] ?? "";
    return [...families]
      .filter(([, family]) => family !== own)
      .map(([element, family]) => `${element.tagName.toLowerCase()}: ${family}`);
  });

test("[R2-STATIC, ATOMIC-R17] under a sub-path the preview (the Workspace frame at a demo's URL, Open in new tab, and the full-screen URL loaded directly) renders in the kit's web font, fetched from inside the folder with 200", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  await deployed(browser, "/atomic-a2ui/playground", async (deployment) => {
    const { page, host, prefix } = deployment;
    for (const id of await kitIds(page)) {
      await showKit(page, id, "");
      const composition = await firstComposition(page);
      const component = (await sidebarDemos(page, "Components")).ids[0] as string;
      // ATOMIC-R17: the Workspace frame at each item's own URL (loaded directly), then the full-screen URLs.
      for (const [kind, demo] of [
        ["examples", composition],
        ["components", component],
      ] as const) {
        await page.goto(`workspace/${kind}/${demo}/`);
        const messages = await editorMessages(page);
        await expectRendered(page, messages);
        const frame = previewFrame(page).getByTestId("preview-root");
        await expect
          .poll(async () => (await webFontOf(frame)).loaded, {
            message: `${id}: the frame at workspace/${kind}/${demo}/ renders in a loaded web font`,
          })
          .toBeGreaterThan(0);
        const inFrame = await webFontOf(frame);
        const [tab] = await Promise.all([
          page.context().waitForEvent("page"),
          page.getByRole("button", { name: "Open in new tab" }).click(),
        ]);
        await expectSomeVisible(tab, visibleTexts(messages));
        expect(new URL(tab.url()).pathname).toBe(`${prefix}/preview/${kind}/${demo}/`);
        const inTab = await webFontOf(tab.getByTestId("preview-root"));
        expect(inTab.family, `${id}: the same font in the tab`).toBe(inFrame.family);
        expect(inTab.loaded, `${id}: ${inTab.family} loaded in the tab`).toBeGreaterThan(0);
        await tab.close();
        // The full-screen URL loaded directly, with no opener.
        const direct = await page.context().newPage();
        await direct.goto(`preview/${kind}/${demo}/?kit=${id}`);
        await expectSomeVisible(direct, visibleTexts(messages));
        const loaded = await webFontOf(direct.getByTestId("preview-root"));
        expect(loaded.family, `${id}: preview/${kind}/${demo}/ direct`).toBe(inFrame.family);
        expect(
          loaded.loaded,
          `${id}: ${loaded.family} loaded at preview/${kind}/${demo}/`,
        ).toBeGreaterThan(0);
        // Every text of the demo renders in that font: no component overrides the host's font family.
        expect(
          await strangers(direct.getByTestId("preview-root")),
          `${id}: preview/${kind}/${demo}/ texts outside ${loaded.family}`,
        ).toEqual([]);
        await direct.close();
      }
    }
    const fonts = host.requests.filter(({ url }) =>
      FONT_FILE.test(new URL(url, host.origin).pathname),
    );
    expect(fonts.length, "the font files the preview asked the host for").toBeGreaterThan(0);
    for (const { url, status } of fonts) {
      expect(url.startsWith(`${prefix}/`), url).toBe(true);
      expect(status, url).toBe(200);
    }
    expectOnlyTheFolder(deployment);
  });
});
