import { describe, expect, it } from "vite-plus/test";
import { describeComponents } from "atomic-a2ui/tooling";
import { componentDocs } from "../src/docs.ts";
import { registered } from "./support/sample.ts";

const prop = (name: string, style: boolean) => ({
  name,
  values: "string",
  description: `the ${name}`,
  required: !style,
  style,
});

describe("componentDocs", () => {
  const docs = componentDocs();
  const infos = describeComponents();
  const infoOf = (name: string) => infos.find((info) => info.name === name);
  const styleProps = (name: string) => infoOf(name)?.props.filter((prop) => prop.style) ?? [];

  it("documents every catalog component with its description, in catalog order", () => {
    expect(docs.map((doc) => doc.name)).toEqual(registered());
    expect(docs.length).toBeGreaterThan(0);
    for (const doc of docs) expect(doc.description, doc.name).toBe(infoOf(doc.name)?.description);
  });

  it("lists each prop with its accepted values as the type and whether it is required", () => {
    const withRequired = infos.find((info) => info.props.some((prop) => prop.required));
    const enumerated = infos
      .flatMap((info) => info.props.map((prop) => ({ ...prop, owner: info.name })))
      .find((prop) => !prop.style && prop.values.includes('" | "'));
    expect(withRequired).toBeDefined();
    expect(enumerated).toBeDefined();
    for (const doc of docs)
      for (const prop of infoOf(doc.name)?.props.filter((candidate) => !candidate.style) ?? [])
        expect(
          doc.props.find((row) => row.name === prop.name),
          `${doc.name}.${prop.name}`,
        ).toEqual({
          name: prop.name,
          required: prop.required,
          type: prop.values,
          values: "",
          description: prop.description,
        });
    const required = withRequired?.props.find((prop) => prop.required);
    expect(
      docs
        .find((doc) => doc.name === withRequired?.name)
        ?.props.find((row) => row.name === required?.name)?.required,
    ).toBe(true);
    expect(
      docs
        .find((doc) => doc.name === enumerated?.owner)
        ?.props.find((row) => row.name === enumerated?.name)?.type,
    ).toMatch(/^"[^"]+"( \| "[^"]+")+$/);
  });

  it("shows the style props as one last row: the keys the component allows, never a row of their own", () => {
    expect(docs.some((doc) => styleProps(doc.name).length > 0)).toBe(true);
    for (const doc of docs) {
      const styles = styleProps(doc.name);
      for (const style of styles)
        expect(
          doc.props.map((prop) => prop.name),
          doc.name,
        ).not.toContain(style.name);
      expect(
        doc.props.filter((prop) => prop.name === "style props"),
        doc.name,
      ).toHaveLength(styles.length > 0 ? 1 : 0);
      if (styles.length > 0)
        expect(doc.props.at(-1), doc.name).toMatchObject({
          name: "style props",
          type: "tokens",
          required: false,
          description: styles.map((style) => style.name).join(", "),
        });
    }
  });

  it("documents a component without style props with its own props only: no style row", () => {
    const [styled, plain] = componentDocs([
      {
        name: "Styled",
        description: "styled",
        groups: [],
        props: [prop("text", false), prop("p", true)],
      },
      { name: "Plain", description: "plain", groups: [], props: [prop("text", false)] },
    ]);
    expect(styled?.props.map((row) => row.name)).toEqual(["text", "style props"]);
    expect(plain?.props.map((row) => row.name)).toEqual(["text"]);
    expect(plain?.props.at(-1)).toMatchObject({ name: "text", required: true, type: "string" });
  });

  it("[ATOMIC-R17] keeps a required style prop as a row of its own, marked required, out of the style row", () => {
    const [doc] = componentDocs([
      {
        name: "Spacer",
        description: "spacer",
        groups: [],
        props: [{ ...prop("h", true), required: true }, prop("p", true)],
      },
    ]);
    expect(doc?.props.map((row) => [row.name, row.required])).toEqual([
      ["h", true],
      ["style props", false],
    ]);
    expect(doc?.props.at(-1)?.description).toBe("p");
  });

  it("groups the keys of the style row by the values they accept", () => {
    const widest = docs
      .map((doc) => ({ doc, styles: styleProps(doc.name) }))
      .toSorted((a, b) => b.styles.length - a.styles.length)[0];
    expect(widest).toBeDefined();
    const groups = new Map<string, string[]>();
    for (const { name, values } of widest?.styles ?? [])
      groups.set(values, [...(groups.get(values) ?? []), name]);
    expect(groups.size).toBeGreaterThan(1);
    const row = widest?.doc.props.at(-1)?.values ?? "";
    expect(row.split(" · ")).toEqual(
      [...groups].map(([values, names]) => `${names.join(", ")}: ${values}`),
    );
  });

  it("has no tags; its sources are the component's wrapper and its schema, found by the folder its name comes from", () => {
    for (const doc of docs) {
      expect([doc.tags, doc.cardTags]).toEqual([[], []]);
      expect(
        doc.sources.map((source) => source.label),
        doc.name,
      ).toEqual(["React", "Contract"]);
      expect(
        doc.sources.map((source) => source.lang),
        doc.name,
      ).toEqual(["tsx", "typescript"]);
      const [react, contract] = doc.sources;
      expect(react?.title, doc.name).toMatch(
        /^atomic-a2ui\/src\/components\/[^/]+\/component\.tsx$/,
      );
      expect(contract?.title, doc.name).toMatch(
        /^atomic-a2ui\/src\/components\/[^/]+\/schema\.ts$/,
      );
      expect(react?.title.replace(/[^/]+$/, ""), doc.name).toBe(
        contract?.title.replace(/[^/]+$/, ""),
      );
      expect(react?.code, doc.name).toContain("export default");
      expect(contract?.code, doc.name).toContain(JSON.stringify(doc.description));
    }
  });

  it("[ATOMIC-R17] names its slug after the folder of its sources: lower-case words, the component's name in PascalCase", () => {
    expect(docs.length).toBeGreaterThan(0);
    for (const doc of docs) {
      expect(doc.slug, doc.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(doc.sources[0]?.title, doc.name).toBe(
        `atomic-a2ui/src/components/${doc.slug}/component.tsx`,
      );
      expect(
        doc.slug
          .split("-")
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(""),
        doc.name,
      ).toBe(doc.name);
    }
    expect(new Set(docs.map((doc) => doc.slug)).size).toBe(docs.length);
  });

  it("[ATOMIC-R17] a multi-word name's slug is its folder's hyphenated form, found among the sources by the registry's naming rule", () => {
    const info = { name: "BoundNote", description: "a note", groups: [], props: [] };
    const sources = {
      "src/components/bound-note/component.tsx": "export default BoundNote;",
      "src/components/bound-note/schema.ts": 'export default schema({}, "a note");',
      "src/components/boundnote/component.tsx": "export default Boundnote;",
      "src/components/boundnote/schema.ts": 'export default schema({}, "another");',
    };
    const [doc] = componentDocs([info], sources);
    expect(doc?.slug).toBe("bound-note");
    expect(doc?.sources.map((source) => source.title)).toEqual([
      "atomic-a2ui/src/components/bound-note/component.tsx",
      "atomic-a2ui/src/components/bound-note/schema.ts",
    ]);
    expect(componentDocs([{ ...info, name: "Boundnote" }], sources)[0]?.slug).toBe("boundnote");
    expect(componentDocs([{ ...info, name: "Orphan" }], sources)[0]).toMatchObject({
      slug: "",
      sources: [],
    });
  });
});
