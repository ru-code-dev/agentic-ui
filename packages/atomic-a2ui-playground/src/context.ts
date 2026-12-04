import type {
  KitContext,
  KitContextExample,
  KitContextSelection,
  KitDemo,
} from "@agentic-ui/kit-settings";
import {
  componentSection,
  describeComponents,
  PROMPT_EXAMPLES,
  promptParts,
} from "atomic-a2ui/tooling";

const examplesOf = (compositions: readonly KitDemo[], components: readonly KitDemo[]) => [
  ...PROMPT_EXAMPLES.map(
    ({ name, messages }, index): KitContextExample => ({
      id: `built-in-${index + 1}`,
      name,
      group: "Built-in",
      kind: "built-in example",
      messages,
    }),
  ),
  ...compositions.map(
    ({ id, name, messages }): KitContextExample => ({
      id: `composition-${id}`,
      name,
      group: "Compositions",
      kind: "composition",
      messages,
    }),
  ),
  ...components.map(
    ({ id, messages }): KitContextExample => ({
      id: `demo-${id}`,
      name: id,
      group: "Component demos",
      kind: "component demo",
      messages,
    }),
  ),
];

export function context(
  compositions: readonly KitDemo[],
  components: readonly KitDemo[],
): KitContext {
  const examples = examplesOf(compositions, components);
  const text = (title: string) =>
    promptParts({ examples: [] })
      .find((part) => part.title === title)
      ?.text.trimEnd() as string;
  return {
    defaults: {
      messageTypes: true,
      styleProps: true,
      rules: true,
      components: describeComponents().map((info) => info.name),
      examples: examples
        .filter((example) => example.group === "Built-in")
        .map((example) => example.id),
      instructions: "",
    },
    texts: {
      overview: text("Overview"),
      messageTypes: text("Message types"),
      styleProps: text("Style props"),
      rules: text("Rules"),
    },
    components: Object.fromEntries(
      describeComponents().map((info) => [info.name, componentSection(info)]),
    ),
    examples,
    prompt: ({ examples: chosen, ...selection }: KitContextSelection) =>
      promptParts({
        ...selection,
        examples: examples
          .filter((example) => chosen.includes(example.id))
          .map((example) => example.messages),
      })
        .map((part) => part.text)
        .join(""),
  };
}
