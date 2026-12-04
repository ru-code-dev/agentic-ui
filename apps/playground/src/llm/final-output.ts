import type { KitContextSelection, KitSettings } from "@agentic-ui/kit-settings";

export type Output = "prompt" | "catalog" | "both";

/** The outputs the top bar switches between. */
export const OUTPUTS: readonly { readonly id: Output; readonly label: string }[] = [
  { id: "prompt", label: "Prompt" },
  { id: "catalog", label: "Catalog JSON" },
  { id: "both", label: "Both" },
];

/** The kinds of item the page lets one choose. */
export type Piece = "text" | "component" | "example";

/** Whether an item of that kind is part of the text `output` assembles: catalog.json holds the components only. */
export const inOutput = (output: Output, piece: Piece): boolean =>
  output !== "catalog" || piece === "component";

/** The assembled text for the current selection, and how to save it. */
export interface FinalOutput {
  readonly text: string;
  readonly file: string;
  readonly lang: "markdown" | "json";
  readonly mime: string;
}

/** catalog.json (as the build writes it) with the components of the selection only. */
export function catalogText(kit: KitSettings, { components }: KitContextSelection): string {
  const catalog = kit.catalog.toJson();
  const all = catalog.components as Record<string, unknown>;
  const chosen = Object.fromEntries(
    Object.entries(all).filter(([name]) => components.includes(name)),
  );
  return `${JSON.stringify({ ...catalog, components: chosen }, null, 2)}\n`;
}

const MARKDOWN = { lang: "markdown", mime: "text/markdown" } as const;

/** The text the page assembles for `selection` in the chosen `output`: for the defaults, the files the server is given. */
export function finalOutput(
  kit: KitSettings,
  selection: KitContextSelection,
  output: Output,
): FinalOutput {
  const prompt = kit.context.prompt(selection);
  const catalog = catalogText(kit, selection);
  if (output === "prompt") return { text: prompt, file: "prompt.md", ...MARKDOWN };
  if (output === "catalog")
    return { text: catalog, file: "catalog.json", lang: "json", mime: "application/json" };
  return {
    text: `${prompt}\n# catalog.json\n\n\`\`\`json\n${catalog}\`\`\`\n`,
    file: "context.md",
    ...MARKDOWN,
  };
}
