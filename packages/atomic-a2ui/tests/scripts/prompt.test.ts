import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { componentFolders, componentName } from "../../scripts/components.mjs";
import { buildPrompt, promptParts } from "../../scripts/prompt.ts";
import { COMPONENT_APIS } from "../../src/components/schemas.generated.ts";

const prompt = buildPrompt();

/** The names of the components in this tree (the folders, not the test registry): none may be referenced in the prompt's fixed text. */
const registered = componentFolders(join(process.cwd(), "src", "components")).map(componentName);

/**
 * The names of `names` the text refers to as components: in code quotes (`` `Name` ``), in string quotes (`"Name"`),
 * or as an instance before a backticked prop ("A Name `action`"). A name that is also a word of the prose
 * ("Message types", "Style props", "Width") is no reference.
 */
const referenced = (text: string, names: readonly string[]): string[] =>
  names.filter((name) =>
    new RegExp(`\`${name}\`|"${name}"|\\b(?:[Aa]n?|[Tt]he)\\s+${name}\\s+\``).test(text),
  );

const jsonBlocks = (text: string): unknown[] =>
  [...text.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => JSON.parse(match[1] as string));

describe("buildPrompt", () => {
  it("[SV-C22, INT-03, ATOMIC-R17] documents every component with one style line naming its groups and single props, never a list of style prop names", () => {
    expect(COMPONENT_APIS.length).toBeGreaterThan(0);
    for (const api of COMPONENT_APIS) expect(prompt).toContain(`### ${api.name} —`);
    const components = promptParts().find((part) => part.title === "Components")?.text ?? "";
    expect(components).toContain("- style: margin + `w`");
    expect(components).toContain("- style: padding + margin + gap + dimensions + surface");
    expect(components).not.toContain("`mx`");
    expect(components).not.toContain("`maxW`");
  });

  it("[ATOMIC-R17] has one style section listing each value definition and each group once", () => {
    const styles = promptParts().find((part) => part.title === "Style props")?.text ?? "";
    expect(styles).toContain('## Style props\nValues:\n- length: integer | "<n>px" | "<n>%" —');
    expect(styles).toContain('- margin length: length | "auto" —');
    expect(styles).toContain('- max size: size | "none" —');
    expect(styles).toContain('- radius: "none" | "sm" | "md" | "lg" | "xl" | "full" | "<n>px" —');
    expect(styles).toContain(
      "Groups:\n- padding — length: `p` padding on all sides, `px` left and right padding,",
    );
    expect(styles).toContain(
      "- dimensions — size: `w` width, `h` height, `minW` minimum width, `minH` minimum height; max size: `maxW` maximum width, `maxH` maximum height",
    );
    expect(styles).toContain(
      "- surface — radius: `borderRadius` corner radius; shadow: `shadow` drop shadow",
    );
    for (const key of ["p", "mx", "gap", "maxH", "shadow"])
      expect(styles.split(`\`${key}\``)).toHaveLength(2);
    expect(prompt.split("## Style props")).toHaveLength(2);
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

  it("ships no example of its own: the examples an agent sees are the ones its caller passes", () => {
    expect(jsonBlocks(prompt)).toEqual([]);
    expect(prompt).not.toContain("## Examples");
  });

  it("names no component in its fixed text: a registered component appears only in the generated component list", () => {
    const fixed = promptParts()
      .filter((part) => part.title !== "Components")
      .map((part) => part.text)
      .join("");
    expect(referenced(fixed, registered)).toEqual([]);
    expect(fixed).toContain("- An `action` is an event;");
  });

  it("would name a component written back into the rules, while a component named like a word of the prose is no reference", () => {
    const fixed = promptParts()
      .filter((part) => part.title !== "Components")
      .map((part) => part.text)
      .join("");
    const written = [
      "- A Button `action` is an event; put every id into the action `context`.",
      "- Put the heading into a `Title`.",
      '- The root component is a "Text" or a "Grid".',
      "- The Flex `children` list names ids.",
    ].join("\n");
    expect(referenced(written, ["Button", "Title", "Text", "Grid", "Flex", "Caption"])).toEqual([
      "Button",
      "Title",
      "Text",
      "Grid",
      "Flex",
    ]);
    const prose = [
      "Message",
      "Style",
      "Width",
      "Rules",
      "Reply",
      "Gap",
      "Bind",
      "An",
      "The",
      "Use",
    ];
    for (const word of prose) expect(fixed, word).toMatch(new RegExp(`\\b${word}\\b`, "i"));
    expect(referenced(fixed, prose)).toEqual([]);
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
    ]);
    expect(promptParts({ examples: [[{ version: "v0.9" }]] }).at(-1)?.title).toBe("Examples");
  });

  it("splits the prompt without changing a byte: the texts concatenate to it", () => {
    expect(
      promptParts()
        .map((part) => part.text)
        .join(""),
    ).toBe(prompt);
    expect(prompt.endsWith("\n")).toBe(true);
    expect(prompt.endsWith("\n\n")).toBe(false);
  });

  it("starts each part with its own heading", () => {
    for (const part of promptParts().slice(1)) expect(part.text.startsWith("## ")).toBe(true);
  });

  it("takes its examples as given and drops the section when there are none", () => {
    const own = [[{ version: "v0.9", deleteSurface: { surfaceId: "mine" } }]];
    const parts = promptParts({ examples: own });
    expect(parts.at(-1)?.text).toContain('"surfaceId": "mine"');
    expect(jsonBlocks(parts.map((part) => part.text).join(""))).toEqual(own);
    const none = promptParts({ examples: [] });
    expect(none.map((part) => part.title)).not.toContain("Examples");
    expect(none.at(-1)?.text.endsWith("\n")).toBe(true);
  });

  it("documents only the chosen components and puts the instructions after the overview", () => {
    const [first, ...others] = COMPONENT_APIS.map((api) => api.name);
    const parts = promptParts({ components: [first ?? ""], instructions: "Be brief." });
    const text = parts.map((part) => part.text).join("");
    expect(text).toContain(`### ${first} —`);
    for (const other of others) expect(text).not.toContain(`### ${other} —`);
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
    ]);
  });

  it("drops the Components block when no component is chosen, and keeps the last block free of a trailing blank line", () => {
    const parts = promptParts({ components: [], examples: [], rules: false });
    expect(parts.map((part) => part.title)).toEqual(["Overview", "Message types", "Style props"]);
    expect(parts.at(-1)?.text.endsWith("\n\n")).toBe(false);
    expect(parts.at(-2)?.text.endsWith("\n\n")).toBe(true);
  });

  it("shows the given examples as JSON blocks in their order, after the rules", () => {
    const given = [
      [{ version: "v0.9", createSurface: { surfaceId: "one" } }],
      [{ version: "v0.9", deleteSurface: { surfaceId: "one" } }],
    ];
    const parts = promptParts({ examples: given });
    expect(parts.map((part) => part.title).slice(-2)).toEqual(["Rules", "Examples"]);
    expect(jsonBlocks(parts.map((part) => part.text).join(""))).toEqual(given);
  });
});
