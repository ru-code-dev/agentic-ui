import { expect, type Page } from "@playwright/test";
import { kitTest } from "./support/kits.ts";
import { firstId, group, openLlmContext, selection, tokens } from "./support/llm-context.ts";

/** The LLM context page's layout (every kit): headings, what an output holds, labels, a top bar that stays put. */

const output = (page: Page, name: string) => page.getByRole("radio", { name }).click();

kitTest(
  "[PG-26] the Style props and Rules cards sit under the Prompt heading with Overview and Message types, before Components and Examples",
  async (page, id) => {
    await openLlmContext(page, id);
    await group(page, "Examples: Compositions")
      .getByRole("button", { name: "All Examples: Compositions" })
      .click();
    const order = await page
      .getByTestId("context-cards")
      .locator("h2, [data-testid^=context-card-]")
      .evaluateAll((nodes) =>
        nodes.map((node) =>
          node.tagName === "H2"
            ? `# ${node.textContent}`
            : String(node.getAttribute("data-testid")).replace("context-card-", ""),
        ),
      );
    const at = (entry: string) => order.indexOf(entry);
    expect(order[0], id).toBe("# Prompt");
    for (const slug of ["overview", "message-types", "style-props", "rules"])
      expect(at(slug), `${id}/${slug}`).toBeGreaterThan(at("# Prompt"));
    expect(at("rules"), id).toBeLessThan(at("# Components"));
    expect(at("# Components"), id).toBeLessThan(at("# Examples"));
    const components = order.filter((entry) => entry.startsWith("component-"));
    expect(components.length, id).toBeGreaterThan(0);
    for (const entry of components) {
      expect(at(entry), entry).toBeGreaterThan(at("# Components"));
      expect(at(entry), entry).toBeLessThan(at("# Examples"));
    }
  },
);

kitTest(
  "[PG-26] in Catalog JSON mode the cards and checkboxes that are not part of the output are dimmed and say so; Prompt and Both hold everything",
  async (page, id) => {
    await openLlmContext(page, id);
    const held = (testId: string) =>
      expect(page.getByTestId(testId), `${id}/${testId}`).toHaveAttribute("data-in-output", "true");
    const dropped = async (testId: string) => {
      const card = page.getByTestId(testId);
      await expect(card, `${id}/${testId}`).toHaveAttribute("data-in-output", "false");
      await expect(card).toContainText("not in output");
    };
    const cards = page.locator("[data-testid^=context-card-]");
    await group(page, "Examples: Built-in").getByRole("checkbox").first().check();

    await output(page, "Catalog JSON");
    for (const slug of ["overview", "message-types", "style-props", "rules"])
      await dropped(`context-card-${slug}`);
    await dropped("context-card-built-in-1");
    const total = await cards.count();
    const components = page.locator("[data-testid^=context-card-component-]");
    expect(await components.count(), id).toBeGreaterThan(0);
    for (const card of await components.all())
      await expect(card, id).toHaveAttribute("data-in-output", "true");
    await expect(page.getByTestId("not-in-output-note"), id).toBeVisible();
    await expect(group(page, "Components"), id).toHaveAttribute("data-in-output", "true");
    await expect(group(page, "Examples: Built-in"), id).toHaveAttribute("data-in-output", "false");
    await expect(selection(page).getByRole("group", { name: "Prompt" }), id).toHaveAttribute(
      "data-in-output",
      "false",
    );
    await expect(page.locator("[data-in-output=false]").first(), id).toHaveCSS("opacity", "0.5");

    for (const name of ["Prompt", "Both"]) {
      await output(page, name);
      await expect(page.getByTestId("not-in-output-note"), `${id}/${name}`).toHaveCount(0);
      await expect(page.locator("[data-in-output=false]"), `${id}/${name}`).toHaveCount(0);
      expect(await cards.count(), `${id}/${name}: the same cards`).toBe(total);
    }
    await held("context-card-style-props");
  },
);

kitTest(
  "[PG-26] an example card is tagged with its kind in the singular, and a component name has one font wherever the page lists it",
  async (page, id) => {
    await openLlmContext(page, id);
    await group(page, "Examples: Compositions")
      .getByRole("button", { name: "All Examples: Compositions" })
      .click();
    const composition = page.getByTestId(`context-card-composition-${await firstId(page)}`);
    await expect(composition.getByRole("button").first()).toHaveText(/composition$/);
    await expect(composition.getByRole("button").first()).not.toContainText("Compositions");
    await expect(
      page.getByTestId("context-card-built-in-1").getByRole("button").first(),
    ).toHaveText(/built-in example$/);
    await group(page, "Examples: Component demos")
      .getByRole("button", { name: "All Examples: Component demos" })
      .click();
    await expect(
      page
        .getByTestId("context-cards")
        .getByText(/^component demo$/)
        .first(),
      id,
    ).toBeVisible();
    const family = (name: string) =>
      group(page, name)
        .locator("label")
        .first()
        .evaluate((node) => getComputedStyle(node).fontFamily);
    const [components, demos] = [
      await family("Components"),
      await family("Examples: Component demos"),
    ];
    expect(components, id).toBe(demos);
    expect(components, `${id}: not monospace`).not.toMatch(/mono/i);
  },
);

kitTest(
  "[PG-26] the top bar does not move or re-wrap when the token count or the output changes",
  async (page, id) => {
    await openLlmContext(page, id);
    const bar = () =>
      page.evaluate(
        (selectors) =>
          Object.fromEntries(
            Object.entries(selectors).map(([name, selector]) => {
              const { x, y, width, height } = document
                .querySelector(selector)!
                .getBoundingClientRect();
              return [name, [x, y, width, height].map(Math.round)];
            }),
          ),
        {
          title: "header > div:first-child",
          subtitle: "header p",
          output: "[role=radiogroup][aria-label=Output]",
          count: "[data-testid=token-count]",
          buttons: "header > div:last-child",
        },
      );
    const first = await bar();
    const seen = new Set([await tokens(page)]);
    await group(page, "Components").getByRole("button", { name: "None Components" }).click();
    await group(page, "Examples: Built-in")
      .getByRole("button", { name: "None Examples: Built-in" })
      .click();
    for (const name of ["Message types", "Style props", "Rules"])
      await selection(page).getByRole("checkbox", { name }).uncheck();
    await expect.poll(() => tokens(page), { message: id }).toBeLessThan(1000);
    seen.add(await tokens(page));
    expect(await bar(), `${id}: a three-digit count`).toEqual(first);
    for (const name of ["Catalog JSON", "Both", "Prompt"]) {
      await output(page, name);
      await expect(page.getByTestId("token-count"), `${id}/${name}`).toContainText("tokens");
      seen.add(await tokens(page));
      expect(await bar(), `${id}/${name}`).toEqual(first);
    }
    await group(page, "Components").getByRole("button", { name: "All Components" }).click();
    await group(page, "Examples: Compositions")
      .getByRole("button", { name: "All Examples: Compositions" })
      .click();
    await group(page, "Examples: Component demos")
      .getByRole("button", { name: "All Examples: Component demos" })
      .click();
    await output(page, "Both");
    await expect.poll(() => tokens(page), { message: id }).toBeGreaterThan(9999);
    seen.add(await tokens(page));
    expect(seen.size, `${id}: the count really changed width`).toBeGreaterThan(2);
    expect(await bar(), `${id}: a big count`).toEqual(first);
  },
);
