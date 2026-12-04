import { expect, test } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import {
  catalogIdOf,
  expectRendered,
  firstComposition,
  openWorkspaceOf,
  sidebarDemos,
} from "./support/kit-pages.ts";
import {
  buttonsWithEvents,
  editorMessages,
  expectSomeVisible,
  kitIds,
  visibleTexts,
} from "./support/kits.ts";
import {
  openPanel,
  previewFrame,
  replaceEditorText,
  resetBuffer,
  dataModelEditor,
} from "../../../scripts/e2e/workspace.ts";

/**
 * The Workspace runs for EVERY kit of the playground's kit selector: what a kit shows comes from
 * its settings, so each check reads its expectations from the page and the kit's own demos, never
 * from a list of kits (kit-catalog-llm.spec.ts does the same for Components and LLM context).
 */

test("the first kit of the config is the one shown by default", async ({ page }) => {
  const ids = await kitIds(page);
  await expect(page.locator("aside[data-kit]")).toHaveAttribute("data-kit", ids[0]!);
});

test("Workspace, every kit: the preview shows the first composition and the device select changes the frame", async ({
  page,
}) => {
  const console = watchConsole(page);
  for (const id of await kitIds(page)) {
    await openWorkspaceOf(page, id);
    const viewport = page.getByTestId("device-viewport");
    await page.getByRole("combobox", { name: "Device" }).click();
    await page.getByRole("option", { name: /^iPad\s*768×1024/ }).click();
    await expect(viewport, id).toHaveAttribute("data-width", "768");
    await expect(page.getByTestId("device-size")).toHaveText("768×1024");
    const frame = await page.getByTestId("device-frame").elementHandle();
    const inner = await frame?.contentFrame();
    await expect.poll(() => inner?.evaluate(() => window.innerWidth), { message: id }).toBe(768);
    await page.getByRole("combobox", { name: "Device" }).click();
    await page.getByRole("option", { name: /^iPhone SE\s*375×667/ }).click();
    await expect(viewport, id).toHaveAttribute("data-width", "375");
    await expect.poll(() => inner?.evaluate(() => window.innerWidth), { message: id }).toBe(375);
  }
  console.expectClean();
});

test("Workspace, every kit: the example picker lists the kit's demos and loads each kind into the editor and the preview", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await openWorkspaceOf(page, id);
    const compositions = await sidebarDemos(page, "Compositions");
    const components = await sidebarDemos(page, "Components");
    expect(compositions.ids.length, id).toBeGreaterThan(1);
    expect(compositions.ids.length).toBe(compositions.count);
    expect(components.ids.length).toBe(components.count);
    for (const demo of [compositions.ids[1], components.ids[0]] as string[]) {
      const before = JSON.stringify(await editorMessages(page));
      await page.getByTestId(`example-${demo}`).click();
      await expect(page.getByTestId(`example-${demo}`)).toHaveAttribute("aria-current", "true");
      await expect(page.getByTestId("editor-status")).toHaveText("Valid");
      const messages = await editorMessages(page);
      expect(JSON.stringify(messages), `${id}/${demo}`).not.toBe(before);
      await expectRendered(page, messages);
    }
  }
});

test("Workspace, every kit: Errors lists the kit validator's error for an invalid payload and nothing for a valid one", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await openWorkspaceOf(page, id);
    await openPanel(page, /^Errors/);
    await expect(page.getByText("No errors")).toBeVisible();
    await expect(page.getByTestId("error-row")).toHaveCount(0);

    const valid = JSON.stringify(await editorMessages(page), null, 2);
    await replaceEditorText(
      page,
      valid.replace(/"component":\s*"[^"]+"/, '"component": "NoSuchComponent"'),
    );
    await expect(page.getByTestId("editor-status")).toContainText("Schema error");
    const row = page.getByTestId("error-row").first();
    await expect(row, id).toContainText("NoSuchComponent");
    await expect(row).toContainText("Schema");

    await replaceEditorText(page, '[{"version": "v0.9",}]');
    await expect(page.getByTestId("editor-status")).toContainText("Invalid JSON");
    const syntax = page.getByTestId("error-row").first();
    await expect(syntax).toContainText("JSON");
    await expect(syntax).toContainText("line 1");
    await expect(page.locator(".cm-lintRange-error").first()).toBeAttached();

    await resetBuffer(page, await firstComposition(page));
    await expect(page.getByTestId("editor-status")).toHaveText("Valid");
    await expect(page.getByTestId("error-row")).toHaveCount(0);
  }
});

test("Workspace, every kit: the bottom tabs show the kit's data model, events and catalog", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await openWorkspaceOf(page, id);
    // A surface without a data model reports it only when a component reads it, so the tab is judged on a demo
    // that sets one.
    for (const demo of (await sidebarDemos(page, "Compositions")).ids) {
      await page.getByTestId(`example-${demo}`).click();
      await expect(page.getByTestId(`example-${demo}`)).toHaveAttribute("aria-current", "true");
      if (JSON.stringify(await editorMessages(page)).includes("updateDataModel")) break;
    }
    const messages = await editorMessages(page);
    expect(JSON.stringify(messages), `${id}: a demo sets a data model`).toContain(
      "updateDataModel",
    );
    const catalogId = catalogIdOf(messages);
    expect(catalogId).not.toBe("");

    await openPanel(page, /^Data model/);
    await expect(await dataModelEditor(page)).toBeVisible();

    await openPanel(page, /^Catalog/);
    await expect(page.getByRole("tab", { name: /^Prompt/ })).toHaveCount(0);
    await expect(page.getByTestId("catalog-block").first()).toBeVisible();

    await page.getByTestId("example-Button").click();
    const [button] = buttonsWithEvents(await editorMessages(page));
    expect(button, `${id}: the Button demo has a button with an event`).toBeDefined();
    await previewFrame(page)
      .getByRole("button", { name: button?.label ?? "" })
      .click();
    await openPanel(page, /^Events/);
    await expect(
      page.getByTestId("event-name").getByText(button?.event ?? "", { exact: true }),
    ).toBeVisible();
    await page.getByTestId(`example-${(await sidebarDemos(page, "Compositions")).ids[0]}`).click();
  }
});

test("Workspace, every kit: the share link of the preview carries its kit and renders without the opener", async ({
  page,
  context,
  browser,
}) => {
  for (const id of await kitIds(page)) {
    await openWorkspaceOf(page, id);
    const texts = visibleTexts(await editorMessages(page));
    const [tab] = await Promise.all([
      context.waitForEvent("page"),
      page.getByRole("button", { name: "Open in new tab" }).click(),
    ]);
    expect(new URL(tab.url()).searchParams.get("kit")).toBe(id);
    await expectSomeVisible(tab, texts);
    await tab.close();

    const isolated = await browser.newContext();
    const restored = await isolated.newPage();
    await restored.goto(tab.url());
    await expectSomeVisible(restored, texts);
    await isolated.close();
  }
});

test("[PG-01, PR-03] a sidebar entry shows its name and description", async ({ page }) => {
  const [id] = await kitIds(page);
  await openWorkspaceOf(page, id!);
  const entry = page.getByTestId("example-01-client-card");
  await expect(entry).toContainText("Карточка клиента");
  await expect(entry.getByText("Профиль клиента с действиями")).toBeVisible();
});
