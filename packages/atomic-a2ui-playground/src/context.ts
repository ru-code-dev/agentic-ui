import type {
  KitContext,
  KitContextExample,
  KitContextSelection,
  KitDemo,
} from "@agentic-ui/kit-settings";
import { componentSection, describeComponents, promptParts } from "atomic-a2ui/tooling";

const examplesOf = (compositions: readonly KitDemo[], components: readonly KitDemo[]) => [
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
    promptParts()
      .find((part) => part.title === title)
      ?.text.trimEnd() as string;
  return {
    defaults: {
      messageTypes: true,
      styleProps: true,
      rules: true,
      components: describeComponents().map((info) => info.name),
      examples: [],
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
