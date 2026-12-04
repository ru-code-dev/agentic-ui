import { expect, test, type Locator, type Page } from "@playwright/test";
import { deployed } from "./support/deployed.ts";
import { kitIds } from "./support/kits.ts";

const navLink = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name });

/** Clicks `link` (the app navigates without a load), expects the folder URL `route/` with its slash, then reloads it. */
async function clickAndReload(page: Page, link: Locator, route: string) {
  await link.click();
  await expect(page, route).toHaveURL(new RegExp(`/${route}/$`));
  await page.reload();
  await expect(page, `${route} reloaded`).toHaveURL(new RegExp(`/${route}/$`));
  await expect(page.locator("aside[data-kit]")).toBeVisible();
}

test("[R2-STATIC] on a host that serves a folder without a redirect every route the app links to reloads from the folder: nothing outside it, no response of 400 or more", async ({
  browser,
}) => {
  await deployed(
    browser,
    "/atomic-a2ui/playground",
    async ({ page, host, urls, prefix }) => {
      await kitIds(page);
      await clickAndReload(page, navLink(page, "Components"), "components");
      const card = page.locator("[data-testid^=card-]").first();
      const demo = ((await card.getAttribute("data-testid")) ?? "").slice("card-".length);
      await clickAndReload(page, card.getByRole("link"), `components/${demo}`);
      await clickAndReload(page, navLink(page, "LLM context"), "llm-context");
      await clickAndReload(page, navLink(page, "Agent"), "agent");
      const integration = page.locator('nav[aria-label="Интеграция"] a').nth(1);
      const slug = ((await integration.getAttribute("href")) ?? "").split("/").at(-2);
      await clickAndReload(page, integration, `integration/${slug}`);
      const outside = urls.filter(
        (url) =>
          !/^(data|blob|about):/.test(url) && !new URL(url).pathname.startsWith(`${prefix}/`),
      );
      expect(outside).toEqual([]);
      const failed = host.requests.filter(
        ({ status, url }) => status >= 400 && !url.startsWith(`${prefix}/api/`),
      );
      expect(failed).toEqual([]);
    },
    { folders: "serve" },
  );
});
