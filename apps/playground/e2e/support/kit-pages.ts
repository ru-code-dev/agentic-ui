import { expect, type Page } from "@playwright/test";
import { editorMessages, expectSomeVisible, showKit, visibleTexts } from "./kits.ts";
import { previewFrame } from "../../../../scripts/e2e/workspace.ts";

/** Reads of the shared pages the kit specs have in common. */

export const catalogIdOf = (messages: unknown): string =>
  JSON.stringify(messages).match(/"catalogId":\s*"([^"]+)"/)?.[1] ?? "";

export async function sidebarDemos(page: Page, section: "Compositions" | "Components") {
  const region = page.getByRole("region", { name: section });
  const items = region.locator("[data-testid^=example-]");
  return {
    ids: (await items.evaluateAll((nodes) =>
      nodes.map((node) => (node.getAttribute("data-testid") ?? "").slice("example-".length)),
    )) as string[],
    count: Number((await region.locator("h2 span").textContent()) ?? "0"),
  };
}

/** The preview shows something of `messages`: one of their texts, or at least some element. */
export async function expectRendered(page: Page, messages: unknown): Promise<void> {
  const texts = visibleTexts(messages);
  if (texts.length > 0) await expectSomeVisible(previewFrame(page), texts);
  else
    await expect(
      previewFrame(page).getByTestId("preview-root").locator("*").first(),
    ).toBeAttached();
}

/** The first composition of the menu: the example the specs open when they need a valid text in the editor. */
export const firstComposition = async (page: Page): Promise<string> =>
  String((await sidebarDemos(page, "Compositions")).ids[0]);

/** The Workspace of kit `id` with its first composition picked (a fresh Workspace opens on an empty scratch buffer). */
export async function openWorkspaceOf(page: Page, id: string): Promise<void> {
  await showKit(page, id);
  await page.getByTestId(`example-${await firstComposition(page)}`).click();
  await expect(page.getByTestId("editor-status")).toHaveText("Valid");
  await expectRendered(page, await editorMessages(page));
}

/** The components of the Components page, in its order: each card's folder segment (`card-<slug>`) and its heading, the component's name. */
export async function componentCards(page: Page): Promise<{ slug: string; name: string }[]> {
  await page.goto("/components");
  const cards = page.locator("article[data-testid^=card-]");
  await expect(cards.first()).toBeVisible();
  return cards.evaluateAll((nodes) =>
    nodes.map((node) => ({
      slug: (node.getAttribute("data-testid") ?? "").slice("card-".length),
      name: node.querySelector("a h2")?.textContent?.trim() ?? "",
    })),
  );
}
