import { expect, test } from "@playwright/test";
import { kitIds, showKit } from "./support/kits.ts";

test("every kit has the same four pages in the menu", async ({ page }) => {
  for (const id of await kitIds(page)) {
    await showKit(page, id);
    const links = page.locator('nav[aria-label="Pages"] a');
    await expect(links, id).toHaveCount(4);
    expect(
      (await links.allTextContents()).map((text) => text.trim()),
      id,
    ).toEqual(["Workspace", "Components", "LLM context", "Agent"]);
  }
});

test("every kit's Integration menu lists its pages, each with a link to /integration/<page>", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await showKit(page, id);
    const links = page.locator('nav[aria-label="Интеграция"] a');
    await expect(links.first(), id).toBeVisible();
    const hrefs = await links.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("href")),
    );
    expect(hrefs.length, id).toBeGreaterThan(0);
    for (const href of hrefs) expect(href, id).toMatch(/^\/integration\/[a-z-]+\/$/);
    expect(new Set(hrefs).size, id).toBe(hrefs.length);
  }
});
