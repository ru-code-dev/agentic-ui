import { expect } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import {
  openPanel,
  previewFrame,
  replaceEditorText,
  dataModelEditor,
} from "../../../scripts/e2e/workspace.ts";
import { buttonsWithEvents, editorMessages, kitTest, openAgentOf } from "./support/kits.ts";
import {
  cityBinding,
  openFreshWorkspaceOf,
  setEditorText,
  textSurface,
  workspaceCatalog,
} from "./support/surfaces.ts";

/** The workspace's bottom panels and persistence run for EVERY kit (a kit's mock rules: its own e2e; buffers and Catalog: kit-buffers.spec.ts). */

kitTest(
  "[PG-09] the Errors tab lists JSON, schema and preview console errors",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    await openPanel(page, /Errors/);
    await expect(page.getByText("No errors")).toBeVisible();
    await setEditorText(page, '[{"version": "v0.9",}]');
    await expect(page.getByTestId("error-row"), id).toContainText(["JSON"]);
    await expect(page.getByTestId("errors-panel")).toContainText("line 1, column 21");
    const [create, update] = textSurface(catalogId, "a");
    const broken = {
      ...update,
      updateComponents: {
        surfaceId: "custom",
        components: [{ id: "root", component: "NoSuchComponent" }],
      },
    };
    await replaceEditorText(page, JSON.stringify([create, broken], null, 2));
    await expect(page.getByTestId("errors-panel"), id).toContainText(
      "messages[1].updateComponents.components[0]",
    );
    await replaceEditorText(page, JSON.stringify(textSurface(catalogId, "Живой"), null, 2));
    await expect(previewFrame(page).getByText("Живой"), id).toBeVisible();
    await previewFrame(page)
      .locator("body")
      .evaluate(() => console.error("Сообщение из консоли превью"));
    await expect(page.getByTestId("errors-panel")).toContainText("Сообщение из консоли превью");
  },
);

kitTest(
  "[PG-11, PR-03] the Events tab logs an action with its time, kind and surface, and clears",
  async (page, id) => {
    const console = watchConsole(page);
    await openFreshWorkspaceOf(page, id);
    await page.getByTestId("example-button").click();
    const messages = await editorMessages(page);
    const [button] = buttonsWithEvents(messages);
    expect(button, `${id}: the Button demo has a button with an event`).toBeDefined();
    const surfaceId = (messages as { createSurface?: { surfaceId: string } }[]).flatMap(
      (message) => message.createSurface?.surfaceId ?? [],
    )[0];
    await previewFrame(page)
      .getByRole("button", { name: button?.label ?? "" })
      .click();
    await openPanel(page, /Events/);
    const row = page.getByTestId("event-row").filter({
      has: page.getByTestId("event-name").getByText(button?.event ?? "", { exact: true }),
    });
    await expect(row.first(), id).toContainText(/\d{2}:\d{2}:\d{2}/);
    await expect(row.first()).toContainText("action");
    await expect(row.first()).toContainText(surfaceId ?? "");
    await page.getByRole("button", { name: "Clear" }).click();
    await expect(page.getByText("No events yet")).toBeVisible();
    console.expectClean();
  },
);

kitTest(
  "[PG-15] the device persists over a reload; the buffers do not; Reset all restores the defaults and empties them",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    await setEditorText(page, JSON.stringify(textSurface(catalogId, "Не сохранится")));
    await page.getByRole("combobox", { name: "Device" }).click();
    await page.getByRole("option", { name: /Pixel 7/ }).click();
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Device" })).toContainText("Pixel 7");
    // ATOMIC-R17: the reload is at the demo's own URL, which shows the demo's original, not the edit.
    await expect(page.getByTestId("editor-status"), id).toHaveText("Valid");
    expect(JSON.stringify(await editorMessages(page)), id).not.toContain("Не сохранится");
    expect(await page.evaluate(() => localStorage.getItem("agentic-ui-playground"))).not.toContain(
      "Не сохранится",
    );
    await page.getByRole("button", { name: "Reset all" }).click();
    await expect(page.getByRole("combobox", { name: "Device" })).toContainText("iPhone 15");
    await expect(page.getByTestId("editor-status")).toHaveText("Empty");
  },
);

kitTest(
  "[PG-10, PR-03] the Data model tab has one block per surface, each opening its own editor",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    await setEditorText(
      page,
      JSON.stringify(
        [
          ...cityBinding(catalogId, "first", "Москва"),
          ...cityBinding(catalogId, "second", "Казань"),
        ],
        null,
        2,
      ),
    );
    await expect(previewFrame(page).getByText("Казань"), id).toBeVisible();
    await openPanel(page, /Data model/);
    const block = (surface: string) =>
      page.getByTestId("data-model-block").and(page.locator(`[data-surface-id="${surface}"]`));
    await expect(page.getByTestId("data-model-block"), id).toHaveCount(2);
    await expect(page.getByTestId("data-model-editor"), "closed by default").toHaveCount(0);
    await expect(await dataModelEditor(page, "first")).toHaveValue(/Москва/);
    await expect(await dataModelEditor(page, "second")).toHaveValue(/Казань/);
    await expect(block("first").getByTestId("data-model-editor")).toHaveValue(/Москва/);
  },
);

kitTest("[PG-10, PG-24] a data model edit applies back to the preview", async (page, id) => {
  await openFreshWorkspaceOf(page, id);
  const catalogId = await workspaceCatalog(page);
  await setEditorText(page, JSON.stringify(cityBinding(catalogId, "city", "Москва")));
  const frame = previewFrame(page);
  await expect(frame.getByText("Москва"), id).toBeVisible();
  await openPanel(page, /Data model/);
  const editor = await dataModelEditor(page);
  await expect(editor).toHaveValue(/"city": "Москва"/);
  await editor.fill(JSON.stringify({ info: { city: "Казань" } }));
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(frame.getByText("Казань"), id).toBeVisible();
  await expect(frame.getByText("Москва")).toHaveCount(0);
});

kitTest(
  "the bottom panel collapses to its tab strip and expands again: by its button, by a tab and by dragging",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const panel = page.getByTestId("bottom-panel");
    const height = async () => (await panel.boundingBox())?.height ?? 0;
    const open = await height();
    expect(open, id).toBeGreaterThan(100);
    await expect(page.getByRole("tabpanel", { name: /^Errors/ })).toBeVisible();
    await page.getByRole("button", { name: "Collapse panel" }).click();
    await expect(panel).toHaveAttribute("data-collapsed", "true");
    await expect.poll(height).toBeLessThanOrEqual(41);
    await expect(page.getByRole("tab", { name: /^Errors/ })).toBeVisible();
    await expect(page.getByRole("tabpanel", { name: /^Errors/ })).not.toBeVisible();
    await page.getByRole("button", { name: "Expand panel" }).click();
    await expect(panel).toHaveAttribute("data-collapsed", "false");
    await expect.poll(height).toBeGreaterThan(100);
    await page.getByRole("button", { name: "Collapse panel" }).click();
    await expect(panel).toHaveAttribute("data-collapsed", "true");
    await page.getByRole("tab", { name: /^Events/ }).click();
    await expect(panel).toHaveAttribute("data-collapsed", "false");
    await expect(page.getByRole("tabpanel", { name: /^Events/ })).toBeVisible();
    const handle = page.getByRole("separator").last();
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, 790, { steps: 10 });
    await page.mouse.up();
    await expect(panel).toHaveAttribute("data-collapsed", "true");
  },
);

kitTest(
  "the Agent page's bottom panel collapses to its tab strip and expands again, like the Workspace's: by its button and by a tab",
  async (page, id) => {
    await openAgentOf(page, id);
    const panel = page.getByTestId("agent-panels");
    const height = async () => (await panel.boundingBox())?.height ?? 0;
    expect(await height(), id).toBeGreaterThan(100);
    await expect(page.getByRole("tabpanel", { name: /^События/ })).toBeVisible();
    await page.getByRole("button", { name: "Collapse panel" }).click();
    await expect(panel).toHaveAttribute("data-collapsed", "true");
    await expect.poll(height, { message: id }).toBeLessThanOrEqual(41);
    for (const tab of [/^События/, /^Модель данных/, /^JSON/])
      await expect(page.getByRole("tab", { name: tab })).toBeVisible();
    await expect(page.getByRole("tabpanel", { name: /^События/ })).not.toBeVisible();
    await page.getByRole("button", { name: "Expand panel" }).click();
    await expect(panel).toHaveAttribute("data-collapsed", "false");
    await expect.poll(height, { message: id }).toBeGreaterThan(100);
    await expect(page.getByRole("tabpanel", { name: /^События/ })).toBeVisible();
    await page.getByRole("button", { name: "Collapse panel" }).click();
    await expect(panel).toHaveAttribute("data-collapsed", "true");
    await page.getByRole("tab", { name: /^Модель данных/ }).click();
    await expect(panel).toHaveAttribute("data-collapsed", "false");
    await expect(page.getByRole("tabpanel", { name: /^Модель данных/ })).toBeVisible();
  },
);
