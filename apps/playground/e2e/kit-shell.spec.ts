import { expect, type Locator, type Page } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import { openPanel, previewFrame } from "../../../scripts/e2e/workspace.ts";
import {
  expectRendered,
  firstComposition,
  openWorkspaceOf,
  sidebarDemos,
} from "./support/kit-pages.ts";
import { editorMessages, kitTest, showKit } from "./support/kits.ts";
import { namedLike } from "./support/names.ts";

/** The routes of the production build and the shell around the previews run for EVERY kit. */

const firstComponent = async (page: Page): Promise<string> =>
  String((await sidebarDemos(page, "Components")).ids[0]);

async function routesOf(page: Page): Promise<(readonly [string, string])[]> {
  return [
    ["/", "Workspace"],
    ["/workspace", "Workspace"],
    ["/components", "Components"],
    [`/components/${await firstComponent(page)}`, "Components"],
    ["/llm-context", "LLM context"],
  ];
}

kitTest(
  "[PG-18, PG-25] every route of the production build loads by deep link with no console output",
  async (page, id) => {
    await showKit(page, id);
    for (const [path, nav] of await routesOf(page)) {
      const console = watchConsole(page);
      await page.goto(path);
      await expect(
        page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: nav }),
        `${id} ${path}`,
      ).toHaveAttribute("aria-current", "page");
      await page.waitForLoadState("networkidle");
      console.expectClean();
    }
  },
);

kitTest("[PG-23] /preview loads standalone with no console output", async (page, id) => {
  await showKit(page, id);
  const console = watchConsole(page);
  await page.goto("/preview");
  await expect(page.getByTestId("preview-root"), id).toBeAttached();
  await expect(page.locator("link[rel=stylesheet][href*='app']")).toHaveCount(0);
  console.expectClean();
});

kitTest(
  "[PG-25, PR-03] the production build navigates by nav links, cards and browser history",
  async (page, id) => {
    const console = watchConsole(page);
    await openWorkspaceOf(page, id);
    const messages = await editorMessages(page);
    const { ids } = await sidebarDemos(page, "Components");
    const nav = page.getByRole("navigation", { name: "Pages" });
    await nav.getByRole("link", { name: "Components" }).click();
    await expect(page).toHaveURL(/\/components\/$/);
    await expect(nav.getByRole("link", { name: "Components" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.getByTestId(`card-${ids[0]}`).getByRole("link").click();
    await expect(page, id).toHaveURL(new RegExp(`/components/${ids[0]}/$`));
    await expect(
      page.getByRole("heading", { level: 1, name: namedLike(String(ids[0])) }),
    ).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/components\/$/);
    await expect(page.locator("article[data-testid^=card-]")).toHaveCount(ids.length);
    await nav.getByRole("link", { name: "LLM context" }).click();
    await expect(page).toHaveURL(/\/llm-context\/$/);
    await page.goBack();
    await nav.getByRole("link", { name: "Workspace" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(nav.getByRole("link", { name: "Workspace" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(
      page.getByTestId("editor-status"),
      `${id}: Workspace opens its scratch buffer`,
    ).toHaveText("Empty");
    await page.getByTestId(`example-${await firstComposition(page)}`).click();
    await expect(page.getByTestId("editor-status")).toHaveText("Valid");
    await expectRendered(page, messages);
    console.expectClean();
  },
);

kitTest(
  "[PG-28] messages of a preview tab from another build are ignored and the app says to reload it",
  async (page, id) => {
    await openWorkspaceOf(page, id);
    const messages = await editorMessages(page);
    await expect(page.getByTestId("stale-preview-tab")).toHaveCount(0);
    await page.evaluate(() => {
      const channel = new BroadcastChannel("agentic-ui:preview");
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel.postMessage has no targetOrigin parameter
      const post = (data: unknown) => channel.postMessage(data);
      post({
        type: "error",
        previewId: "old-tab",
        source: "runtime",
        message: "expected string",
      });
      post({
        build: "another-build",
        message: { type: "render", messages: [], revision: 999 },
      });
      channel.close();
    });
    await expect(page.getByTestId("stale-preview-tab"), id).toHaveText(
      "Stale preview tab — reload it",
    );
    await openPanel(page, /^Errors/);
    await expect(page.getByRole("tabpanel", { name: /Errors/ })).not.toContainText(
      "expected string",
    );
    await expectRendered(page, messages);
  },
);

const background = (locator: Locator) =>
  locator.evaluate((node) => getComputedStyle(node).backgroundColor);

/** What the preview document shows: its body's own colour when it paints one, else the frame behind it. */
const effective = (own: string, behind: string) => (own === "rgba(0, 0, 0, 0)" ? behind : own);

kitTest(
  "[PG-29] the device frame, catalog cards and detail preview sit on the kit's own page background",
  async (page, id) => {
    await openWorkspaceOf(page, id);
    const name = await firstComponent(page);
    const frame = await background(page.getByTestId("device-frame"));
    const body = previewFrame(page).locator("body");
    // A kit may animate its body colour in: wait until the document shows exactly the frame's colour.
    await expect
      .poll(async () => effective(await background(body), frame), {
        message: id,
      })
      .toBe(frame);
    await page.goto("/components");
    expect(await background(page.getByTestId(`card-${name}`).locator("> div").first()), id).toBe(
      frame,
    );
    await page.goto(`/components/${name}`);
    expect(await background(page.getByTestId(`scoped-${name}`).locator("../..")), id).toBe(frame);
  },
);
