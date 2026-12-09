import { expect, test } from "@playwright/test";
import { deployed, expectOnlyTheFolder } from "./support/deployed.ts";
import { kitIds, showKit } from "./support/kits.ts";
import { checkComponentPages, checkMenuUrls, checkPreviewUrls } from "./support/urls.ts";

// ATOMIC-R17 B2: the same URLs in the static build under a sub-path (one index.html per URL, nothing outside the folder).

test("[ATOMIC-R17, R2-STATIC] under a sub-path every left-menu URL, full-screen URL and component page loads from the folder: click, reload, Back/Forward, direct load; only files of the folder are asked for", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  await deployed(browser, "/atomic-a2ui/playground", async (deployment) => {
    const { page, prefix } = deployment;
    for (const id of await kitIds(page)) {
      await showKit(page, id, "");
      await expect(page).toHaveURL(new RegExp(`${prefix}/workspace/$`));
      await checkMenuUrls(page, prefix);
      await checkPreviewUrls(page, prefix, id);
      await checkComponentPages(page, prefix);
    }
    expectOnlyTheFolder(deployment);
  });
});
