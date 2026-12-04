import { describe, expect, it } from "vite-plus/test";
import { PROMPT_EXAMPLES } from "atomic-a2ui/tooling";
import { componentDemos, compositionDemos } from "../src/demos.ts";
import { context } from "../src/context.ts";
import { atomicPrompt } from "./support/prompt.ts";

const kit = context(compositionDemos, componentDemos);
const { defaults } = kit;
const text = (selection: Partial<typeof defaults>) => kit.prompt({ ...defaults, ...selection });

describe("the atomic context (the pieces of the prompt the LLM context page selects from)", () => {
  it("[PG-26] the default selection assembles the prompt the server sends, byte for byte", () => {
    expect(kit.prompt(defaults)).toBe(atomicPrompt);
    expect(defaults).toEqual({
      messageTypes: true,
      styleProps: true,
      rules: true,
      components: ["Grid", "Flex", "Button", "Title", "Text", "Caption"],
      examples: ["built-in-1", "built-in-2", "built-in-3"],
      instructions: "",
    });
  });

  it("tags each kind of example in the singular, whatever its list is called [PG-26]", () => {
    const kinds = Object.fromEntries(kit.examples.map((example) => [example.group, example.kind]));
    expect(kinds).toEqual({
      "Built-in": "built-in example",
      Compositions: "composition",
      "Component demos": "component demo",
    });
  });

  it("lists the built-in examples, the compositions and the component demos, each with a unique id", () => {
    expect(kit.examples.map((example) => example.group)).toEqual([
      ...PROMPT_EXAMPLES.map(() => "Built-in"),
      ...compositionDemos.map(() => "Compositions"),
      ...componentDemos.map(() => "Component demos"),
    ]);
    expect(new Set(kit.examples.map((example) => example.id)).size).toBe(kit.examples.length);
    expect(kit.examples[0]).toEqual({
      id: "built-in-1",
      name: "A new surface",
      group: "Built-in",
      kind: "built-in example",
      messages: PROMPT_EXAMPLES[0]?.messages,
    });
    expect(
      kit.examples.find((example) => example.id === `composition-${compositionDemos[0]?.id}`)?.name,
    ).toBe(compositionDemos[0]?.name);
    expect(kit.examples.find((example) => example.id === "demo-Flex")?.messages).toBe(
      componentDemos.find((demo) => demo.id === "Flex")?.messages,
    );
  });

  it("gives each fixed piece and each component its own prompt text, as the prompt reads them", () => {
    expect(kit.texts.overview).toMatch(/^# atomic-a2ui\n/);
    expect(kit.texts.messageTypes).toMatch(/^## Message types\n- `createSurface`/);
    expect(kit.texts.styleProps).toMatch(/^## Style props\n- `/);
    expect(kit.texts.rules).toMatch(/^## Rules\n- Use only/);
    for (const piece of Object.values(kit.texts)) expect(piece.endsWith("\n")).toBe(false);
    expect(Object.keys(kit.components)).toEqual(defaults.components);
    expect(kit.components["Button"]).toMatch(/^### Button — /);
    for (const piece of [...Object.values(kit.texts), ...Object.values(kit.components)])
      expect(atomicPrompt).toContain(piece);
  });

  it("[PG-26] leaves out what is unchecked and nothing else", () => {
    expect(text({ messageTypes: false })).not.toContain("## Message types");
    expect(text({ styleProps: false })).not.toContain("## Style props");
    expect(text({ rules: false })).not.toContain("## Rules");
    expect(text({ messageTypes: false })).toBe(
      atomicPrompt.replace(`${kit.texts.messageTypes}\n\n`, ""),
    );
    const bare = text({
      messageTypes: false,
      styleProps: false,
      rules: false,
      components: [],
      examples: [],
    });
    expect(bare).toBe(`${kit.texts.overview}\n`);
  });

  it("[PG-26] documents only the chosen components, in catalog order", () => {
    const some = text({ components: ["Text", "Flex"] });
    expect(some).toContain("### Flex —");
    expect(some).toContain("### Text —");
    expect(some).not.toContain("### Button —");
    expect(some.indexOf("### Flex —")).toBeLessThan(some.indexOf("### Text —"));
    expect(text({ components: [] })).not.toContain("## Components");
  });

  it("[PG-26] shows the chosen examples in list order, compositions and component demos included", () => {
    const composition = kit.examples.find((example) => example.group === "Compositions");
    const demo = kit.examples.find((example) => example.id === "demo-Title");
    const chosen = text({
      examples: [demo?.id as string, "built-in-2", composition?.id as string],
    });
    const blocks = [...chosen.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) =>
      JSON.parse(match[1] as string),
    );
    expect(blocks).toEqual([PROMPT_EXAMPLES[1]?.messages, composition?.messages, demo?.messages]);
    expect(text({ examples: [] })).not.toContain("## Examples");
  });

  it("[PG-26] puts the user's instructions after the overview", () => {
    expect(text({ instructions: "Отвечай кратко." })).toContain(
      `${kit.texts.overview}\n\n## Instructions\nОтвечай кратко.\n\n## Message types`,
    );
  });
});
