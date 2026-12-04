import { z } from "zod";
import { CATALOG_ID } from "../src/contract/catalog.ts";
import { type ComponentInfo, describeComponents } from "./props.ts";
import { STYLE, STYLE_KEYS, type StyleKey } from "../src/contract/style.ts";

const quote = (value: string): string => `"${value}"`;

const styleTokens = (schema: (typeof STYLE)[StyleKey]): string =>
  schema instanceof z.ZodUnion
    ? [...schema.options[0].options.map(quote), "`${number}px`"].join(" | ")
    : schema.options.map(quote).join(" | ");

/**
 * The prompt's section for one component.
 * @param component - a component as `describeComponents` returns it.
 * @returns a Markdown heading with one line per prop and a line naming the style props.
 */
export const componentSection = ({ name, description, props }: ComponentInfo): string => {
  const styleKeys = props.filter((prop) => prop.style).map((prop) => `\`${prop.name}\``);
  const lines = props
    .filter((prop) => !prop.style)
    .map(
      (prop) =>
        `- \`${prop.name}\`${prop.required ? " (required)" : ""}: ${prop.values} — ${prop.description}`,
    );
  const styleLine =
    styleKeys.length > 0 ? [`- style props (see Style props): ${styleKeys.join(", ")}`] : [];
  return [`### ${name} — ${description}`, ...lines, ...styleLine].join("\n");
};

const styleSection = (): string =>
  [
    "## Style props",
    ...STYLE_KEYS.map(
      (key) => `- \`${key}\`: ${styleTokens(STYLE[key])} — ${STYLE[key].description}`,
    ),
  ].join("\n");

/** A few-shot reply of the system prompt with the name it is listed by. */
export interface PromptExample {
  readonly name: string;
  readonly messages: readonly object[];
}

/** The few-shot replies of the system prompt: valid A2UI messages an agent can imitate, in the order one chat sends them. */
export const PROMPT_EXAMPLES: readonly PromptExample[] = [
  {
    name: "A new surface",
    messages: [
      { version: "v0.9", createSurface: { surfaceId: "welcome", catalogId: CATALOG_ID } },
      {
        version: "v0.9",
        updateComponents: {
          surfaceId: "welcome",
          components: [
            {
              id: "root",
              component: "Flex",
              direction: "column",
              gap: "4",
              children: ["title", "note", "ok"],
            },
            { id: "title", component: "Title", text: "Welcome", size: "lg" },
            { id: "note", component: "Text", text: "Choose an action to continue." },
            {
              id: "ok",
              component: "Button",
              label: "Continue",
              color: "primary",
              action: { event: { name: "continue", context: { step: "welcome" } } },
            },
          ],
        },
      },
    ],
  },
  {
    name: "A surface bound to the data model",
    messages: [
      { version: "v0.9", createSurface: { surfaceId: "status", catalogId: CATALOG_ID } },
      {
        version: "v0.9",
        updateDataModel: { surfaceId: "status", path: "/label", value: "Pending" },
      },
      {
        version: "v0.9",
        updateComponents: {
          surfaceId: "status",
          components: [
            { id: "root", component: "Grid", columns: 2, gap: "4", children: ["state"] },
            { id: "state", component: "Caption", text: { path: "/label" } },
          ],
        },
      },
    ],
  },
  {
    name: "An update of a shown surface",
    messages: [
      { version: "v0.9", updateDataModel: { surfaceId: "status", path: "/label", value: "Done" } },
    ],
  },
];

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
 * @param options - `examples` (message lists; default those of `PROMPT_EXAMPLES`; none: no Examples block), `components` (names to document; default all; none: no Components block), `instructions` (an Instructions block after the overview; default none), and `messageTypes`, `styleProps`, `rules` (false leaves that block out; default true).
 * @returns the blocks in prompt order.
 */
export function promptParts({
  examples = PROMPT_EXAMPLES.map((example) => example.messages),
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
        "- A Button `action` is an event; put every id the server needs to handle it into the action `context`.",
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
