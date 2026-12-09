import { expect } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import { replaceEditorText } from "../../../scripts/e2e/workspace.ts";
import { sidebarDemos } from "./support/kit-pages.ts";
import { kitTest, showKit, visibleTexts } from "./support/kits.ts";
import { namedLike } from "./support/names.ts";

/** The catalog page, each component's page and its source tabs run for EVERY kit (a kit's own tab contents: its e2e). */

kitTest(
  "[PG-20, PG-22, PR-03] each card opens its component page; every source tab copies its own highlighted code; the breadcrumb leads back",
  async (page, id) => {
    const console = watchConsole(page);
    await showKit(page, id, "/components");
    const { ids } = await sidebarDemos(page, "Components");
    const name = String(ids[0]);
    await page.getByTestId(`card-${name}`).getByRole("link").click();
    await expect(page, id).toHaveURL(new RegExp(`/components/${name}/$`));
    await expect(page.getByRole("heading", { level: 1, name: namedLike(name) })).toBeVisible();

    const tabs = (await page.getByRole("tab").allTextContents()).map((tab) => tab.trim());
    expect(tabs.length, `${id}: source tabs`).toBeGreaterThan(2);
    await expect(
      page.getByTestId("snippet-editor"),
      `${id}: the JSON tab is an editor`,
    ).toBeVisible();
    const copied = new Set<string>();
    for (const tab of tabs.filter((tab) => tab !== "JSON")) {
      await page.getByRole("tab", { name: tab, exact: true }).click();
      const panel = page.getByRole("tabpanel", { name: tab, exact: true });
      const code = panel.getByTestId("highlighted-code");
      // The panel names the component in its title (a file path, in the folder's form) or its code.
      await expect(panel, `${id}/${tab}`).toContainText(namedLike(name));
      expect((await code.textContent())?.trim(), `${id}/${tab}: code`).not.toBe("");
      const colours = await code
        .locator("span[style*='color']")
        .evaluateAll((spans) => [...new Set(spans.map((span) => getComputedStyle(span).color))]);
      expect(colours.length, `${id}/${tab}: highlighted`).toBeGreaterThanOrEqual(3);
      await panel.getByRole("button", { name: "Copy", exact: true }).click();
      const text = await page.evaluate(() => navigator.clipboard.readText());
      expect(text.trim(), `${id}/${tab}`).toBe((await code.textContent())?.trim());
      copied.add(text);
    }
    expect(copied.size, `${id}: every source tab has its own code`).toBe(tabs.length - 1);

    await page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Components" })
      .click();
    await expect(page).toHaveURL(/\/components\/$/);
    await expect(page.locator("article[data-testid^=card-]")).toHaveCount(ids.length);
    console.expectClean();
  },
);

kitTest(
  "[P8-components-smoke, PR-02] every component page of the kit renders its demo and props with zero console errors",
  async (page, id) => {
    await showKit(page, id, "/components");
    const { ids } = await sidebarDemos(page, "Components");
    await expect(page.locator("article[data-testid^=card-]"), id).toHaveCount(ids.length);
    for (const name of ids) {
      const console = watchConsole(page);
      await page.goto(`/components/${name}`);
      await expect(
        page.getByRole("heading", { level: 1, name: namedLike(name) }),
        `${id}/${name}`,
      ).toBeVisible();
      await expect(page.getByTestId(`scoped-${name}`).locator("*").first()).toBeAttached();
      await expect(page.getByTestId("props-table").locator("tbody tr").first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      console.expectClean();
    }
  },
);

kitTest(
  "every component page shows the schema's props (Prop / Type / Description) and the kit's React and Contract sources",
  async (page, id) => {
    await showKit(page, id, "/components");
    const [name] = (await sidebarDemos(page, "Components")).ids;
    await page.goto(`/components/${name}`);
    await expect(page.getByTestId("props-table").locator("thead th"), id).toHaveText([
      "Prop",
      "Type",
      "Description",
    ]);
    const code = (tab: string) =>
      page.getByRole("tabpanel", { name: tab }).getByTestId("highlighted-code");
    for (const tab of ["React", "Contract", "JSON Schema"]) {
      await page.getByRole("tab", { name: tab }).click();
      await expect(
        page.getByRole("tabpanel", { name: tab }),
        `${id}/${name}: ${tab}`,
      ).toContainText(namedLike(String(name)));
      await expect(code(tab).locator("span[style*='color']").first()).toBeVisible();
    }
    await page.getByRole("tab", { name: "React" }).click();
    await expect(code("React")).toContainText("import");
  },
);

kitTest(
  "every component page: the JSON tab is an editor; a valid edit re-renders the preview, a broken one is named inline and the last good preview stays",
  async (page, id) => {
    await showKit(page, id, "/components");
    const status = page.getByTestId("snippet-status");
    const editorJson = async () => {
      await page.locator(".cm-content").click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.press("ControlOrMeta+c");
      return JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as unknown;
    };
    let name = "";
    let messages: unknown;
    let text: string | undefined;
    for (name of (await sidebarDemos(page, "Components")).ids) {
      await page.goto(`/components/${name}`);
      await expect(status, id).toHaveText("Valid");
      messages = await editorJson();
      [text] = visibleTexts(messages);
      if (text !== undefined) break;
    }
    expect(text, `${id}: a component demo with a visible text to edit`).toBeDefined();
    const preview = page.getByTestId(`scoped-${name}`);
    await expect(preview.getByText(text ?? "").first()).toBeVisible();
    const edited = JSON.parse(
      JSON.stringify(messages).replaceAll(JSON.stringify(text), JSON.stringify("Правка JSON")),
    ) as unknown;
    await replaceEditorText(page, JSON.stringify(edited, null, 2));
    await expect(preview.getByText("Правка JSON").first(), id).toBeVisible();
    await expect(status).toHaveText("Valid");
    await page.keyboard.insertText("{");
    await expect(status).toContainText("Invalid JSON · line");
    await expect(preview.getByText("Правка JSON").first()).toBeVisible();
    await replaceEditorText(
      page,
      JSON.stringify(edited, null, 2).replace('"component": "', '"component": "Nope'),
    );
    await expect(status).toContainText("Schema error · line");
    await expect(preview.getByText("Правка JSON").first()).toBeVisible();
    await replaceEditorText(page, JSON.stringify(messages, null, 2));
    await expect(status).toHaveText("Valid");
    await expect(preview.getByText(text ?? "").first()).toBeVisible();
    await expect(preview.getByText("Правка JSON")).toHaveCount(0);
  },
);

kitTest(
  "every card's live preview starts and ends inside its card; its buttons are whole",
  async (page, id) => {
    await showKit(page, id, "/components");
    const cards = page.locator("article[data-testid^=card-]");
    await expect(cards.first()).toBeVisible();
    for (const card of await cards.all()) {
      const name = await card.getAttribute("data-testid");
      const box = (await card.boundingBox())!;
      const outside = await card
        .locator("[data-testid^=snippet-], [data-testid^=snippet-] button")
        .evaluateAll(
          (nodes, bounds) =>
            nodes
              .map((node) => node.getBoundingClientRect())
              .filter(
                (rect) =>
                  rect.width > 0 &&
                  (rect.left < bounds.x + 1 || rect.right > bounds.x + bounds.width - 1),
              )
              .map((rect) => `${Math.round(rect.left)}..${Math.round(rect.right)}`),
          box,
        );
      expect(outside, `${id}/${name}: outside ${box.x}..${box.x + box.width}`).toEqual([]);
    }
  },
);

kitTest(
  "every component page's header has no empty band: a tag band only when the kit gives tags, each with text",
  async (page, id) => {
    await showKit(page, id, "/components");
    for (const name of (await sidebarDemos(page, "Components")).ids) {
      await page.goto(`/components/${name}`);
      const header = page
        .locator("header")
        .filter({ has: page.getByRole("heading", { level: 1 }) });
      await expect(header, `${id}/${name}`).toBeVisible();
      const emptyBlocks = await header
        .locator(":scope > *")
        .evaluateAll((nodes) => nodes.filter((node) => node.textContent?.trim() === "").length);
      expect(emptyBlocks, `${id}/${name}: empty header blocks`).toBe(0);
      const tags = page.getByTestId("component-tags");
      if ((await tags.count()) > 0) {
        const texts = await tags.locator(":scope > *").allTextContents();
        expect(texts.length, `${id}/${name}: tags`).toBeGreaterThan(0);
        for (const text of texts) expect(text.trim(), `${id}/${name}: tag text`).not.toBe("");
      }
    }
  },
);
