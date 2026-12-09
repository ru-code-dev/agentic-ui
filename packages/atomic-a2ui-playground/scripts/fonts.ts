import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";

/**
 * The kit's build (tsdown) and the web fonts of its CSS: rolldown extracts every imported `.css` into `dist/index.css`
 * but does not load the font files its `url()`s name (`[UNLOADABLE_DEPENDENCY]`), and the extracted CSS is not
 * imported by `dist/index.mjs`. This plugin, for every CSS file the source imports:
 *  - emits each font a relative `url()` names (no scheme, no leading `/` or `#`: `x.woff2`, `fonts/x.woff2`, `./`,
 *    `../`; a `url()` inside a CSS comment, or one naming no font file, is left alone) into `dist/fonts/<file>`
 *    and writes the `url()` as `"./fonts/<file>"`, quoted, relative to `dist/index.css` (the owner's CSS may sit in
 *    any folder of `src/` with any relative URL); a URL naming no file,
 *    or two different files of one name (from any CSS files), fail the build with a message naming them;
 *  - tells the bundler the carried font URLs are external (nothing to load), and fails on a font the transform did not
 *    carry (never a URL that stays in the CSS and 404s on a host); a font imported from JavaScript (a dependency's
 *    `import "./icons.woff2"`) is no CSS `url()` and fails the same way: serve it from the host (an absolute or a
 *    scheme URL stays as written) or declare it in a CSS `@font-face`;
 *  - prepends `import "./index.css"` to the entry chunk, so a host that bundles the kit gets the CSS and its fonts
 *    (Vite rewrites the `url()`s to its own assets, relative to the CSS it writes).
 */
const EXTENSIONS = /\.(?:woff2?|ttf|otf|eot)$/;
const URL = /\/\*[\s\S]*?\*\/|url\(\s*(["']?)([^"')]*?)\1\s*\)/g;
const ABSOLUTE = /^(?:[a-z][a-z0-9+.-]*:|\/|#)/i;
const CARRIED = /^\.\/fonts\/([^/]+)$/;
const DECLARATION = /\.d\.[cm]?ts$/;

interface Emitter {
  emitFile(file: { type: "asset"; fileName: string; source: Uint8Array }): string;
}

interface Output {
  readonly type: "asset" | "chunk";
  readonly fileName: string;
  readonly isEntry?: boolean;
  code?: string;
}

/** The fonts carried so far in this build: `dist/fonts/<name>` → the source file it holds. */
const carried = new Map<string, string>();

const isRelativeFont = (target: string): boolean =>
  EXTENSIONS.test(target) && !ABSOLUTE.test(target);

/**
 * Every relative font `url()` of `cssFile`'s text `code` becomes `url("./fonts/<name>")`; the file is emitted once per
 * build (`known`: the names already carried, with their files; two different files of one name throw).
 */
export function rewriteFontUrls(
  code: string,
  cssFile: string,
  emit: Emitter["emitFile"],
  known: Map<string, string> = new Map(),
): { code: string; fonts: string[] } {
  const fonts: string[] = [];
  const rewritten = code.replaceAll(URL, (match, _quote?: string, target?: string) => {
    if (target === undefined || !isRelativeFont(target)) return match;
    const file = resolve(dirname(cssFile), target);
    const name = basename(file);
    const other = known.get(name);
    if (other !== undefined && other !== file)
      throw new Error(`${cssFile}: two fonts named ${name} (${other} and ${file})`);
    if (!existsSync(file)) throw new Error(`${cssFile}: url(${target}) names no file (${file})`);
    if (other === undefined) {
      known.set(name, file);
      emit({ type: "asset", fileName: `fonts/${name}`, source: readFileSync(file) });
    }
    if (!fonts.includes(name)) fonts.push(name);
    return `url("./fonts/${name}")`;
  });
  return { code: rewritten, fonts };
}

/** Every entry chunk of JavaScript (not a declaration file) starts with an import of each emitted CSS file. */
export function importCss(bundle: Record<string, Output>): string[] {
  const outputs = Object.values(bundle);
  const css = outputs.filter(({ type, fileName }) => type === "asset" && fileName.endsWith(".css"));
  const entries = outputs.filter(
    ({ type, fileName, isEntry }) =>
      type === "chunk" && isEntry === true && !DECLARATION.test(fileName),
  );
  if (css.length === 0) return [];
  for (const chunk of entries)
    chunk.code = `${css.map(({ fileName }) => `import "./${fileName}";\n`).join("")}${chunk.code ?? ""}`;
  return entries.map(({ fileName }) => fileName);
}

export const fonts = {
  name: "kit-fonts",
  buildStart() {
    carried.clear();
  },
  resolveId(source: string, importer?: string) {
    if (!EXTENSIONS.test(source)) return null;
    const name = CARRIED.exec(source)?.[1];
    if (ABSOLUTE.test(source) || (name !== undefined && carried.has(name)))
      return { id: source, external: true as const };
    throw new Error(
      `${importer ?? "the bundle"}: the font ${source} was not carried into dist/fonts (a relative url() of an imported CSS file is)`,
    );
  },
  transform(this: Emitter, code: string, id: string) {
    if (!id.endsWith(".css")) return null;
    return { code: rewriteFontUrls(code, id, this.emitFile.bind(this), carried).code, map: null };
  },
  generateBundle(_options: unknown, bundle: Record<string, Output>) {
    importCss(bundle);
  },
};
