import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

/**
 * A bundler plugin (Rollup/Rolldown/Vite shape) for tsdown and Vite configs: `import x from "./file?raw"` is the file's
 * text, resolved next to the importing module. Every other import is left to the bundler.
 */
export const rawText = {
  name: "raw-text",
  resolveId(source: string, importer?: string) {
    if (!source.endsWith("?raw") || importer === undefined) return null;
    return resolve(dirname(importer), source);
  },
  load(id: string) {
    if (!id.endsWith("?raw")) return null;
    return `export default ${JSON.stringify(readFileSync(id.slice(0, -4), "utf8"))};`;
  },
};
