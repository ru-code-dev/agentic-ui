import { describe, expect, it } from "vite-plus/test";
import { componentDocs } from "../src/docs.ts";

describe("componentDocs", () => {
  const docs = componentDocs();

  it("documents every catalog component with its description", () => {
    expect(docs.map((doc) => doc.name)).toEqual([
      "Grid",
      "Flex",
      "Button",
      "Title",
      "Text",
      "Caption",
    ]);
    expect(docs.every((doc) => doc.description !== "")).toBe(true);
  });

  it("lists the props with their accepted values as the type", () => {
    const title = docs.find((doc) => doc.name === "Title");
    const size = title?.props.find((prop) => prop.name === "size");
    expect(size).toMatchObject({
      required: false,
      type: '"xxs" | "xs" | "sm" | "md" | "lg" | "xl" | "xxl"',
    });
    expect(title?.props.find((prop) => prop.name === "text")?.required).toBe(true);
  });

  it("shows the style props as one last row: the keys the component allows", () => {
    const rows = docs.find((doc) => doc.name === "Text")?.props ?? [];
    expect(rows.map((prop) => prop.name)).not.toContain("mx");
    expect(rows.filter((prop) => prop.name === "style props")).toHaveLength(1);
    expect(rows.at(-1)).toMatchObject({
      name: "style props",
      type: "tokens",
      required: false,
      description: "m, mx, my, mt, mb, ml, mr",
    });
  });

  it("groups the keys by the values they accept", () => {
    const flex = docs.find((doc) => doc.name === "Flex")?.props.at(-1);
    expect(flex?.values).toContain(
      'p, px, py, pt, pb, pl, pr, m, mx, my, mt, mb, ml, mr, gap: "0" | "1"',
    );
    expect(flex?.values).toContain('borderRadius: "none" | "sm"');
    expect(flex?.values).toMatch(/w, maxW, minW: "auto" \| "full"/);
  });

  it("has no tags; its sources are the component's wrapper and its schema", () => {
    for (const doc of docs) {
      expect([doc.tags, doc.cardTags]).toEqual([[], []]);
      expect(doc.sources.map((source) => source.label)).toEqual(["React", "Contract"]);
      expect(doc.sources.map((source) => source.lang)).toEqual(["tsx", "typescript"]);
      for (const source of doc.sources) expect(source.code, source.title).not.toBe("");
    }
    const button = docs.find((doc) => doc.name === "Button");
    expect(button?.sources[0]).toMatchObject({
      title: "atomic-a2ui/src/components/button/component.tsx",
    });
    expect(button?.sources[0]?.code).toContain("component(ButtonApi");
    expect(button?.sources[1]).toMatchObject({
      title: "atomic-a2ui/src/components/button/schema.ts",
    });
    expect(button?.sources[1]?.code).toContain('"Button"');
  });
});
