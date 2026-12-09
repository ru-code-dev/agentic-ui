import { expect } from "@playwright/test";
import { checkComponentPages, checkMenuUrls, checkPreviewUrls } from "./support/urls.ts";
import { kitTest, showKit } from "./support/kits.ts";

// ATOMIC-R17 B2: one URL per left-menu item, full-screen preview and component page, exactly the file or folder name.

kitTest(
  "[ATOMIC-R17] every left-menu item has its own URL (/workspace/, /workspace/examples/<file>/, /workspace/components/<folder>/): a click sets it, a reload, Back/Forward and a direct load open the same item; / goes to /workspace/",
  async (page, id) => {
    await showKit(page, id, "/");
    await expect(page).toHaveURL(/\/workspace\/$/);
    await checkMenuUrls(page, "");
  },
  180_000,
);

kitTest(
  "[ATOMIC-R17] every demo's full-screen URL (/preview/examples/<file>/, /preview/components/<folder>/) draws that demo directly, and Open in new tab of the unedited demo opens it; an edited buffer keeps the encoded link",
  async (page, id) => {
    await showKit(page, id, "/workspace");
    await checkPreviewUrls(page, "", id);
    await page.locator(".cm-content").click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(
      JSON.stringify([{ version: "v0.9", createSurface: { surfaceId: "e", catalogId: "x" } }]),
    );
    const [opened] = await Promise.all([
      page.context().waitForEvent("page"),
      page.getByRole("button", { name: "Open in new tab" }).click(),
    ]);
    const url = new URL(opened.url());
    expect(url.pathname, `${id}: an edited buffer`).toBe("/preview/");
    expect(url.hash.length, `${id}: the content travels in the hash`).toBeGreaterThan(1);
    await opened.close();
  },
  180_000,
);

kitTest(
  "[ATOMIC-R17] every component page is /components/<folder>/: from its card, by reload and by direct load",
  async (page, id) => {
    await showKit(page, id, "/components");
    await checkComponentPages(page, "");
  },
  180_000,
);
