import type { KitComponentDoc, KitPropDoc, KitSource } from "@agentic-ui/kit-settings";
import {
  componentFiles,
  componentSources,
  describeComponents,
  type PropInfo,
} from "atomic-a2ui/tooling";

type Sources = Readonly<Record<string, string>>;

const sourceOf = (
  sources: Sources,
  name: string,
  file: string,
  label: string,
  lang: KitSource["lang"],
): KitSource[] =>
  componentFiles(sources, name)
    .filter(({ path }) => path.endsWith(`/${file}`))
    .map(({ path, code }) => ({ label, title: `atomic-a2ui/${path}`, lang, code }));

const slugOf = (sources: Sources, name: string): string =>
  componentFiles(sources, name)[0]?.path.split("/")[2] ?? "";

const styleRow = (styles: readonly PropInfo[]): KitPropDoc => {
  const keysByValues = new Map<string, string[]>();
  for (const { name, values } of styles)
    keysByValues.set(values, [...(keysByValues.get(values) ?? []), name]);
  return {
    name: "style props",
    required: false,
    type: "tokens",
    values: [...keysByValues]
      .map(([values, names]) => `${names.join(", ")}: ${values}`)
      .join(" · "),
    description: styles.map((style) => style.name).join(", "),
  };
};

export const componentDocs = (
  infos: ReturnType<typeof describeComponents> = describeComponents(),
  sources: Sources = componentSources,
): readonly KitComponentDoc[] =>
  infos.map(({ name, description, props }) => {
    const styles = props.filter((prop) => prop.style && !prop.required);
    return {
      name,
      slug: slugOf(sources, name),
      description,
      tags: [],
      cardTags: [],
      props: [
        ...props
          .filter((prop) => !prop.style || prop.required)
          .map((prop) => ({
            name: prop.name,
            required: prop.required,
            type: prop.values,
            values: "",
            description: prop.description,
          })),
        ...(styles.length > 0 ? [styleRow(styles)] : []),
      ],
      sources: [
        ...sourceOf(sources, name, "component.tsx", "React", "tsx"),
        ...sourceOf(sources, name, "schema.ts", "Contract", "typescript"),
      ],
    };
  });
