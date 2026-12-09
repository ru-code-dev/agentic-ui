import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { atomicKit } from "atomic-a2ui-playground";
import { describe, expect, it } from "vite-plus/test";
import { catalogText, finalOutput, inOutput, type Piece } from "./final-output.ts";

const { defaults } = atomicKit.context;
const kitFolder = realpathSync(join(process.cwd(), "node_modules/atomic-a2ui-playground"));
const inKit = createRequire(join(kitFolder, "package.json"));
const served = (file: string) => readFileSync(inKit.resolve(`atomic-a2ui/${file}`), "utf8");

describe("the final output of the LLM context page [PG-26]", () => {
  it("is, for the default selection, the prompt.md and the catalog.json the server is given, byte for byte", () => {
    expect(finalOutput(atomicKit, defaults, "prompt").text).toBe(served("prompt.md"));
    expect(finalOutput(atomicKit, defaults, "catalog").text).toBe(served("catalog.json"));
  });

  it("names the file to save and highlights each output as what it is", () => {
    const of = (output: "prompt" | "catalog" | "both") => finalOutput(atomicKit, defaults, output);
    expect(
      [of("prompt"), of("catalog"), of("both")].map(({ file, lang, mime }) => [file, lang, mime]),
    ).toEqual([
      ["prompt.md", "markdown", "text/markdown"],
      ["catalog.json", "json", "application/json"],
      ["context.md", "markdown", "text/markdown"],
    ]);
  });

  it("holds every kind of item in Prompt and Both, and only the components in Catalog JSON", () => {
    const pieces: Piece[] = ["text", "component", "example"];
    const held = (output: "prompt" | "catalog" | "both") =>
      pieces.filter((piece) => inOutput(output, piece));
    expect([held("prompt"), held("both")]).toEqual([pieces, pieces]);
    expect(held("catalog")).toEqual(["component"]);
    const catalog = JSON.parse(finalOutput(atomicKit, defaults, "catalog").text);
    expect(Object.keys(catalog)).not.toContain("examples");
    expect(Object.keys(catalog.components)).toEqual(defaults.components);
  });

  it("puts the catalog after the prompt in Both", () => {
    const both = finalOutput(atomicKit, defaults, "both").text;
    expect(both.startsWith(served("prompt.md"))).toBe(true);
    expect(both.endsWith(`\n# catalog.json\n\n\`\`\`json\n${served("catalog.json")}\`\`\`\n`)).toBe(
      true,
    );
  });

  it("keeps in the catalog only the components of the selection, the rest of catalog.json untouched", () => {
    const text = catalogText(atomicKit, { ...defaults, components: ["Text", "Flex"] });
    const catalog = JSON.parse(text) as { components: Record<string, unknown> };
    const full = JSON.parse(served("catalog.json")) as { components: Record<string, unknown> };
    expect(Object.keys(catalog.components)).toEqual(["Flex", "Text"]);
    expect(catalog).toEqual({
      ...full,
      components: { Flex: full.components["Flex"], Text: full.components["Text"] },
    });
    expect(text.endsWith("}\n")).toBe(true);
  });

  it("follows the selection in the prompt and the catalog alike", () => {
    const selection = {
      ...defaults,
      rules: false,
      components: ["Button"],
      instructions: "Be brief.",
    };
    const prompt = finalOutput(atomicKit, selection, "prompt").text;
    expect(prompt).toContain("## Instructions\nBe brief.");
    expect(prompt).not.toContain("## Rules");
    expect(prompt).toContain("### Button —");
    expect(prompt).not.toContain("### Flex —");
    expect(
      Object.keys(
        (JSON.parse(finalOutput(atomicKit, selection, "catalog").text) as { components: object })
          .components,
      ),
    ).toEqual(["Button"]);
  });
});
