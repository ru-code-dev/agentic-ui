import { expect, type Locator, type Page } from "@playwright/test";
import { sidebarDemos } from "./kit-pages.ts";
import { showKit } from "./kits.ts";

/** Reads of the LLM context page the specs about it share. */

export const CARDS = "[data-testid^=context-card-]";

export async function openLlmContext(page: Page, id: string): Promise<void> {
  await showKit(page, id, "/llm-context");
  await expect(page.getByTestId("token-count").locator("span").first()).toHaveText(/^[\d,]+$/, {
    timeout: 30_000,
  });
}

export const tokens = async (page: Page) =>
  Number(
    (await page.getByTestId("token-count").locator("span").first().textContent())?.replace(
      /\D/g,
      "",
    ),
  );

export const selection = (page: Page) =>
  page.getByRole("complementary", { name: "Context selection" });
export const group = (page: Page, name: string) =>
  selection(page).getByRole("group", { name, exact: true });
export const expand = (card: Locator) =>
  card.getByRole("button", { expanded: false }).first().click();
export const copied = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

export async function copyAll(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Copy all" }).click();
  return copied(page);
}

export async function firstId(page: Page): Promise<string> {
  return String((await sidebarDemos(page, "Compositions")).ids[0]);
}
