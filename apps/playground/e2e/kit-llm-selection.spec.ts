import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { sidebarDemos } from "./support/kit-pages.ts";
import {
  copied,
  copyAll,
  expand,
  firstId,
  group,
  openLlmContext,
  selection,
  tokens,
} from "./support/llm-context.ts";
import { kitTest } from "./support/kits.ts";

/** The LLM context page's selection (every kit): All / None, instructions, unchecked pieces, the output switch. */

kitTest(
  "[PG-26] All and None choose a whole list, and the token count and the final output follow the selection",
  async (page, id) => {
    await openLlmContext(page, id);
    const full = await tokens(page);
    const everything = await copyAll(page);
    const components = group(page, "Components");
    const total = await components.getByRole("checkbox").count();
    await components.getByRole("button", { name: "None Components" }).click();
    await expect(page.locator("[data-testid^=context-card-component-]")).toHaveCount(0);
    await expect.poll(() => tokens(page), { message: id }).toBeLessThan(full);
    const without = await copyAll(page);
    expect(without.length, id).toBeLessThan(everything.length);
    expect(without).not.toContain("## Components");

    await components.getByRole("checkbox").first().check();
    await expect(page.locator("[data-testid^=context-card-component-]")).toHaveCount(1);
    await components.getByRole("button", { name: "All Components" }).click();
    await expect(page.locator("[data-testid^=context-card-component-]")).toHaveCount(total);
    await expect.poll(() => tokens(page), { message: id }).toBe(full);
    expect(await copyAll(page)).toBe(everything);

    const examples = group(page, "Examples: Built-in");
    await examples.getByRole("button", { name: "None Examples: Built-in" }).click();
    expect(await copyAll(page)).not.toContain("## Examples");
    await group(page, "Examples: Compositions")
      .getByRole("button", { name: "All Examples: Compositions" })
      .click();
    await expect(
      page.getByTestId("context-card-composition-" + (await firstId(page))),
    ).toBeVisible();
    expect(await copyAll(page)).toContain("## Examples");
    await expect.poll(() => tokens(page), { message: id }).toBeGreaterThan(full);

    await selection(page).getByRole("button", { name: "Reset to the server's selection" }).click();
    expect(await copyAll(page), `${id}: reset gives the server prompt back`).toBe(everything);
  },
);

kitTest(
  "[PG-26] the user's instructions and the unchecked pieces change the final output, which shows the exact assembled text; the selection stays when the page is left",
  async (page, id) => {
    await openLlmContext(page, id);
    const everything = await copyAll(page);
    await selection(page).getByTestId("llm-instructions").fill("Отвечай кратко и по делу.");
    await selection(page).getByRole("checkbox", { name: "Rules" }).uncheck();
    await expect(page.getByTestId("context-card-rules")).toHaveCount(0);
    await expect(page.getByTestId("context-card-instructions")).toBeVisible();

    const final = page.getByTestId("final-output");
    await expand(final);
    await expect(final.getByTestId("highlighted-code")).toContainText("Отвечай кратко и по делу.");
    await expect(final.getByTestId("highlighted-code")).not.toContainText("## Rules");
    await final.getByRole("button", { name: "Copy final output" }).click();
    const text = await copied(page);
    expect(text).toContain("Отвечай кратко и по делу.");
    expect(text).not.toContain("## Rules");
    expect(await copyAll(page), "Copy all is the final output").toBe(text);

    await page.getByRole("link", { name: "Components" }).first().click();
    await expect(page).toHaveURL(/\/components\/$/);
    await page.getByRole("link", { name: "LLM context" }).click();
    await expect(selection(page).getByTestId("llm-instructions")).toHaveValue(
      "Отвечай кратко и по делу.",
    );
    expect(await copyAll(page), `${id}: the selection survives leaving the page`).toBe(text);
    expect(everything, id).not.toBe(text);
  },
);

kitTest(
  "[PG-26, PR-03] the output switches between Prompt, Catalog JSON and Both; Copy all and Download follow it with prompt.md, catalog.json and context.md",
  async (page, id) => {
    await openLlmContext(page, id);
    const prompt = await copyAll(page);
    const download = async (file: string) => {
      const [saved] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: `Download ${file}` }).click(),
      ]);
      expect(saved.suggestedFilename(), id).toBe(file);
      return readFileSync(await saved.path(), "utf8");
    };
    expect(await download("prompt.md")).toBe(prompt);

    await page.getByRole("radio", { name: "Catalog JSON" }).click();
    const catalog = await copyAll(page);
    const parsed = JSON.parse(catalog) as { components: Record<string, unknown> };
    const components = (await sidebarDemos(page, "Components")).ids.length;
    expect(Object.keys(parsed.components), id).toHaveLength(components);
    expect(await download("catalog.json")).toBe(catalog);

    await group(page, "Components").getByRole("button", { name: "None Components" }).click();
    const none = JSON.parse(await copyAll(page)) as { components: Record<string, unknown> };
    expect(Object.keys(none.components), "the catalog follows the selection").toEqual([]);
    await group(page, "Components").getByRole("button", { name: "All Components" }).click();
    await expect.poll(() => copyAll(page)).toBe(catalog);

    await page.getByRole("radio", { name: "Both" }).click();
    const both = await copyAll(page);
    expect(both.startsWith(prompt), id).toBe(true);
    expect(both.endsWith(`\`\`\`json\n${catalog}\`\`\`\n`), id).toBe(true);
    expect(await download("context.md")).toBe(both);

    const final = page.getByTestId("final-output");
    await expand(final);
    await expect(final.getByTestId("highlighted-code")).toContainText("# catalog.json");
    await page.getByRole("radio", { name: "Prompt" }).click();
    await expect(final.getByTestId("highlighted-code")).not.toContainText("# catalog.json");
  },
);
