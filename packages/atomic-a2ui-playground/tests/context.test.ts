import { describe, expect, it } from "vite-plus/test";
import { componentDemos, compositionDemos } from "../src/demos.ts";
import { context } from "../src/context.ts";
import { atomicPrompt } from "./support/prompt.ts";
import { registered } from "./support/sample.ts";

const kit = context(compositionDemos, componentDemos);
const { defaults } = kit;
const text = (selection: Partial<typeof defaults>) => kit.prompt({ ...defaults, ...selection });
const names = registered();
const [first, ...others] = names;
const last = names.at(-1) as string;
/** Two lists of examples of the test's own: what the context lists is proven on them, whatever the kit's demos are. */
const example = (id: string, surfaceId: string) => ({
  id,
  name: `Example ${id}`,
  description: `about ${id}`,
  messages: [{ version: "v0.9", deleteSurface: { surfaceId } }],
});
const COMPOSITIONS = [example("10-one", "one"), example("20-two", "two")];
const DEMOS = [example(first as string, "first"), example(last, "last")];
const listed = context(COMPOSITIONS, DEMOS);
const composition = listed.examples.find((example) => example.group === "Compositions");
const demo = listed.examples.find((example) => example.group === "Component demos");

describe("the atomic context (the pieces of the prompt the LLM context page selects from)", () => {
  it("[PG-26] the default selection assembles the prompt the server sends, byte for byte: every component, no example", () => {
    expect(kit.prompt(defaults)).toBe(atomicPrompt);
    expect(names.length).toBeGreaterThan(1);
    expect(defaults).toEqual({
      messageTypes: true,
      styleProps: true,
      rules: true,
      components: names,
      examples: [],
      instructions: "",
    });
  });

  it("tags each kind of example in the singular, whatever its list is called [PG-26]", () => {
    const kinds = Object.fromEntries(
      listed.examples.map((example) => [example.group, example.kind]),
    );
    expect(kinds).toEqual({
      Compositions: "composition",
      "Component demos": "component demo",
    });
  });

  it("lists the compositions and the component demos, each with a unique id, nothing of its own", () => {
    expect(listed.examples.map((example) => example.group)).toEqual([
      "Compositions",
      "Compositions",
      "Component demos",
      "Component demos",
    ]);
    expect(new Set(listed.examples.map((example) => example.id)).size).toBe(4);
    expect(listed.examples[0]).toEqual({
      id: "composition-10-one",
      name: "Example 10-one",
      group: "Compositions",
      kind: "composition",
      messages: COMPOSITIONS[0]?.messages,
    });
    expect(listed.examples.find((example) => example.id === `demo-${first}`)?.messages).toBe(
      DEMOS[0]?.messages,
    );
    expect(kit.examples.map((example) => example.id)).toEqual([
      ...compositionDemos.map(({ id }) => `composition-${id}`),
      ...componentDemos.map(({ id }) => `demo-${id}`),
    ]);
  });

  it("gives each fixed piece and each component its own prompt text, as the prompt reads them", () => {
    expect(kit.texts.overview).toMatch(/^# atomic-a2ui\n/);
    expect(kit.texts.messageTypes).toMatch(/^## Message types\n- `createSurface`/);
    expect(kit.texts.styleProps).toMatch(/^## Style props\nValues:\n- /);
    expect(kit.texts.rules).toMatch(/^## Rules\n- Use only/);
    for (const piece of Object.values(kit.texts)) expect(piece.endsWith("\n")).toBe(false);
    expect(Object.keys(kit.components)).toEqual(names);
    expect(kit.components[first as string]).toMatch(new RegExp(`^### ${first} — `));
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
    const some = text({ components: [last, first as string] });
    expect(some).toContain(`### ${first} —`);
    expect(some).toContain(`### ${last} —`);
    for (const other of others.slice(0, -1)) expect(some).not.toContain(`### ${other} —`);
    expect(some.indexOf(`### ${first} —`)).toBeLessThan(some.indexOf(`### ${last} —`));
    expect(text({ components: [] })).not.toContain("## Components");
  });

  it("[PG-26] shows the chosen examples in list order, compositions and component demos included", () => {
    const chosen = listed.prompt({
      ...listed.defaults,
      examples: [demo?.id as string, composition?.id as string],
    });
    const blocks = [...chosen.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) =>
      JSON.parse(match[1] as string),
    );
    expect(blocks).toEqual([composition?.messages, demo?.messages]);
    expect(text({ examples: [] })).not.toContain("## Examples");
  });

  it("[PG-26] puts the user's instructions after the overview", () => {
    expect(text({ instructions: "Отвечай кратко." })).toContain(
      `${kit.texts.overview}\n\n## Instructions\nОтвечай кратко.\n\n## Message types`,
    );
  });
});
