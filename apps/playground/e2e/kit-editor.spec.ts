import { expect } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import {
  editorText,
  openPanel,
  previewFrame,
  resetBuffer,
  selectExample,
} from "../../../scripts/e2e/workspace.ts";
import { expectRendered, firstComposition, sidebarDemos } from "./support/kit-pages.ts";
import { editorMessages, kitTest } from "./support/kits.ts";
import {
  openFreshWorkspaceOf,
  setEditorText,
  textSurface,
  workspaceCatalog,
} from "./support/surfaces.ts";

/** The workspace editor and its sidebar run for EVERY kit; the surfaces a test writes use the kit's own catalog. */

const componentsOf = (messages: unknown): { component: string }[] =>
  (messages as { updateComponents?: { components: { component: string }[] } }[]).flatMap(
    (message) => message.updateComponents?.components ?? [],
  );

const surfaceIdsOf = (messages: unknown): string[] =>
  (messages as { createSurface?: { surfaceId: string } }[]).flatMap(
    (message) => message.createSurface?.surfaceId ?? [],
  );

kitTest(
  "[PG-01, PG-02] the sidebar lists every demo with its name and description; the first, a middle and the last of each kind load into the editor and the preview",
  async (page, id) => {
    const console = watchConsole(page);
    await openFreshWorkspaceOf(page, id);
    for (const section of ["Compositions", "Components"] as const) {
      const { ids } = await sidebarDemos(page, section);
      const entries = page.getByRole("region", { name: section }).getByRole("button");
      await expect(entries, `${id} ${section}`).toHaveCount(ids.length);
      for (const demo of new Set([ids[0], ids[Math.floor(ids.length / 2)], ids.at(-1)])) {
        const entry = page.getByTestId(`example-${demo}`);
        await expect(entry.locator("span").nth(0), `${id}/${demo}: name`).not.toBeEmpty();
        await expect(entry.locator("span").nth(1), `${id}/${demo}: description`).not.toBeEmpty();
        await selectExample(page, String(demo));
        await expect(page.getByTestId("editor-status")).toHaveText("Valid");
        const messages = await editorMessages(page);
        const [surfaceId] = surfaceIdsOf(messages);
        expect(await editorText(page), `${id}/${demo}`).toContain(`"surfaceId": "${surfaceId}"`);
        await expectRendered(page, messages);
      }
    }
    console.expectClean();
  },
);

kitTest("[PG-03] lint with line/column, format, copy and reset", async (page, id) => {
  await openFreshWorkspaceOf(page, id);
  const catalogId = await workspaceCatalog(page);
  await setEditorText(page, '[\n  {"version": "v0.9",\n  "createSurface": }\n]');
  await expect(page.getByTestId("editor-status"), id).toHaveText("Invalid JSON · line 3");
  await expect(page.locator(".cm-lintRange-error")).toBeVisible();
  await resetBuffer(page, await firstComposition(page));
  await expect(page.getByTestId("editor-status")).toHaveText("Valid");
  const compact = JSON.stringify(textSurface(catalogId, "Сжатый JSON"));
  await setEditorText(page, compact);
  await page.getByRole("button", { name: "Format" }).click();
  expect((await editorText(page)).length, id).toBeGreaterThan(compact.length);
  await page.getByRole("button", { name: "Copy JSON" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    '"text": "Сжатый JSON"',
  );
});

kitTest(
  "[PG-04] accepts a message array, JSONL, a single message and an example file",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    const [create, update] = textSurface(catalogId, "Формат");
    const frame = previewFrame(page);
    await setEditorText(page, `${JSON.stringify(create)}\n${JSON.stringify(update)}`);
    await expect(frame.getByText("Формат"), id).toBeVisible();
    await setEditorText(
      page,
      JSON.stringify({
        name: "Пример",
        description: "Файл",
        messages: textSurface(catalogId, "Из файла примера"),
      }),
    );
    await expect(frame.getByText("Из файла примера"), id).toBeVisible();
    await setEditorText(page, JSON.stringify(textSurface(catalogId, "Массив")));
    await expect(frame.getByText("Массив"), id).toBeVisible();
    await setEditorText(page, JSON.stringify(create));
    await expect(page.getByTestId("editor-status")).toHaveText("Valid");
    await expect(frame.getByText("Массив")).toHaveCount(0);
  },
);

kitTest(
  "[PG-05] the last valid render stays visible while the JSON is invalid",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    await setEditorText(page, JSON.stringify(textSurface(catalogId, "Живой рендер")));
    await expect(previewFrame(page).getByText("Живой рендер"), id).toBeVisible();
    await page.keyboard.insertText("{");
    await expect(page.getByTestId("stale-preview")).toHaveText("Showing last valid render");
    await expect(previewFrame(page).getByText("Живой рендер")).toBeVisible();
  },
);

kitTest(
  "[FX-09] the badge, the frame and the Errors panel describe the same render: broken JSON after a schema-invalid text goes back to the last valid text, or to nothing, with no runtime error of the invalid text",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    await setEditorText(page, JSON.stringify(textSurface(catalogId, "Живой рендер")));
    await expect(previewFrame(page).getByText("Живой рендер"), id).toBeVisible();
    const [create, update] = textSurface(catalogId, "x") as [
      object,
      { updateComponents: { components: { text: unknown }[] } },
    ];
    update.updateComponents.components[0]!.text = 123;
    await setEditorText(page, JSON.stringify([create, update]));
    await openPanel(page, /^Errors/);
    await expect(
      page.getByTestId("errors-panel"),
      `${id}: the invalid text renders with its error`,
    ).toContainText("Runtime");
    await setEditorText(page, "[{");
    await expect(page.getByTestId("stale-preview")).toHaveText("Showing last valid render");
    await expect(
      previewFrame(page).getByText("Живой рендер"),
      `${id}: the last valid text`,
    ).toBeVisible();
    await expect(page.getByTestId("error-row"), `${id}: the JSON error alone`).toHaveCount(1);
    await expect(page.getByTestId("errors-panel")).not.toContainText("Runtime");

    await setEditorText(page, JSON.stringify([create, update]));
    await expect(page.getByTestId("editor-status")).toContainText("Schema error");
    await page.getByRole("link", { name: "Workspace" }).click();
    await page.getByTestId(`example-${await firstComposition(page)}`).click();
    await expect(
      page.getByTestId("editor-status"),
      `${id}: the buffer keeps its text while another is open`,
    ).toContainText("Schema error");
    await page.getByRole("link", { name: "Workspace" }).click();
    await setEditorText(page, "[{");
    await expect(page.getByTestId("stale-preview"), `${id}: never valid`).toHaveText(
      "Nothing to render yet",
    );
    await expect(page.getByText("The JSON does not parse")).toBeVisible();
    await expect(page.getByTestId("error-row"), `${id}: the JSON error alone`).toHaveCount(1);
  },
);

kitTest(
  "[PG-05] a buffer that never held valid JSON explains why nothing renders, and another buffer leaves it as it was",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const first = await editorMessages(page);
    await page.getByRole("link", { name: "Workspace" }).click();
    await expect(page.getByTestId("editor-status"), id).toHaveText("Empty");
    await expect(page.getByTestId("stale-preview"), `${id}: empty is not a warning`).toHaveCount(0);
    await expect(page.getByText("Nothing to render yet", { exact: true }).last()).toBeVisible();
    await expect(page.getByTestId("error-row")).toHaveCount(0);
    await setEditorText(page, "[{");
    await expect(page.getByTestId("editor-status")).toContainText("Invalid JSON");
    await expect(page.getByTestId("stale-preview"), id).toHaveText("Nothing to render yet");
    await expect(page.getByText("The JSON does not parse")).toBeVisible();
    await page.getByTestId(`example-${await firstComposition(page)}`).click();
    await expectRendered(page, first);
    await expect(page.getByText("The JSON does not parse")).toBeHidden();
    await page.getByRole("link", { name: "Workspace" }).click();
    await expect(page.getByTestId("editor-status")).toContainText("Invalid JSON");
  },
);

kitTest("[PG-17] Ctrl/Cmd+S formats the editor content", async (page, id) => {
  await openFreshWorkspaceOf(page, id);
  const catalogId = await workspaceCatalog(page);
  const compact = JSON.stringify(textSurface(catalogId, "Формат по клавише"));
  await setEditorText(page, compact);
  await page.keyboard.press("ControlOrMeta+s");
  const formatted = await editorText(page);
  expect(formatted, id).toContain('  {    "version": "v0.9"');
  expect(JSON.parse(formatted)).toEqual(JSON.parse(compact));
});

kitTest("[PG-03, PR-03] the JSON editor colours syntax tokens", async (page, id) => {
  await openFreshWorkspaceOf(page, id);
  const colours = await page
    .locator(".cm-content .cm-line span")
    .evaluateAll((spans) => [...new Set(spans.map((span) => getComputedStyle(span).color))]);
  expect(colours.length, id).toBeGreaterThanOrEqual(3);
});

kitTest(
  "[PG-21, PR-03] the JSX view shows the catalog's components with their schema props, follows editor edits and is read-only",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    const first = await editorMessages(page);
    await page.getByRole("tab", { name: "JSX" }).click();
    const jsx = page.getByTestId("jsx-view");
    const [root] = componentsOf(first);
    await expect(jsx, id).toContainText(`<${root?.component}`);
    await setEditorText(page, JSON.stringify(textSurface(catalogId, "Текст для JSX")));
    await page.getByRole("tab", { name: "JSX" }).click();
    await expect(jsx).toContainText("<Text>Текст для JSX</Text>");
    await expect(jsx).not.toContainText(`<${root?.component}`);
    const before = await jsx.textContent();
    await jsx.click();
    await page.keyboard.type("набранный текст");
    await page.keyboard.press("Backspace");
    expect(await jsx.textContent()).toBe(before);
    await expect(jsx.locator("[contenteditable=true], textarea, input")).toHaveCount(0);
  },
);
