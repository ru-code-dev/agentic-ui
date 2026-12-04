import type { KitComponentDoc, KitPropDoc, KitSource } from "@agentic-ui/kit-settings";
import { componentSources, describeComponents, type PropInfo } from "atomic-a2ui/tooling";

const sourceOf = (
  name: string,
  file: string,
  label: string,
  lang: KitSource["lang"],
): KitSource[] =>
  Object.entries(componentSources)
    .filter(([path]) => path.endsWith(`/${name.toLowerCase()}/${file}`))
    .map(([path, code]) => ({ label, title: `atomic-a2ui/${path}`, lang, code }));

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

export const componentDocs = (): readonly KitComponentDoc[] =>
  describeComponents().map(({ name, description, props }) => {
    const styles = props.filter((prop) => prop.style);
    return {
      name,
      description,
      tags: [],
      cardTags: [],
      props: [
        ...props
          .filter((prop) => !prop.style)
          .map((prop) => ({
            name: prop.name,
            required: prop.required,
            type: prop.values,
            values: "",
            description: prop.description,
          })),
        styleRow(styles),
      ],
      sources: [
        ...sourceOf(name, "component.tsx", "React", "tsx"),
        ...sourceOf(name, "schema.ts", "Contract", "typescript"),
      ],
    };
  });
