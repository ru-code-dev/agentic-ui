/**
 * DEC-099 package boundaries: a workspace package or app uses another one only by its package name (declared in its
 * package.json, resolving to the other's `dist/`), never by a path. `findViolations(root)` returns one
 * `{ rule, file, detail }` per breach:
 *  - leaves-package: a relative import / glob / `new URL` / tsconfig path, include or extends that leaves the folder
 *    (only the repo's own tooling may be reached: root `scripts/`, `WORKFLOW/`, `tsconfig.base.json`);
 *  - undeclared-import: an import of a workspace package its package.json does not list;
 *  - exports-outside-dist: an `exports` (or main/module/types/bin) target outside `./dist/`.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  "test-results",
  "playwright-report",
  "coverage",
]);
const CODE = /\.(?:ts|tsx|mts|cts|js|mjs|cjs)$/;
const ROOT_TSCONFIG = "tsconfig.base.json";
const ROOT_TOOLING = ["scripts", "WORKFLOW"];

const SPECIFIERS = [
  /\b(?:import|export)\b[^'"`;]*?\bfrom\s*["']([^"']+)["']/g,
  /\bimport\s*["']([^"']+)["']/g,
  /\b(?:import|require|glob|mock|doMock|importActual|importOriginal)\s*(?:<[^>()]*>)?\(\s*["'`]([^"'`]+)["'`]/g,
  /new URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url/g,
  /\b(?:join|resolve)\(\s*(?:import\.meta\.dirname|__dirname|dirname\(fileURLToPath\(import\.meta\.url\)\))\s*,\s*["'`](\.\.\/[^"'`]*)["'`]/g,
];

const readJson = (file) => JSON.parse(readFileSync(file, "utf8").replace(/^\s*\/\/.*$/gm, ""));

function workspaces(root) {
  return ["packages", "apps"].flatMap((group) => {
    const base = join(root, group);
    if (!existsSync(base)) return [];
    return readdirSync(base, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(join(base, entry.name, "package.json")))
      .map((entry) => {
        const dir = join(base, entry.name);
        const manifest = readJson(join(dir, "package.json"));
        return { root, dir, name: manifest.name, manifest };
      });
  });
}

function filesOf(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : filesOf(join(dir, entry.name));
    return [join(dir, entry.name)];
  });
}

const inside = (dir, path) => path === dir || path.startsWith(dir + sep);
const reachable = (ws, target) =>
  inside(ws.dir, target) || ROOT_TOOLING.some((folder) => inside(join(ws.root, folder), target));
const staticPart = (specifier) => specifier.split(/[*{]/)[0];
const packageNameOf = (specifier) =>
  specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");

function specifiersOf(text) {
  const isComment = (index) => {
    const line = text.slice(text.lastIndexOf("\n", index) + 1, index).trim();
    return /^(?:\/\/|\/?\*)/.test(line) || line.includes("//");
  };
  const found = SPECIFIERS.flatMap((pattern) =>
    [...text.matchAll(pattern)].filter((match) => !isComment(match.index)).map((match) => match[1]),
  );
  return [...new Set(found)];
}

function declared(manifest) {
  const sections = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];
  return new Set(sections.flatMap((section) => Object.keys(manifest[section] ?? {})));
}

function codeViolations(ws, file, names) {
  const dependencies = declared(ws.manifest);
  return specifiersOf(readFileSync(file, "utf8")).flatMap((specifier) => {
    if (specifier.startsWith(".")) {
      const target = resolve(dirname(file), staticPart(specifier));
      return reachable(ws, target) ? [] : [{ rule: "leaves-package", file, detail: specifier }];
    }
    const name = packageNameOf(specifier);
    if (names.has(name) && name !== ws.name && !dependencies.has(name))
      return [{ rule: "undeclared-import", file, detail: `${name} is not in package.json` }];
    return [];
  });
}

function tsconfigViolations(ws, file) {
  const config = readJson(file);
  const options = config.compilerOptions ?? {};
  const base = resolve(dirname(file), options.baseUrl ?? ".");
  const targets = [
    ...Object.values(options.paths ?? {})
      .flat()
      .map((path) => ["paths", resolve(base, staticPart(path))]),
    ...[...(config.include ?? []), ...(config.files ?? [])].map((path) => [
      "include",
      resolve(dirname(file), staticPart(path)),
    ]),
  ];
  const extended = [config.extends ?? []].flat().filter((path) => path.startsWith("."));
  const outside = targets
    .filter(([, target]) => !reachable(ws, target))
    .map(([kind, target]) => ({
      rule: "leaves-package",
      file,
      detail: `${kind}: ${relative(ws.dir, target)}`,
    }));
  const extendsOutside = extended
    .map((path) => resolve(dirname(file), path))
    .filter((target) => !reachable(ws, target) && target !== join(ws.root, ROOT_TSCONFIG))
    .map((target) => ({
      rule: "leaves-package",
      file,
      detail: `extends: ${relative(ws.dir, target)}`,
    }));
  return [...outside, ...extendsOutside];
}

function leaves(value) {
  if (typeof value === "string") return [value];
  return Object.values(value ?? {}).flatMap(leaves);
}

function exportViolations(ws) {
  const manifest = ws.manifest;
  const targets = [
    ...leaves(manifest.exports),
    ...["main", "module", "types", "bin"].flatMap((key) => leaves(manifest[key])),
  ];
  return targets
    .filter((target) => !target.startsWith("./dist/"))
    .map((target) => ({
      rule: "exports-outside-dist",
      file: join(ws.dir, "package.json"),
      detail: target,
    }));
}

function fileViolations(ws, file, names) {
  if (CODE.test(file)) return codeViolations(ws, file, names);
  return /(^|\/)tsconfig[^/]*\.json$/.test(file) ? tsconfigViolations(ws, file) : [];
}

export function findViolations(root) {
  const all = workspaces(root);
  const names = new Set(all.map((ws) => ws.name));
  return all.flatMap((ws) =>
    exportViolations(ws).concat(filesOf(ws.dir).flatMap((file) => fileViolations(ws, file, names))),
  );
}
