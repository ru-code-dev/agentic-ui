import { expect, type Page } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import { openPanel, previewFrame, dataModelEditor } from "../../../scripts/e2e/workspace.ts";
import { expectRendered } from "./support/kit-pages.ts";
import {
  buttonsWithEvents,
  editorMessages,
  expectSomeVisible,
  kitTest,
  visibleTexts,
} from "./support/kits.ts";
import {
  cityBinding,
  openFreshWorkspaceOf,
  setEditorText,
  textSurface,
  workspaceCatalog,
} from "./support/surfaces.ts";

/** The device frame, the preview and its errors run for EVERY kit (a kit's own components: its e2e). */

const PRESETS = [
  ["iPhone SE", 375, 667],
  ["iPhone 15", 393, 852],
  ["Pixel 7", 412, 915],
  ["iPad", 768, 1024],
  ["iPad landscape", 1024, 768],
  ["Laptop", 1280, 800],
  ["Desktop", 1440, 900],
] as const;

async function pickDevice(page: Page, option: RegExp): Promise<void> {
  await page.getByRole("combobox", { name: "Device" }).click();
  await page.getByRole("option", { name: option }).click();
}

kitTest(
  "[PG-06, PG-07, PR-03] the device iframe renders /preview with the kit's demo; every preset sets its size, Rotate twice restores it, Fill drops the frame",
  async (page, id) => {
    const console = watchConsole(page);
    await openFreshWorkspaceOf(page, id);
    await expect(page.getByTestId("device-frame")).toHaveAttribute("src", /\/preview\/$/);
    const messages = await editorMessages(page);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const viewport = page.getByTestId("device-viewport");
    await expect(viewport).toHaveAttribute("data-width", "393");
    for (const [label, width, height] of PRESETS) {
      await pickDevice(page, new RegExp(`^${label}\\s*${width}×${height}`));
      await expect(page.getByRole("combobox", { name: "Device" })).toContainText(label);
      await expect(viewport, id).toHaveAttribute("data-width", String(width));
      await expect(viewport).toHaveAttribute("data-height", String(height));
      await expect(page.getByTestId("device-size")).toHaveText(`${width}×${height}`);
    }
    await pickDevice(page, /^iPad\s*768×1024/);
    const rotate = page.getByRole("button", { name: "Rotate" });
    await rotate.click();
    await expect(viewport).toHaveAttribute("data-width", "1024");
    await expect(page.getByTestId("device-size")).toHaveText("1024×768");
    await expect(rotate).toHaveAttribute("aria-pressed", "true");
    const fitted = (await viewport.boundingBox())?.width ?? 0;
    await page.getByRole("button", { name: "Zoom to fit" }).click();
    await expect
      .poll(async () => (await viewport.boundingBox())?.width ?? 0, {
        message: id,
      })
      .toBeGreaterThan(fitted);
    await rotate.click();
    await expect(viewport).toHaveAttribute("data-width", "768");
    await expect(rotate).toHaveAttribute("aria-pressed", "false");
    await pickDevice(page, /^Fill/);
    await expect(viewport).toHaveCount(0);
    await expect(page.getByTestId("device-size")).toHaveText("Fill");
    await expectRendered(page, messages);
    console.expectClean();
  },
);

kitTest("[PG-15, PG-07, PR-03] rotation and zoom to fit survive a reload", async (page, id) => {
  await openFreshWorkspaceOf(page, id);
  const rotate = page.getByRole("button", { name: "Rotate" });
  const fit = page.getByRole("button", { name: "Zoom to fit" });
  await expect(fit).toHaveAttribute("aria-pressed", "true");
  await rotate.click();
  await fit.click();
  await expect(page.getByTestId("device-viewport"), id).toHaveAttribute("data-width", "852");
  await page.reload();
  await expect(page.getByTestId("device-viewport")).toHaveAttribute("data-width", "852");
  await expect(page.getByTestId("device-size")).toHaveText("852×393");
  await expect(rotate).toHaveAttribute("aria-pressed", "true");
  await expect(fit).toHaveAttribute("aria-pressed", "false");
});

kitTest(
  "[PG-08] an unknown component type shows a visible error in the preview and the Errors tab",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    await setEditorText(
      page,
      JSON.stringify(
        [
          { version: "v0.9", createSurface: { surfaceId: "bad", catalogId } },
          {
            version: "v0.9",
            updateComponents: {
              surfaceId: "bad",
              components: [{ id: "root", component: "Slider" }],
            },
          },
        ],
        null,
        2,
      ),
    );
    await openPanel(page, /Errors/);
    await expect(page.getByTestId("errors-panel"), id).toContainText(
      "Unknown component type 'Slider'",
    );
    await expect(page.getByTestId("errors-panel")).toContainText(
      "messages[1].updateComponents.components[0]",
    );
    await expect(page.getByTestId("errors-panel")).toContainText("Runtime");
    await expect(previewFrame(page).getByTestId("preview-error")).toHaveCount(0);
  },
);

kitTest(
  "[PG-08, PR-03] a createSurface with an unknown catalogId shows a visible error",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const [, update] = textSurface(await workspaceCatalog(page), "Чужой каталог");
    await setEditorText(
      page,
      JSON.stringify(
        [
          {
            version: "v0.9",
            createSurface: { surfaceId: "custom", catalogId: "urn:unknown" },
          },
          update,
        ],
        null,
        2,
      ),
    );
    await openPanel(page, /Errors/);
    await expect(page.getByTestId("errors-panel"), id).toContainText("urn:unknown");
    await expect(previewFrame(page).getByText("Чужой каталог")).toHaveCount(0);
  },
);

kitTest(
  "[PG-17, PR-03] the toolbar Re-render button renders the messages again from a clean state",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    await setEditorText(page, JSON.stringify(cityBinding(catalogId, "city", "Москва")));
    const frame = previewFrame(page);
    await expect(frame.getByText("Москва"), id).toBeVisible();
    await openPanel(page, /Data model/);
    const editor = await dataModelEditor(page);
    await editor.fill(JSON.stringify({ info: { city: "Казань" } }));
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(frame.getByText("Казань")).toBeVisible();
    await page.getByRole("button", { name: "Re-render" }).click();
    await expect(frame.getByText("Москва"), id).toBeVisible();
    await expect(frame.getByText("Казань")).toHaveCount(0);
    await expect(await dataModelEditor(page)).toHaveValue(/"city": "Москва"/);
  },
);

kitTest(
  "[PG-23, PG-24] open in new tab restores from the hash and stays synced over the channel",
  async (page, id, browser) => {
    const console = watchConsole(page);
    await openFreshWorkspaceOf(page, id);
    const demos = page
      .getByRole("region", { name: "Compositions" })
      .locator("[data-testid^=example-]");
    await demos.nth(1).click();
    const messages = await editorMessages(page);
    const texts = visibleTexts(messages);
    // ATOMIC-R17: an unedited demo opens by its own URL; the share link (the hash) carries edited content.
    await setEditorText(page, JSON.stringify(messages));
    await expect(page.getByTestId("editor-status")).toHaveText("Valid");
    const [tab] = await Promise.all([
      page.context().waitForEvent("page"),
      page.getByRole("button", { name: "Open in new tab" }).click(),
    ]);
    const tabConsole = watchConsole(tab);
    await expectSomeVisible(tab, texts);
    const restorableUrl = tab.url();
    expect(new URL(restorableUrl).pathname, id).toMatch(/\/preview\/$/);
    expect(new URL(restorableUrl).hash.length, id).toBeGreaterThan(1);

    await page.getByTestId("example-button").click();
    const [button] = buttonsWithEvents(await editorMessages(page));
    expect(button, `${id}: the Button demo has a button with an event`).toBeDefined();
    const shown = tab.getByRole("button", { name: button?.label ?? "" });
    await expect(shown).toBeVisible();
    await shown.click();
    await openPanel(page, /Events/);
    await expect(
      page.getByTestId("event-name").getByText(button?.event ?? "", { exact: true }),
    ).toBeVisible();

    // A separate browser context shares no BroadcastChannel with the app: only the hash drives it.
    const isolated = await browser.newContext();
    const restored = await isolated.newPage();
    await restored.goto(restorableUrl);
    await expectSomeVisible(restored, texts);
    await isolated.close();
    console.expectClean();
    tabConsole.expectClean();
  },
);
