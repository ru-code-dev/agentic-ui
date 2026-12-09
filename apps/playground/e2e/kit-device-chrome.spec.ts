import { expect, type Page } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { previewFrame } from "../../../scripts/e2e/workspace.ts";
import { editorMessages, kitTest, openAgentOf, visibleTexts } from "./support/kits.ts";
import { openFreshWorkspaceOf } from "./support/surfaces.ts";

// The device frame draws a status area and a dynamic island (phones) or a browser bar (desktops): the page starts
// below all of it, as in a real browser, with nothing about devices in the kit's preview-page file.

const PRESETS = [
  "iPhone SE",
  "iPhone 15",
  "Pixel 7",
  "iPad 768",
  "iPad landscape",
  "Laptop",
  "Desktop",
];

const pick = async (page: Page, device: string) => {
  await page.getByRole("combobox", { name: "Device" }).click();
  await page.getByRole("option", { name: new RegExp(`^${device}`) }).click();
};

/** The lowest edge of what the frame draws over its screen (the island, the browser bar); 0 when it draws nothing. */
const chromeBottom = (page: Page) =>
  page
    .getByTestId("device-chrome")
    .evaluateAll((nodes) =>
      Math.max(0, ...nodes.map((node) => node.getBoundingClientRect().bottom)),
    );

const top = async (locator: ReturnType<Page["locator"]>) =>
  ((await locator.boundingBox()) as { y: number }).y;

kitTest(
  "[FX-03] in every device frame of the Workspace the page, and the first line of it, start below the island and the browser bar",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const [first] = visibleTexts(await editorMessages(page));
    expect(first, `${id}: the example has a text to find`).toBeDefined();
    for (const device of PRESETS) {
      await pick(page, device);
      await expect(page.getByTestId("device-size")).toContainText("×");
      const frame = await top(page.getByTestId("device-frame"));
      const covered = await chromeBottom(page);
      expect(covered > 0, `${id} ${device}: phones and desktops draw something`).toBe(
        !device.startsWith("iPad"),
      );
      expect(
        frame,
        `${id} ${device}: the page starts below what the frame draws`,
      ).toBeGreaterThanOrEqual(covered);
      const line = await top(
        previewFrame(page)
          .getByText(first as string)
          .first(),
      );
      expect(line, `${id} ${device}: its first line`).toBeGreaterThanOrEqual(covered);
    }
  },
);

kitTest(
  "[FX-03] in the Agent page's frame the form title starts below the island",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    const title = preview(page).getByText("Заявка на карту");
    await expect(title).toBeVisible();
    const covered = await chromeBottom(page);
    expect(covered, `${id}: the phone draws an island`).toBeGreaterThan(0);
    expect(await top(title), `${id}: the title is below it`).toBeGreaterThanOrEqual(covered);
  },
);
