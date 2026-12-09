import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { atomicKit } from "atomic-a2ui-playground";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { LlmContextPage } from "./llm-context-page.tsx";

const download = vi.hoisted(() => vi.fn());
vi.mock("../lib/download.ts", () => ({ downloadText: download }));
vi.mock("./tokenizers.ts", () => ({
  TOKENIZER_NAME: "Test tokenizer",
  loadCounter: () => Promise.resolve({ count: (text: string) => text.length }),
}));

const { defaults } = atomicKit.context;
const prompt = atomicKit.context.prompt(defaults);
const user = userEvent.setup();
const clipboard = () => navigator.clipboard.readText();
const tokens = () => screen.getByTestId("token-count").textContent;
const dimmed = () => document.querySelectorAll("[data-in-output=false]");
const cardTitles = () =>
  screen.getAllByTestId(/^context-card-/).map((card) => card.querySelector("button")?.textContent);

/** The first example the kit offers (the server's prompt carries none): checking it adds its card. */
const example = atomicKit.context.examples[0] as (typeof atomicKit.context.examples)[number];
const chooseExample = async () => {
  const group = screen.getByRole("group", { name: `Examples: ${example.group}` });
  await user.click(within(group).getByRole("checkbox", { name: example.name }));
};

async function open() {
  render(<LlmContextPage />);
  await user.click(screen.getByRole("radio", { name: "Prompt" }));
  await user.click(screen.getByRole("button", { name: "Reset to the server's selection" }));
  await waitFor(() => expect(tokens()).toContain(prompt.length.toLocaleString("en-US")));
}

describe("the LLM context page [PG-26]", () => {
  beforeEach(open);

  it("starts with the server's prompt: one collapsed card per default item (no example), the final output collapsed", () => {
    expect(defaults.examples).toEqual([]);
    expect(cardTitles()).toEqual([
      "Overviewprompt text",
      "Message typesprompt text",
      "Style propsprompt text",
      "Rulesprompt text",
      ...Object.keys(atomicKit.context.components).map((name) => `${name}component`),
    ]);
    for (const card of [
      ...screen.getAllByTestId(/^context-card-/),
      screen.getByTestId("final-output"),
    ]) {
      expect(within(card).getByRole("button", { expanded: false })).toBeTruthy();
      expect(within(card).queryByTestId("highlighted-code")).toBeNull();
    }
  });

  it("puts the prompt-text cards under a Prompt heading, then Components, then (once one is chosen) Examples", async () => {
    const headings = () =>
      [...screen.getByTestId("context-cards").children]
        .filter((node) => node.tagName === "H2")
        .map((node) => `# ${node.textContent}`);
    expect(headings()).toEqual(["# Prompt", "# Components"]);
    await chooseExample();
    const order = [...screen.getByTestId("context-cards").children].map((node) =>
      node.tagName === "H2" ? `# ${node.textContent}` : node.getAttribute("data-testid"),
    );
    expect(headings()).toEqual(["# Prompt", "# Components", "# Examples"]);
    expect(order.indexOf(`context-card-${example.id}`)).toBeGreaterThan(
      order.indexOf("# Examples"),
    );
    expect(order.indexOf("context-card-rules")).toBeLessThan(order.indexOf("# Components"));
    expect(order.indexOf("context-card-style-props")).toBeLessThan(order.indexOf("# Components"));
  });

  it("dims what Catalog JSON does not hold, in the cards and in the selection, and says so; the other outputs hold all", async () => {
    await chooseExample();
    expect(dimmed()).toHaveLength(0);
    await user.click(screen.getByRole("radio", { name: "Catalog JSON" }));
    expect(screen.getByTestId("not-in-output-note")).toBeTruthy();
    for (const slug of ["overview", "message-types", "style-props", "rules", example.id]) {
      const card = screen.getByTestId(`context-card-${slug}`);
      expect(card.getAttribute("data-in-output"), slug).toBe("false");
      expect(card.textContent, slug).toContain("not in output");
    }
    const flex = screen.getByTestId("context-card-component-Flex");
    expect(flex.getAttribute("data-in-output")).toBe("true");
    expect(flex.textContent).not.toContain("not in output");
    expect(screen.getByRole("group", { name: "Components" }).getAttribute("data-in-output")).toBe(
      "true",
    );
    expect(
      screen
        .getByRole("group", { name: `Examples: ${example.group}` })
        .getAttribute("data-in-output"),
    ).toBe("false");
    await user.click(screen.getByRole("radio", { name: "Both" }));
    expect(dimmed()).toHaveLength(0);
    expect(screen.queryByTestId("not-in-output-note")).toBeNull();
  });

  it("counts the tokens of the assembled output, with the named tokenizer, as the selection changes", async () => {
    expect(tokens()).toBe(`${prompt.length.toLocaleString("en-US")}tokens · Test tokenizer`);
    await user.click(screen.getByRole("checkbox", { name: "Rules" }));
    const without = atomicKit.context.prompt({ ...defaults, rules: false });
    await waitFor(() => expect(tokens()).toContain(without.length.toLocaleString("en-US")));
  });

  it("offers every card's text: a component's tabs show its schema and its prompt lines, copy follows the tab", async () => {
    const card = screen.getByTestId("context-card-component-Text");
    await user.click(within(card).getByRole("button", { name: /^Text/ }));
    expect(
      within(card)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Contract JSON", "Prompt text", "Preview"]);
    await user.click(within(card).getByRole("button", { name: "Copy Contract JSON (Text)" }));
    expect(JSON.parse(await clipboard())).toEqual(
      (atomicKit.catalog.toJson().components as Record<string, unknown>)["Text"],
    );
    await user.click(within(card).getByRole("tab", { name: "Prompt text" }));
    await user.click(within(card).getByRole("button", { name: "Copy Prompt text (Text)" }));
    expect(await clipboard()).toBe(atomicKit.context.components["Text"]);
  });

  it("gives an example card a Messages JSON tab and a Preview tab", async () => {
    await chooseExample();
    const card = screen.getByTestId(`context-card-${example.id}`);
    await user.click(within(card).getByRole("button", { name: new RegExp(`^${example.name}`) }));
    expect(
      within(card)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Messages JSON", "Preview"]);
    await user.click(within(card).getByRole("button", { name: /^Copy Messages JSON/ }));
    expect(JSON.parse(await clipboard())).toEqual(example.messages);
  });

  it("removes the card and the text of an unchecked piece; All and None choose a whole list", async () => {
    await user.click(screen.getByRole("checkbox", { name: "Message types" }));
    expect(screen.queryByTestId("context-card-message-types")).toBeNull();
    const components = screen.getByRole("group", { name: "Components" });
    await user.click(within(components).getByRole("button", { name: "None Components" }));
    expect(screen.queryByTestId("context-card-component-Flex")).toBeNull();
    const total = Object.keys(atomicKit.context.components).length;
    expect(within(components).getByText(`Components (0/${total})`, { exact: false })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Copy all" }));
    const text = await clipboard();
    expect(text).not.toContain("## Message types");
    expect(text).not.toContain("## Components");
    await user.click(within(components).getByRole("button", { name: "All Components" }));
    expect(screen.getByTestId("context-card-component-Flex")).toBeTruthy();
    const compositions = screen.getByRole("group", { name: "Examples: Compositions" });
    await user.click(
      within(compositions).getByRole("button", { name: "All Examples: Compositions" }),
    );
    expect(screen.getAllByTestId(/^context-card-composition-/)).toHaveLength(
      atomicKit.compositionDemos.length,
    );
  });

  it("the reset button says it resets to the server's selection and that the server adds a reply-transport section", () => {
    const reset = screen.getByRole("button", { name: "Reset to the server's selection" });
    expect(reset.getAttribute("title")).toContain("Reply transport");
  });

  it("adds the user's instructions as a card and into the output; Reset restores the server prompt", async () => {
    await user.type(screen.getByTestId("llm-instructions"), "Be brief.");
    expect(screen.getByTestId("context-card-instructions")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Copy all" }));
    expect(await clipboard()).toContain("## Instructions\nBe brief.\n");
    await user.click(screen.getByRole("button", { name: "Reset to the server's selection" }));
    expect(screen.queryByTestId("context-card-instructions")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Copy all" }));
    expect(await clipboard()).toBe(prompt);
  });

  it("switches the output between the prompt, catalog.json and both; Copy all and Download follow it", async () => {
    await user.click(screen.getByRole("radio", { name: "Catalog JSON" }));
    await user.click(screen.getByRole("button", { name: "Download catalog.json" }));
    const [file, text, mime] = download.mock.lastCall as [string, string, string];
    expect([file, mime]).toEqual(["catalog.json", "application/json"]);
    expect(JSON.parse(text)).toEqual(atomicKit.catalog.toJson());
    await user.click(screen.getByRole("button", { name: "Copy all" }));
    expect(await clipboard()).toBe(text);
    await user.click(screen.getByRole("radio", { name: "Both" }));
    await user.click(screen.getByRole("button", { name: "Download context.md" }));
    expect(download.mock.lastCall?.[1]).toContain("# catalog.json");
    await user.click(screen.getByRole("radio", { name: "Prompt" }));
    await user.click(screen.getByRole("button", { name: "Download prompt.md" }));
    expect(download.mock.lastCall).toEqual(["prompt.md", prompt, "text/markdown"]);
  });

  it("shows the final output as the exact assembled text once opened, with a copy button", async () => {
    const block = screen.getByTestId("final-output");
    await user.click(within(block).getByRole("button", { name: /^Final output/ }));
    await waitFor(() => expect(within(block).getByTestId("highlighted-code")).toBeTruthy());
    await user.click(within(block).getByRole("button", { name: "Copy final output" }));
    expect(await clipboard()).toBe(prompt);
  });
});
