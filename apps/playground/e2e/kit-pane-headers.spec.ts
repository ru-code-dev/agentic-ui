import { expect, type Page } from "@playwright/test";
import { previewFrame } from "../../../scripts/e2e/workspace.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";
import { openFreshWorkspaceOf, setEditorText } from "./support/surfaces.ts";

// P-01..P-03: what a pane header holds never slides under its actions; at the narrowest supported width it
// truncates, with the ellipsis, before the actions lose any room.

const WIDTHS = [1024, 1440];

/** Each header of the page: the parts of its content row that stick out of the row or run under the actions. */
const misplaced = (page: Page) =>
  page.getByTestId("pane-header").evaluateAll((headers) =>
    headers.flatMap((header) => {
      const content = header.querySelector("[data-testid=pane-header-content]");
      const actions = header.querySelector("[data-testid=pane-header-actions]");
      if (content === null) return ["no content row"];
      const row = content.getBoundingClientRect();
      const limit = actions?.getBoundingClientRect().left ?? row.right;
      return [...content.querySelectorAll("*")].flatMap((part) => {
        const box = part.getBoundingClientRect();
        const label = `${header.parentElement?.getAttribute("data-testid") ?? "pane"}: ${part.textContent?.trim().slice(0, 30)}`;
        return box.width > 0 && (box.right > row.right + 0.5 || box.right > limit + 0.5)
          ? [
              `${label} ends at ${Math.round(box.right)}, limit ${Math.round(Math.min(row.right, limit))}`,
            ]
          : [];
      });
    }),
  );

const expectFitting = async (page: Page, message: string) => {
  await expect(page.getByTestId("pane-header").first()).toBeVisible();
  await expect.poll(() => misplaced(page), { message }).toEqual([]);
};

const notTruncated = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((badge) => {
    const label = badge.querySelector(".truncate") ?? badge;
    return label.scrollWidth <= label.clientWidth;
  });

kitTest(
  "[FX-01] Workspace headers: the editor toolbar and the preview header with both badges fit at 1024 and 1440",
  async (page, id) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await openFreshWorkspaceOf(page, id);
      await expectFitting(page, `${id} ${width}: Valid`);
      expect(await notTruncated(page, "editor-status"), `${id} ${width}: Valid is whole`).toBe(
        true,
      );
      await previewFrame(page)
        .locator("body")
        .evaluate(() => console.error("boom"));
      await expect(page.getByText("1 preview error")).toBeVisible();
      await setEditorText(page, "[{");
      await expect(page.getByTestId("stale-preview")).toHaveText("Showing last valid render");
      await expectFitting(page, `${id} ${width}: both badges`);
      await expect(page.getByTestId("stale-preview")).toBeVisible();
    }
  },
);

kitTest(
  "[FX-01] Agent headers (chat with the model select, preview with the device select) fit at 1024 and 1440",
  async (page, id) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await openAgentOf(page, id);
      await expectFitting(page, `${id} ${width}: agent`);
      const select = page.getByRole("combobox", { name: "Модель" });
      await expect(select, `${id} ${width}: the model select is on screen`).toBeVisible();
      const box = (await select.boundingBox()) as { x: number; width: number };
      const chats = (await page.getByRole("button", { name: /^Чаты/ }).boundingBox()) as {
        x: number;
      };
      expect(
        box.x + box.width,
        `${id} ${width}: the select ends before «Чаты»`,
      ).toBeLessThanOrEqual(chats.x);
    }
  },
);
