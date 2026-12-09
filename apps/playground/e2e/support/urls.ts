import { expect, type Page } from "@playwright/test";
import { previewFrame } from "../../../../scripts/e2e/workspace.ts";
import { sidebarDemos } from "./kit-pages.ts";
import { editorMessages, expectSomeVisible, visibleTexts } from "./kits.ts";
import { namedLike } from "./names.ts";

/**
 * ATOMIC-R17 B2: every left-menu item, full-screen preview and component page has a URL that is exactly the demo's
 * file name or the component's folder name, under `prefix` (`""` at a server root, `/atomic-a2ui/playground` under a
 * sub-path): shared by the production-build spec (kit-urls.spec.ts) and the static sub-path spec (static-urls.spec.ts).
 */

export interface MenuItem {
  /** The menu item's demo id (`scratch` for Workspace). */
  readonly id: string;
  /** Its app path: `/workspace`, `/workspace/examples/<file>`, `/workspace/components/<folder>`. */
  readonly path: string;
  readonly kind: "scratch" | "examples" | "components";
}

/** The Workspace item and every example of both menu sections, with the URL each is expected at. */
export async function menuItems(page: Page): Promise<MenuItem[]> {
  const compositions = (await sidebarDemos(page, "Compositions")).ids;
  const components = (await sidebarDemos(page, "Components")).ids;
  expect(compositions.length).toBeGreaterThan(0);
  expect(components.length).toBeGreaterThan(0);
  for (const id of [...compositions, ...components])
    expect(id, "a demo id is its file name: lower-case words").toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  return [
    { id: "scratch", path: "/workspace", kind: "scratch" },
    ...compositions.map((id) => ({
      id,
      path: `/workspace/examples/${id}`,
      kind: "examples" as const,
    })),
    ...components.map((id) => ({
      id,
      path: `/workspace/components/${id}`,
      kind: "components" as const,
    })),
  ];
}

const itemOf = (page: Page, item: MenuItem) =>
  item.kind === "scratch"
    ? page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "Workspace" })
    : page.getByTestId(`example-${item.id}`);

/** The page is at `item`: its URL (the folder form with the slash), the item highlighted, its content in the editor and the frame. */
export async function expectAtItem(page: Page, prefix: string, item: MenuItem): Promise<void> {
  await expect(page, item.path).toHaveURL(new RegExp(`${prefix}${item.path}/$`));
  await expect(itemOf(page, item), item.path).toHaveAttribute("aria-current", "page");
  if (item.kind === "scratch") {
    await expect(page.getByTestId("editor-status")).not.toHaveText("Valid");
    return;
  }
  await expect(page.getByTestId("editor-status"), item.path).toHaveText("Valid");
  const texts = visibleTexts(await editorMessages(page));
  if (texts.length > 0) await expectSomeVisible(previewFrame(page), texts);
}

/** Every item by a click (the URL changes without a load), by a reload of that URL, by Back/Forward, and by a direct load. */
export async function checkMenuUrls(page: Page, prefix: string): Promise<void> {
  const items = await menuItems(page);
  const hrefs = new Set<string>();
  for (const item of items) {
    const link = itemOf(page, item);
    const href = (await link.getAttribute("href")) ?? "";
    expect(href, `${item.path}: a link a user can copy`).toBe(`${prefix}${item.path}/`);
    hrefs.add(href);
    await link.click();
    await expectAtItem(page, prefix, item);
    await page.reload();
    await expectAtItem(page, prefix, item);
  }
  expect(hrefs.size, "one URL per item").toBe(items.length);
  // Back goes to the item before, Forward to the one after (the last two items were clicked last).
  const [before, last] = items.slice(-2) as [MenuItem, MenuItem];
  await page.goBack();
  await expectAtItem(page, prefix, before);
  await page.goForward();
  await expectAtItem(page, prefix, last);
  for (const item of items) {
    await page.goto(`${item.path.slice(1)}/`);
    await expectAtItem(page, prefix, item);
  }
}

/** Every demo's full-screen URL, loaded directly, draws that demo: its texts, nothing of the playground's shell. */
export async function checkPreviewUrls(page: Page, prefix: string, kit: string): Promise<void> {
  const items = (await menuItems(page)).filter((item) => item.kind !== "scratch");
  for (const item of items) {
    await page.getByTestId(`example-${item.id}`).click();
    const texts = visibleTexts(await editorMessages(page));
    const path = `/preview/${item.kind}/${item.id}`;
    const tab = await page.context().newPage();
    await tab.goto(`${path.slice(1)}/?kit=${kit}`);
    await expect(tab, path).toHaveURL(new RegExp(`${prefix}${path}/\\?kit=${kit}$`));
    await expect(tab.getByTestId("preview-root"), path).toBeAttached();
    await expect(tab.locator("aside[data-kit]"), path).toHaveCount(0);
    await expect(tab.getByTestId("preview-hint"), path).toHaveCount(0);
    if (texts.length > 0) await expectSomeVisible(tab, texts);
    else await expect(tab.getByTestId("preview-root").locator("*").first(), path).toBeAttached();
    await tab.close();
    // "Open in new tab" of the unedited demo is that URL.
    const [opened] = await Promise.all([
      page.context().waitForEvent("page"),
      page.getByRole("button", { name: "Open in new tab" }).click(),
    ]);
    expect(new URL(opened.url()).pathname, `${item.id}: Open in new tab`).toBe(`${prefix}${path}/`);
    await opened.close();
  }
}

/** Every component page by its folder URL: from its card, by reload, by direct load; its heading is the component. */
export async function checkComponentPages(page: Page, prefix: string): Promise<void> {
  await page.goto("components/");
  const cards = await page
    .locator("[data-testid^=card-]")
    .evaluateAll((nodes) =>
      nodes.map((node) => (node.getAttribute("data-testid") ?? "").slice("card-".length)),
    );
  const components = (await sidebarDemos(page, "Components")).ids;
  expect(cards.toSorted()).toEqual(components.toSorted());
  for (const slug of components) {
    await page.goto("components/");
    await page.getByTestId(`card-${slug}`).getByRole("link").click();
    const at = async (how: string) => {
      await expect(page, `${slug} ${how}`).toHaveURL(new RegExp(`${prefix}/components/${slug}/$`));
      await expect(
        page.getByRole("heading", { level: 1, name: namedLike(slug) }),
        `${slug} ${how}`,
      ).toBeVisible();
      await expect(
        page.getByTestId(`scoped-${slug}`).locator("*").first(),
        `${slug} ${how}`,
      ).toBeAttached();
    };
    await at("clicked");
    await page.reload();
    await at("reloaded");
    await page.goto(`components/${slug}/`);
    await at("loaded");
  }
}
