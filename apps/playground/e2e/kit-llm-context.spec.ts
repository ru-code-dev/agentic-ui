import { expect } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import { componentCards, sidebarDemos } from "./support/kit-pages.ts";
import { expectSomeVisible, kitTest, showKit, visibleTexts } from "./support/kits.ts";
import {
  CARDS,
  copied,
  copyAll,
  firstId,
  expand,
  group,
  openLlmContext,
  selection,
} from "./support/llm-context.ts";

/** The LLM context page runs for EVERY kit: its content comes from the page and the kit's demos, never from a kit name. */

kitTest(
  "[PG-26] the page lists every item to choose from; each chosen one is a card, collapsed by default, and the final output is collapsed too",
  async (page, id) => {
    const console = watchConsole(page);
    const compositions = (await sidebarDemos(page, "Compositions")).ids.length;
    const components = (await sidebarDemos(page, "Components")).ids.length;
    await openLlmContext(page, id);
    await expect(page.getByTestId("token-count"), id).toContainText(/tokens · .+ tokenizer$/);
    const checkboxes = selection(page).getByRole("checkbox");
    for (const name of ["Message types", "Style props", "Rules"])
      await expect(selection(page).getByRole("checkbox", { name }), `${id}/${name}`).toBeChecked();
    await expect(
      group(page, "Components").getByRole("checkbox"),
      `${id}: one checkbox per component`,
    ).toHaveCount(components);
    await expect(group(page, "Examples: Compositions").getByRole("checkbox")).toHaveCount(
      compositions,
    );
    await expect(group(page, "Examples: Component demos").getByRole("checkbox")).toHaveCount(
      components,
    );
    await expect(selection(page).getByTestId("llm-instructions")).toBeVisible();
    expect(await checkboxes.count(), id).toBeGreaterThan(components + compositions);

    const cards = page.locator(CARDS);
    const defaults = await cards.count();
    expect(defaults, `${id}: a card per default item`).toBeGreaterThan(components);
    await expect(page.getByTestId(`context-card-overview`)).toBeVisible();
    for (let index = 0; index < defaults; index += 1) {
      const card = cards.nth(index);
      await expect(card.getByRole("button", { expanded: false }).first(), id).toBeVisible();
      await expect(card.getByTestId("highlighted-code")).toHaveCount(0);
    }
    const final = page.getByTestId("final-output");
    await expect(final.getByRole("button", { expanded: false }).first()).toBeVisible();
    await expect(final.getByTestId("highlighted-code")).toHaveCount(0);
    console.expectClean();
  },
);

kitTest(
  "[PG-26] a component card has Contract JSON, Prompt text and Preview tabs; an example card Messages JSON and Preview; the header copy follows the tab",
  async (page, id) => {
    await showKit(page, id);
    const name = (await componentCards(page))[0]?.name ?? "";
    await openLlmContext(page, id);
    const card = page.getByTestId(`context-card-component-${name}`);
    await expand(card);
    await expect(card.getByRole("tab")).toHaveText(["Contract JSON", "Prompt text", "Preview"]);
    await expect(card.getByRole("tab", { name: "Contract JSON" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(card.getByTestId("highlighted-code")).toContainText(`"const": "${name}"`);
    await card.getByRole("button", { name: /^Copy Contract JSON/ }).click();
    expect(await copied(page)).toContain(`"const": "${name}"`);

    await card.getByRole("tab", { name: "Prompt text" }).click();
    await expect(card.getByTestId("highlighted-code")).toContainText(name);
    await card.getByRole("button", { name: /^Copy Prompt text/ }).click();
    const promptText = await copied(page);
    expect(promptText, id).toContain(name);
    expect(promptText, `${id}: the prompt lines, not the schema`).not.toContain('"const"');
    expect(await copyAll(page), `${id}: the lines are part of the prompt`).toContain(promptText);

    await card.getByRole("tab", { name: "Preview" }).click();
    await expect(card.getByTestId("context-preview")).toBeVisible();
    await expect(card.getByTestId("context-preview").locator("*").first()).toBeAttached();
    await card.getByRole("button", { name: /^Copy demo JSON/ }).click();
    const messages: unknown = JSON.parse(await copied(page));
    const texts = visibleTexts(messages);
    if (texts.length > 0) await expectSomeVisible(card.getByTestId("context-preview"), texts);

    await expect(
      page.locator(CARDS).last(),
      `${id}: the server's prompt has no example, the last card is a component`,
    ).toHaveAttribute("data-testid", /^context-card-component-/);
    await group(page, "Examples: Compositions")
      .getByRole("button", { name: "All Examples: Compositions" })
      .click();
    const last = page.locator(CARDS).last();
    await expand(last);
    await expect(last.getByRole("tab")).toHaveText(["Messages JSON", "Preview"]);
    await expect(last.getByTestId("highlighted-code")).toContainText('"version": "v0.9"');
    await last.getByRole("button", { name: /^Copy Messages JSON/ }).click();
    expect(Array.isArray(JSON.parse(await copied(page))), id).toBe(true);
    await last.getByRole("tab", { name: "Preview" }).click();
    await expect(last.getByTestId("context-preview")).toBeVisible();

    const composition = page.getByTestId(`context-card-composition-${await firstId(page)}`);
    await expand(composition);
    await composition.getByRole("tab", { name: "Preview" }).click();
    await composition.getByRole("button", { name: /^Copy demo JSON/ }).click();
    const drawn = visibleTexts(JSON.parse(await copied(page)));
    expect(drawn.length, `${id}: the composition has texts to draw`).toBeGreaterThan(0);
    await expectSomeVisible(composition.getByTestId("context-preview"), drawn);
  },
);

kitTest(
  "[PG-26] the message types, style props and rules cards show their prompt text with a copy button each",
  async (page, id) => {
    await openLlmContext(page, id);
    for (const [slug, title] of [
      ["message-types", "Message types"],
      ["style-props", "Style props"],
      ["rules", "Rules"],
    ] as const) {
      const card = page.getByTestId(`context-card-${slug}`);
      await expand(card);
      await expect(card.getByTestId("highlighted-code"), `${id}/${title}`).toContainText(title);
      await card.getByRole("button", { name: /^Copy Prompt text/ }).click();
      const text = await copied(page);
      expect(text, `${id}/${title}`).toContain(`## ${title}`);
      expect(await copyAll(page), `${id}/${title}: part of the prompt`).toContain(text);
    }
  },
);
