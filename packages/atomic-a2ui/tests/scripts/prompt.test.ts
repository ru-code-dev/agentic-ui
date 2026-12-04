import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { describe, expect, it } from "vite-plus/test";
import { buildPrompt, PROMPT_EXAMPLES, promptParts } from "../../scripts/prompt.ts";
import { validateAfter } from "../../src/validation/validate.ts";

const prompt = buildPrompt();

const jsonBlocks = (text: string): unknown[] =>
  [...text.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => JSON.parse(match[1] as string));

describe("buildPrompt", () => {
  it("[SV-C22, INT-03] documents every component with a style-key line", () => {
    for (const name of ["Grid", "Flex", "Button", "Title", "Text", "Caption"])
      expect(prompt).toContain(`### ${name} —`);
    expect(prompt).toContain("- style props (see Style props): `m`");
  });

  it("has one style section where width shows its tokens and a pixel value", () => {
    expect(prompt).toContain("## Style props");
    expect(prompt).toContain('- `w`: "auto" | "full"');
    expect(prompt).toContain("`${number}px`");
  });

  it("describes columns as an integer and the size default", () => {
    expect(prompt).toContain("integer");
    expect(prompt).toContain("`size` is optional");
  });

  it("tells the model to update a surface in place and keep surfaceIds unique", () => {
    expect(prompt).toContain("never create a `surfaceId` twice");
    expect(prompt).toContain("and no `createSurface`");
    expect(prompt).toContain('relative path like `{ "path": "label" }`');
  });

  it("ships examples — including an update-only reply — that validate accepts as one chat, in order", () => {
    const examples = jsonBlocks(prompt) as A2uiMessage[][];
    expect(examples.length).toBeGreaterThanOrEqual(3);
    examples.forEach((example, index) =>
      expect(validateAfter(examples.slice(0, index), example).ok).toBe(true),
    );
    const updateOnly = examples.at(-1) as { updateDataModel?: unknown }[];
    expect(updateOnly.every((message) => !("createSurface" in message))).toBe(true);
  });
});

describe("promptParts", () => {
  it("names the parts of the prompt in order", () => {
    expect(promptParts().map((part) => part.title)).toEqual([
      "Overview",
      "Message types",
      "Components",
      "Style props",
      "Rules",
      "Examples",
    ]);
  });

  it("splits the prompt without changing a byte: the texts concatenate to it", () => {
    expect(
      promptParts()
        .map((part) => part.text)
        .join(""),
    ).toBe(prompt);
    expect(prompt.endsWith("```\n")).toBe(true);
  });

  it("starts each part with its own heading", () => {
    for (const part of promptParts().slice(1)) expect(part.text.startsWith("## ")).toBe(true);
  });

  it("takes its examples as given and drops the section when there are none", () => {
    const own = [[{ version: "v0.9", deleteSurface: { surfaceId: "mine" } }]];
    const parts = promptParts({ examples: own });
    expect(parts.at(-1)?.text).toContain('"surfaceId": "mine"');
    expect(parts.at(-1)?.text).not.toContain("welcome");
    const none = promptParts({ examples: [] });
    expect(none.map((part) => part.title)).not.toContain("Examples");
    expect(none.at(-1)?.text.endsWith("\n")).toBe(true);
  });

  it("documents only the chosen components and puts the instructions after the overview", () => {
    const parts = promptParts({ components: ["Flex", "Text"], instructions: "Be brief." });
    const text = parts.map((part) => part.text).join("");
    expect(text).toContain("### Flex —");
    expect(text).not.toContain("### Button —");
    expect(parts.map((part) => part.title).slice(0, 2)).toEqual(["Overview", "Instructions"]);
    expect(text).toContain("## Instructions\nBe brief.\n\n## Message types");
  });

  it("leaves out the message types, the style props and the rules when asked, each by itself", () => {
    const titles = (options: Parameters<typeof promptParts>[0]) =>
      promptParts(options).map((part) => part.title);
    expect(titles({ messageTypes: false })).not.toContain("Message types");
    expect(titles({ styleProps: false })).not.toContain("Style props");
    expect(titles({ rules: false })).not.toContain("Rules");
    expect(titles({ messageTypes: false, styleProps: false, rules: false })).toEqual([
      "Overview",
      "Components",
      "Examples",
    ]);
  });

  it("drops the Components block when no component is chosen, and keeps the last block free of a trailing blank line", () => {
    const parts = promptParts({ components: [], examples: [], rules: false });
    expect(parts.map((part) => part.title)).toEqual(["Overview", "Message types", "Style props"]);
    expect(parts.at(-1)?.text.endsWith("\n\n")).toBe(false);
    expect(parts.at(-2)?.text.endsWith("\n\n")).toBe(true);
  });

  it("names its examples and takes their messages as the default examples", () => {
    expect(PROMPT_EXAMPLES.map((example) => example.name)).toEqual([
      "A new surface",
      "A surface bound to the data model",
      "An update of a shown surface",
    ]);
    expect(jsonBlocks(prompt)).toEqual(PROMPT_EXAMPLES.map((example) => example.messages));
  });
});
