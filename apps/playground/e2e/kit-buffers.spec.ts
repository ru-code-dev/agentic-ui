import { expect, type Page } from "@playwright/test";
import {
  bufferItem,
  editorText,
  openBlock,
  openPanel,
  previewFrame,
  resetBuffer,
} from "../../../scripts/e2e/workspace.ts";
import { expectRendered, firstComposition, sidebarDemos } from "./support/kit-pages.ts";
import { buttonsWithEvents, editorMessages, kitTest, showKit } from "./support/kits.ts";
import { setEditorText, textSurface } from "./support/surfaces.ts";

/** The Workspace's buffers and its Catalog tab run for EVERY kit: the demos and the catalog come from the kit itself. */

const SCRATCH = "scratch";
const workspaceLink = (page: Page) => page.getByRole("link", { name: "Workspace" });
const pick = (page: Page, id: string) => page.getByTestId(`example-${id}`).click();
const dot = (page: Page, id: string) => bufferItem(page, id).getByRole("img", { name: "Edited" });
const status = (page: Page) => page.getByTestId("editor-status");

const catalogIdOf = (messages: unknown): string =>
  (messages as { createSurface?: { catalogId?: string } }[]).find(
    (message) => message.createSurface !== undefined,
  )?.createSurface?.catalogId ?? "";

const usedTypes = (messages: unknown): string[] => [
  ...new Set(
    (messages as { updateComponents?: { components: { component: string }[] } }[]).flatMap(
      (message) => message.updateComponents?.components.map((entry) => entry.component) ?? [],
    ),
  ),
];

kitTest(
  "[PG-01, PG-15] Workspace opens an empty scratch buffer that keeps what is typed; each example has its own buffer with its own edits, dot and reset; F5 empties them all",
  async (page, id) => {
    await showKit(page, id);
    await expect(status(page), `${id}: a fresh Workspace is empty`).toHaveText("Empty");
    expect(await editorText(page)).toBe("");
    await expect(workspaceLink(page)).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("img", { name: "Edited" })).toHaveCount(0);

    const [one, two] = (await sidebarDemos(page, "Compositions")).ids as [string, string];
    await pick(page, one);
    const originalOne = await editorMessages(page);
    await pick(page, two);
    const originalTwo = await editorMessages(page);
    await expect(page.getByTestId(`example-${two}`)).toHaveAttribute("aria-current", "page");
    await expect(workspaceLink(page)).not.toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("img", { name: "Edited" }), "picking edits nothing").toHaveCount(0);
    const catalogId = catalogIdOf(originalOne);

    await workspaceLink(page).click();
    await expect(status(page), `${id}: the menu item opens the scratch buffer`).toHaveText("Empty");
    await setEditorText(page, JSON.stringify(textSurface(catalogId, "Черновик")));
    await expect(previewFrame(page).getByText("Черновик"), id).toBeVisible();
    await expect(dot(page, SCRATCH)).toBeVisible();

    await pick(page, one);
    await expectRendered(page, originalOne);
    await expect(previewFrame(page).getByText("Черновик")).toHaveCount(0);
    await setEditorText(page, JSON.stringify(textSurface(catalogId, "Правка первого")));
    await expect(previewFrame(page).getByText("Правка первого")).toBeVisible();
    await expect(dot(page, one)).toBeVisible();
    await expect(dot(page, two)).toHaveCount(0);

    await pick(page, two);
    expect(await editorMessages(page), `${id}: the other example is untouched`).toEqual(
      originalTwo,
    );
    await expectRendered(page, originalTwo);
    await expect(previewFrame(page).getByText("Правка первого")).toHaveCount(0);

    await pick(page, one);
    expect(JSON.stringify(await editorMessages(page)), `${id}: edits stay`).toContain(
      "Правка первого",
    );
    await expect(previewFrame(page).getByText("Правка первого")).toBeVisible();
    await workspaceLink(page).click();
    expect(JSON.stringify(await editorMessages(page))).toContain("Черновик");

    await resetBuffer(page, one);
    await expect(dot(page, one), "reset removes the dot").toHaveCount(0);
    await pick(page, one);
    expect(await editorMessages(page), `${id}: reset restores the original`).toEqual(originalOne);
    await workspaceLink(page).click();
    await resetBuffer(page, SCRATCH);
    await expect(status(page)).toHaveText("Empty");
    await setEditorText(page, JSON.stringify(textSurface(catalogId, "Не должно пережить F5")));

    await page.reload();
    await expect(status(page), `${id}: F5 empties the scratch buffer`).toHaveText("Empty");
    await expect(page.getByRole("img", { name: "Edited" })).toHaveCount(0);
    expect(
      await page.evaluate(() => localStorage.getItem("agentic-ui-playground") ?? ""),
      `${id}: no editor text in localStorage`,
    ).not.toContain("Не должно пережить F5");
    await pick(page, one);
    expect(await editorMessages(page), `${id}: F5 reset every example`).toEqual(originalOne);
  },
);

kitTest(
  "[PG-09, PG-11, PG-15] the Errors and Events tabs follow the active buffer: another buffer never shows the previous one's errors or events",
  async (page, id) => {
    await showKit(page, id);
    await setEditorText(page, "[{");
    await openPanel(page, /^Errors/);
    await expect(page.getByTestId("error-row"), id).toHaveCount(1);
    await pick(page, await firstComposition(page));
    await expect(status(page)).toHaveText("Valid");
    await expect(page.getByTestId("error-row"), `${id}: the error stayed behind`).toHaveCount(0);
    await workspaceLink(page).click();
    await expect(page.getByTestId("error-row"), `${id}: it is back with its buffer`).toHaveCount(1);

    await pick(page, "button");
    const [button] = buttonsWithEvents(await editorMessages(page));
    expect(button, `${id}: the Button demo has a button with an event`).toBeDefined();
    await previewFrame(page)
      .getByRole("button", { name: button?.label ?? "" })
      .click();
    await openPanel(page, /^Events/);
    await expect(page.getByTestId("event-row").first()).toBeVisible();
    await pick(page, await firstComposition(page));
    await expect(page.getByText("No events yet"), `${id}: events belong to a buffer`).toBeVisible();
  },
);

kitTest(
  "[PG-13] the Catalog tab lists only the components of the active buffer, once each, in order of first use, collapsed; each opens to its schema and copies it; Copy used and Copy full catalog copy the right JSON; there is no Prompt tab",
  async (page, id) => {
    await showKit(page, id);
    await openPanel(page, /^Catalog/);
    await expect(page.getByRole("tab", { name: /^Prompt/ }), id).toHaveCount(0);
    await expect(
      page.getByText("No components used"),
      `${id}: an empty buffer uses none`,
    ).toBeVisible();

    await pick(page, await firstComposition(page));
    const messages = await editorMessages(page);
    const expected = usedTypes(messages);
    expect(expected.length, `${id}: the first composition uses components`).toBeGreaterThan(0);
    const blocks = page.getByTestId("catalog-block");
    const names = () =>
      blocks.evaluateAll((nodes) =>
        nodes.map((node) => node.querySelector("button")?.textContent?.trim() ?? ""),
      );
    await expect(blocks).toHaveCount(expected.length);
    await expect
      .poll(names, { message: `${id}: once each, in order of first use` })
      .toEqual(expected);
    await expect(
      page.locator("[data-testid=catalog-block] button[aria-expanded=true]"),
    ).toHaveCount(0);
    await expect(blocks.first().getByTestId("highlighted-code")).toHaveCount(0);

    await page.getByRole("button", { name: "Copy full catalog" }).click();
    const full = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
      catalogId: string;
      components: Record<string, unknown>;
    };
    expect(full.catalogId).toBe(catalogIdOf(messages));
    expect(Object.keys(full.components).length).toBeGreaterThanOrEqual(expected.length);
    await page.getByRole("button", { name: "Copy used" }).click();
    expect(
      JSON.parse(await page.evaluate(() => navigator.clipboard.readText())),
      `${id}: Copy used`,
    ).toEqual(Object.fromEntries(expected.map((name) => [name, full.components[name]])));

    const [first] = expected as [string];
    const block = await openBlock(blocks.first());
    await expect(block.getByTestId("highlighted-code")).toContainText(`"const": "${first}"`);
    await block.getByRole("button", { name: `Copy ${first} schema` }).click();
    expect(
      JSON.parse(await page.evaluate(() => navigator.clipboard.readText())),
      `${id}: the block's copy button`,
    ).toEqual(full.components[first]);

    const [create, update] = textSurface(catalogIdOf(messages), "a") as [
      object,
      { updateComponents: { components: object[] } },
    ];
    update.updateComponents.components.push(
      { id: "ghost", component: "NoSuchComponent" },
      { id: "again", component: "Text", text: "b" },
    );
    await setEditorText(page, JSON.stringify([create, update]));
    await expect(blocks, `${id}: live; unknown types and repeats are not listed`).toHaveCount(1);
    await expect.poll(names).toEqual(["Text"]);

    await pick(page, (await sidebarDemos(page, "Components")).ids.at(-1) ?? "");
    await expect(blocks.first(), `${id}: follows the other buffer`).toBeVisible();
    await expect.poll(names).not.toEqual(["Text"]);
    await workspaceLink(page).click();
    await expect(blocks, `${id}: back to the scratch buffer`).toHaveCount(0);
    await expect(page.getByText("No components used")).toBeVisible();
    const firstId = await firstComposition(page);
    await pick(page, firstId);
    await expect
      .poll(names, { message: `${id}: the first buffer keeps its edit` })
      .toEqual(["Text"]);
    await resetBuffer(page, firstId);
    await expect
      .poll(names, { message: `${id}: reset brings the original list back` })
      .toEqual(expected);
    await expectRendered(page, messages);
  },
);

kitTest(
  "[PG-15, PG-20] Open in Workspace on a component page opens that demo's own buffer, with the edits it already has",
  async (page, id) => {
    await showKit(page, id);
    const [name] = (await sidebarDemos(page, "Components")).ids as [string];
    await page
      .getByRole("navigation", { name: "Pages" })
      .getByRole("link", { name: "Components" })
      .click();
    await page.getByTestId(`card-${name}`).getByRole("link").click();
    await page.getByRole("button", { name: "Open in Workspace" }).click();
    await expect(page, id).toHaveURL(new RegExp(`/workspace/components/${name}/$`));
    await expect(page.getByTestId(`example-${name}`)).toHaveAttribute("aria-current", "page");
    await expect(status(page)).toHaveText("Valid");
    const original = await editorMessages(page);
    await setEditorText(
      page,
      JSON.stringify(textSurface(catalogIdOf(original), "Правка компонента")),
    );
    await page
      .getByRole("navigation", { name: "Pages" })
      .getByRole("link", { name: "Components" })
      .click();
    await page.getByTestId(`card-${name}`).getByRole("link").click();
    await page.getByRole("button", { name: "Open in Workspace" }).click();
    expect(JSON.stringify(await editorMessages(page)), `${id}: its edits`).toContain(
      "Правка компонента",
    );
    await resetBuffer(page, name);
    expect(await editorMessages(page)).toEqual(original);
  },
);
