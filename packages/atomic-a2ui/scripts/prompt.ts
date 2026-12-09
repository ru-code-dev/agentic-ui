import { CATALOG_ID } from "../src/contract/catalog.ts";
import { GROUPS } from "../src/contract/style.ts";
import { type ComponentInfo, describeComponents, describeStyles, type GroupInfo } from "./props.ts";

const phrase = (description: string): string =>
  description.replace(/\.$/, "").replace(/^[A-Z]/, (first) => first.toLowerCase());

const GROUPED: ReadonlySet<string> = new Set(Object.values(GROUPS).flat());

/**
 * The prompt's section for one component.
 * @param component - a component as `describeComponents` returns it.
 * @returns a Markdown heading with one line per own prop and one line naming its style groups and single style props.
 */
export const componentSection = ({ name, description, props, groups }: ComponentInfo): string => {
  const lines = props
    .filter((prop) => !prop.style || prop.required)
    .map(
      (prop) =>
        `- \`${prop.name}\`${prop.required ? " (required)" : ""}: ${prop.values} — ${prop.description}`,
    );
  const singles = props
    .filter((prop) => prop.style && !prop.required && prop.group === undefined)
    .map((prop) =>
      GROUPED.has(prop.name)
        ? `\`${prop.name}\``
        : `\`${prop.name}\` (${prop.values} — ${phrase(prop.description)})`,
    );
  const styles = [...groups, ...singles];
  const styleLine = styles.length > 0 ? [`- style: ${styles.join(" + ")}`] : [];
  return [`### ${name} — ${description}`, ...lines, ...styleLine].join("\n");
};

const groupLine = ({ name, props }: GroupInfo): string => {
  const byValue = new Map<string, string[]>();
  for (const prop of props)
    byValue.set(prop.value, [
      ...(byValue.get(prop.value) ?? []),
      `\`${prop.name}\` ${phrase(prop.description)}`,
    ]);
  return `- ${name} — ${[...byValue].map(([value, keys]) => `${value}: ${keys.join(", ")}`).join("; ")}`;
};

const styleSection = (): string => {
  const { values, groups } = describeStyles();
  return [
    "## Style props",
    "Values:",
    ...values.map((value) => `- ${value.name}: ${value.values} — ${value.description}`),
    "Groups:",
    ...groups.map(groupLine),
  ].join("\n");
};

/** One titled block of the system prompt. */
export interface PromptPart {
  readonly title: string;
  readonly text: string;
}

export interface PromptOptions {
  readonly examples?: readonly (readonly unknown[])[];
  readonly components?: readonly string[];
  readonly instructions?: string;
  readonly messageTypes?: boolean;
  readonly styleProps?: boolean;
  readonly rules?: boolean;
}

type Entry = readonly [string, readonly string[]];

const only = (include: boolean, entry: Entry): readonly Entry[] => (include ? [entry] : []);

/**
 * The system prompt for an agent, as titled blocks (`atomic-a2ui/prompt.md` is these joined).
 * @param options - `examples` (message lists shown as JSON blocks; default none: no Examples block), `components` (names to document; default all; none: no Components block), `instructions` (an Instructions block after the overview; default none), and `messageTypes`, `styleProps`, `rules` (false leaves that block out; default true).
 * @returns the blocks in prompt order.
 */
export function promptParts({
  examples = [],
  components,
  instructions = "",
  messageTypes = true,
  styleProps = true,
  rules = true,
}: PromptOptions = {}): readonly PromptPart[] {
  const blocks = examples.map(
    (messages) => `\`\`\`json\n${JSON.stringify(messages, null, 2)}\n\`\`\``,
  );
  const described = describeComponents().filter(
    (info) => components === undefined || components.includes(info.name),
  );
  const entries: readonly Entry[] = [
    [
      "Overview",
      [
        "# atomic-a2ui",
        "",
        'Reply with A2UI v0.9 messages: a list of `{ "version": "v0.9", ... }` objects.',
        "",
      ],
    ],
    ...only(instructions !== "", ["Instructions", ["## Instructions", instructions, ""]]),
    ...only(messageTypes, [
      "Message types",
      [
        "## Message types",
        `- \`createSurface\` { surfaceId, catalogId: "${CATALOG_ID}" }: start a new surface; its root component has id "root".`,
        "- `updateComponents` { surfaceId, components: [{ id, component, ...props }] }: add or replace components.",
        '- `updateDataModel` { surfaceId, path, value }: set data; bind to it with `{ "path": "/..." }`.',
        "- `deleteSurface` { surfaceId }: remove a surface.",
        "",
      ],
    ]),
    ...only(described.length > 0, [
      "Components",
      ["## Components", ...described.map(componentSection), ""],
    ]),
    ...only(styleProps, ["Style props", [styleSection(), ""]]),
    ...only(rules, [
      "Rules",
      [
        "## Rules",
        "- Use only the components, props and token values listed above.",
        "- Every id named in a `children` list must be defined in the same `updateComponents`.",
        "- Every `createSurface` needs a `surfaceId` no earlier surface uses; never create a `surfaceId` twice.",
        "- To change a surface already shown, send `updateComponents` / `updateDataModel` with its `surfaceId` and no `createSurface`.",
        '- Inside a `children` template `{ componentId, path }`, bind item fields with a relative path like `{ "path": "label" }` (no leading slash).',
        "- An `action` is an event; put every id the server needs to handle it into the action `context`.",
        "- `size` is optional; omit it for the component's default size.",
        '- Bind changing text with `{ "path": "/..." }` and set it with `updateDataModel`.',
        "",
      ],
    ]),
    ...only(blocks.length > 0, ["Examples", ["## Examples", ...blocks, ""]]),
  ];
  return entries.map(([title, lines], index) => ({
    title,
    text: lines.join("\n") + (index < entries.length - 1 ? "\n" : ""),
  }));
}

export const buildPrompt = (): string =>
  promptParts()
    .map((part) => part.text)
    .join("");
