import { expect, test } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import { codeContrast, editorMessages, kitIds, showKit } from "./support/kits.ts";
import { openBlock, openPanel } from "../../../scripts/e2e/workspace.ts";
import { catalogIdOf, componentCards, openWorkspaceOf, sidebarDemos } from "./support/kit-pages.ts";

/**
 * Components and LLM context run for EVERY kit of the kit selector, and so does the readability of
 * code in each kit's theme (see kit-workspace.spec.ts for the Workspace).
 */

const AA = 4.5;

test("Components, every kit: the catalog has one live card per component and each component page shows its demo and props", async ({
  page,
}) => {
  const console = watchConsole(page);
  for (const id of await kitIds(page)) {
    await showKit(page, id, "/components");
    const names = (await sidebarDemos(page, "Components")).ids;
    expect(names.length, id).toBeGreaterThan(1);
    const cards = page.locator("article[data-testid^=card-]");
    await expect(cards).toHaveCount(names.length);
    for (const card of await cards.all()) {
      await expect(card.getByTestId("component-failed")).toHaveCount(0);
      const drawn = await card.locator("div.absolute.inset-0 > div").evaluate((snippet) =>
        [...snippet.querySelectorAll("*")].some((node) => {
          const box = node.getBoundingClientRect();
          return box.width > 0 && box.height > 0;
        }),
      );
      expect(drawn, `${id}: a card renders its demo`).toBe(true);
    }

    let withStyleRow = 0;
    for (const { slug, name } of await componentCards(page)) {
      await page.goto(`/components/${slug}`);
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(
        page.getByTestId(`scoped-${slug}`).locator("*").first(),
        `${id}/${name}`,
      ).toBeAttached();
      const rows = page.getByTestId("props-table").locator("tbody tr");
      expect(await rows.count(), `${id}/${name}: props`).toBeGreaterThan(0);
      const propNames: string[] = [];
      for (const row of await rows.all()) {
        const cells = row.locator("td");
        const prop = ((await cells.nth(0).textContent()) ?? "").trim();
        expect(prop, `${id}/${name}`).not.toBe("");
        expect((await cells.nth(1).textContent())?.trim(), `${id}/${name}`).not.toBe("");
        propNames.push(prop);
      }
      const styleRows = await rows.filter({ hasText: /^style props/ }).all();
      expect(styleRows.length, `${id}/${name}: at most one style-props row`).toBeLessThanOrEqual(1);
      if (styleRows[0] !== undefined) {
        withStyleRow += 1;
        const keys = ((await styleRows[0].locator("td").last().textContent()) ?? "")
          .split(",")
          .map((key) => key.trim());
        expect(keys.length, `${id}/${name}: the style row lists its keys`).toBeGreaterThan(1);
        for (const key of keys)
          expect(propNames, `${id}/${name}: ${key} is not a row of its own`).not.toContain(key);
      }
      await page.locator(".cm-content").click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.press("ControlOrMeta+c");
      expect(await page.evaluate(() => navigator.clipboard.readText()), `${id}/${name}`).toContain(
        `"component": "${name}"`,
      );
      await page.getByRole("tab", { name: "JSON Schema" }).click();
      await expect(
        page.getByRole("tabpanel", { name: "JSON Schema" }).getByTestId("highlighted-code"),
      ).toContainText(`"const": "${name}"`);
    }
    expect(withStyleRow, `${id}: components show their style props as one row`).toBeGreaterThan(0);
  }
  console.expectClean();
});

test("LLM context, every kit: its final output is the kit's prompt, which names the catalog, and its checkboxes list every component and composition", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await openWorkspaceOf(page, id);
    const messages = await editorMessages(page);
    const compositions = (await sidebarDemos(page, "Compositions")).ids.length;
    const components = (await sidebarDemos(page, "Components")).ids.length;
    await page.goto("/llm-context");
    await expect(page.getByTestId("token-count").locator("span").first()).toHaveText(/^[\d,]+$/, {
      timeout: 30_000,
    });
    const final = page.getByTestId("final-output");
    await final.getByRole("button", { expanded: false }).first().click();
    await expect(final.getByTestId("highlighted-code")).toContainText(catalogIdOf(messages));
    const selection = page.getByRole("complementary", { name: "Context selection" });
    await expect(
      selection.getByRole("group", { name: "Components", exact: true }).getByRole("checkbox"),
    ).toHaveCount(components);
    await expect(
      selection.getByRole("group", { name: "Examples: Compositions" }).getByRole("checkbox"),
    ).toHaveCount(compositions);
  }
});

test("code is readable in the theme of every kit: highlighted code and the JSON editor keep their contrast", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await openWorkspaceOf(page, id);
    const editor = await codeContrast(page.getByTestId("json-editor"), ".cm-line span");
    expect(editor.length, `${id}: editor tokens`).toBeGreaterThan(5);
    expect(Math.min(...editor), `${id}: editor`).toBeGreaterThanOrEqual(AA);

    await openPanel(page, /^Catalog/);
    const used = await openBlock(page.getByTestId("catalog-block").first());
    const schema = used.getByTestId("highlighted-code");
    expect((await schema.innerText()).length).toBeGreaterThan(20);
    const schemaTokens = await codeContrast(schema, "span");
    expect(schemaTokens.length, `${id}: schema tokens`).toBeGreaterThan(5);
    expect(Math.min(...schemaTokens), `${id}: schema`).toBeGreaterThanOrEqual(AA);

    const [name] = (await sidebarDemos(page, "Components")).ids;
    await page.goto(`/components/${name}`);
    const json = page.getByTestId("snippet-editor");
    expect((await json.innerText()).length).toBeGreaterThan(50);
    const tokens = await codeContrast(json, ".cm-line span");
    expect(tokens.length, `${id}: JSON tokens`).toBeGreaterThan(5);
    expect(Math.min(...tokens), `${id}: JSON`).toBeGreaterThanOrEqual(AA);
  }
});
