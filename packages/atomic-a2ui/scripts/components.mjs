import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { componentName, FOLDER } from "./naming.mjs";

export { componentName };

const FILES = ["schema.ts", "component.tsx"];
export const CONTRACT_ORDER = ["grid", "flex", "button", "title", "text", "caption"];
export const GENERATED = ["schemas.generated.ts", "components.generated.ts"];

const identifier = (folder, kind) => {
  const name = componentName(folder);
  return `${name.charAt(0).toLowerCase()}${name.slice(1)}${kind}`;
};

const rank = (folder) => {
  const index = CONTRACT_ORDER.indexOf(folder);
  return index === -1 ? CONTRACT_ORDER.length : index;
};

export function componentFolders(dir) {
  const folders = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  for (const folder of folders) {
    if (!FOLDER.test(folder))
      throw new Error(
        `src/components/${folder}: a component folder is lower-case words joined by "-" (its name is ${componentName(folder)})`,
      );
    const missing = FILES.filter((file) => !existsSync(join(dir, folder, file)));
    if (missing.length > 0 && missing.length < FILES.length)
      throw new Error(
        `src/components/${folder}: has ${FILES.find((file) => !missing.includes(file))} but no ${missing[0]}; a component is one folder with both schema.ts and component.tsx`,
      );
  }
  return folders
    .filter((folder) => existsSync(join(dir, folder, FILES[0])))
    .toSorted((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

const schemasFile = (folders) =>
  [
    'import type { AtomicApi } from "../contract/api.ts";',
    ...folders.map(
      (folder) => `import ${identifier(folder, "Schema")} from "./${folder}/schema.ts";`,
    ),
    "",
    "export const APIS = {",
    ...folders.map(
      (folder) =>
        `  ${componentName(folder)}: { name: "${componentName(folder)}", schema: ${identifier(folder, "Schema")} },`,
    ),
    "} as const;",
    "",
    "export const COMPONENT_APIS: readonly AtomicApi[] = Object.values(APIS);",
    "",
  ].join("\n");

const componentsFile = (folders) =>
  [
    'import type { ReactComponentImplementation } from "@a2ui/react/v0_9";',
    ...(folders.length === 0
      ? []
      : [
          'import { component } from "../contract/component.tsx";',
          'import { APIS } from "./schemas.generated.ts";',
        ]),
    ...folders.map(
      (folder) => `import ${identifier(folder, "Component")} from "./${folder}/component.tsx";`,
    ),
    "",
    "export const COMPONENTS: readonly ReactComponentImplementation[] = [",
    ...folders.map(
      (folder) => `  component(APIS.${componentName(folder)}, ${identifier(folder, "Component")}),`,
    ),
    "];",
    "",
  ].join("\n");

export function registry(dir) {
  const folders = componentFolders(dir);
  const texts = [schemasFile(folders), componentsFile(folders)];
  return {
    names: folders.map(componentName),
    files: Object.fromEntries(GENERATED.map((name, index) => [name, texts[index]])),
  };
}

export function writeRegistry(dir) {
  const { names, files } = registry(dir);
  const written = [];
  for (const [name, text] of Object.entries(files)) {
    const file = join(dir, name);
    if (existsSync(file) && readFileSync(file, "utf8") === text) continue;
    writeFileSync(file, text);
    written.push(name);
  }
  return { names, written };
}

const self = fileURLToPath(import.meta.url);

if (process.argv[1] !== undefined && resolve(process.argv[1]) === self) {
  const dir = resolve(dirname(self), "..", ...process.argv.slice(2), "src", "components");
  console.log(`components: ${writeRegistry(dir).names.join(", ")}`);
}
