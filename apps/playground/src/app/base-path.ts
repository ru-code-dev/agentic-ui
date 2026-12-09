let known: { root: string; base: string } | undefined;

/**
 * Where the playground is deployed: the folder of the page's own `index.html`, read once from
 * `<meta name="app-root">` (the build writes the relative way from each route's `index.html` to the
 * deployed folder, `../` for `agent/index.html`; the dev server serves `/`). `root` is its URL path with
 * a trailing slash (`/` or `/atomic-a2ui/playground/`), so the same build works in any folder; `base` is
 * the same without the slash.
 */
function folder(): { root: string; base: string } {
  if (known === undefined) {
    const meta = document.querySelector('meta[name="app-root"]')?.getAttribute("content") ?? "/";
    const root = new URL(meta, location.href).pathname;
    known = { root, base: root.replace(/\/$/, "") };
  }
  return known;
}

/** App path (`/components`) → URL path (`/atomic-a2ui/playground/components`). */
export const toUrlPath = (appPath: string): string => `${folder().base}${appPath}`;

/**
 * App path of a page (`/components`) → its URL path with the trailing slash (`/atomic-a2ui/playground/components/`): the
 * folder of the page's own `index.html`, so a reload or a copied link loads on a host that serves a folder without a redirect.
 */
export function toPageUrl(appPath: string): string {
  const url = toUrlPath(appPath);
  return url.endsWith("/") ? url : `${url}/`;
}

/**
 * URL path (`/atomic-a2ui/playground/components/` or without the slash, `…/index.html`) → app path
 * (`/components`), its segments decoded; the deployed folder itself maps to `/`, a path outside it stays as it is.
 */
export function toAppPath(urlPath: string): string {
  const { base } = folder();
  if (!urlPath.startsWith(base)) return urlPath;
  const rest = urlPath.slice(base.length);
  if (rest !== "" && !rest.startsWith("/")) return urlPath;
  return decoded(rest.replace(/\/index\.html$/, "").replace(/\/+$/, "")) || "/";
}

/** A path as the file and folder names it holds: the browser percent-encodes a segment outside ASCII (`07-заказ`); a malformed escape stays as it is. */
function decoded(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** URL of a file in `public/` (e.g. `tokenizers/qwen2.5/tokenizer.json`) under the deployed folder. */
export const publicUrl = (file: string): string => `${folder().root}${file}`;
