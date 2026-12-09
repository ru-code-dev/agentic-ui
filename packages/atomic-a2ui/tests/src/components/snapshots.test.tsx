import { render } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { componentFolders, componentName } from "../../../scripts/components.mjs";
import { COMPONENT_APIS } from "../../../src/components/schemas.generated.ts";
import { A2UISurface, type A2UIFailure } from "../../../src/render/surface.tsx";
import { renderData, surface } from "../../support/render.tsx";
import { enumOptions, minimalInstance } from "../../support/sample.ts";

const components = join(process.cwd(), "src", "components");
const folders = componentFolders(components);
const folderOf = (name: string): string =>
  folders.find((folder) => componentName(folder) === name) ?? name;

/** The props of one component's snapshot instance: its required props from its schema, then its `sample.json` (optional, the author's) over them. */
function instanceOf(name: string, schema: (typeof COMPONENT_APIS)[number]["schema"]): object {
  const sample = join(components, folderOf(name), "sample.json");
  const own = existsSync(sample) ? (JSON.parse(readFileSync(sample, "utf8")) as object) : {};
  return { id: "root", component: name, ...minimalInstance(schema), ...own };
}

const refused = (name: string, instance: object, failures: readonly A2UIFailure[]): string =>
  `${name}: ${JSON.stringify(instance)} did not render (${failures.flatMap((f) => f.errors).join("; ")}); ` +
  `put the props a valid instance needs into src/components/${folderOf(name)}/sample.json`;

describe("every registered component renders as its committed snapshot", () => {
  it("the registry lists the component folders of src/components, in their order", () => {
    expect(COMPONENT_APIS.map((api) => api.name)).toEqual(folders.map(componentName));
  });

  for (const { name, schema } of COMPONENT_APIS) {
    const instance = instanceOf(name, schema);

    it(`${name}: a minimal instance (its required props from its schema, or its sample.json)`, () => {
      const failures: A2UIFailure[] = [];
      const { container } = renderData(surface(name, [instance]), {
        onError: (failure) => failures.push(failure),
      });
      expect(failures, refused(name, instance, failures)).toEqual([]);
      expect(container.firstElementChild).toMatchSnapshot();
    });

    const sizes = enumOptions(schema.shape["size"]);
    if (sizes !== undefined)
      it(`${name}: every size token (${sizes.join(", ")})`, () => {
        const failures: A2UIFailure[] = [];
        const { container } = render(
          <>
            {sizes.map((size) => (
              <A2UISurface
                key={size}
                data={surface(`${name}-${size}`, [{ ...instance, size }])}
                onError={(failure) => failures.push(failure)}
              />
            ))}
          </>,
        );
        expect(failures, refused(name, instance, failures)).toEqual([]);
        expect(container).toMatchSnapshot();
      });
  }
});
