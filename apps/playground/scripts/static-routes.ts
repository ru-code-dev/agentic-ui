/**
 * R2-STATIC: the production build is a folder of plain files that works from any folder of any static host, with no
 * server rule: Vite builds with the relative base (`./assets/...`), and this plugin writes one `index.html` per route
 * (`agent/index.html`, `components/flex/index.html`, `workspace/examples/01-client-card/index.html`, ...), so a reload or a deep link finds a file. A route's copy of the
 * entry document differs from the root one in three things: the depth in its asset URLs (`../assets/...`), the
 * `<meta name="app-root">` that tells the app where the folder is (src/app/base-path.ts), and a one-line redirect to
 * the trailing slash (a host that serves the folder's `index.html` for `/agent` would otherwise resolve `../assets`
 * one level too high; hosts that redirect themselves never run it). The dev server keeps the root document untouched;
 * `vp preview` serves the folder like such a host (a folder URL without its slash is redirected to it).
 */
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Plugin } from "vite-plus";

/** The pages of one kit that have their own URL: its component demos (by folder name), its compositions (by file name) and its integrations. */
export interface KitRoutes {
  readonly componentDemos: readonly { readonly id: string }[];
  readonly compositionDemos: readonly { readonly id: string }[];
  readonly integrations: readonly { readonly slug: string }[];
}

/** The routes every kit has (`""` is the root, whose document sends the browser to `workspace/`). Keep in step with src/app/app.tsx. */
const FIXED = ["", "workspace", "components", "llm-context", "agent", "integration", "preview"];

const APP_ROOT = /<meta name="app-root" content="\/"\s*\/?>/;

const GO_TO_FOLDER = `<script>if(!/(\\/|\\.html)$/.test(location.pathname))location.replace(location.pathname+"/"+location.search+location.hash)</script>`;

/**
 * Every route to write a document for: the fixed ones, then each kit's Workspace and full-screen preview URLs of its
 * demos (`workspace/examples/<file>`, `workspace/components/<folder>`, `preview/examples/<file>`,
 * `preview/components/<folder>`), its component pages (`components/<folder>`) and its integration pages.
 */
export function routesOf(kits: readonly KitRoutes[]): string[] {
  const kitRoutes = kits.flatMap(({ componentDemos, compositionDemos, integrations }) => [
    ...compositionDemos.map(({ id }) => `workspace/examples/${id}`),
    ...componentDemos.map(({ id }) => `workspace/components/${id}`),
    ...compositionDemos.map(({ id }) => `preview/examples/${id}`),
    ...componentDemos.map(({ id }) => `preview/components/${id}`),
    ...componentDemos.map(({ id }) => `components/${id}`),
    ...integrations.map(({ slug }) => `integration/${slug}`),
  ]);
  return [...new Set([...FIXED, ...kitRoutes])];
}

/** The way from the document of `route` up to the deployed folder: `./`, `../`, `../../`. */
export const rootOf = (route: string): string =>
  route === "" ? "./" : "../".repeat(route.split("/").length);

/** The entry document built for the root, as the document of `route`. */
export function routeDocument(html: string, route: string): string {
  const root = rootOf(route);
  return html
    .replace(/(\s(?:src|href)=")\.\//g, `$1${root}`)
    .replace(APP_ROOT, `<meta name="app-root" content="${root}">`)
    .replace("<head>", `<head>${GO_TO_FOLDER}`);
}

/** Build and `vp preview`. `kits` is read when the bundle is written, so a dev server and the unit tests never load them. */
export function staticRoutes(kits: () => Promise<readonly KitRoutes[]>): Plugin {
  return {
    name: "static-routes",
    apply: (_config, { command, isPreview }) => command === "build" || isPreview === true,
    enforce: "post",
    configurePreviewServer({ config, middlewares }) {
      const folder = resolve(config.root, config.build.outDir);
      middlewares.use((request, response, next) => {
        const { pathname, search } = new URL(request.url ?? "/", "http://preview");
        const target = join(folder, decodeURIComponent(pathname));
        if (
          pathname.endsWith("/") ||
          !target.startsWith(folder) ||
          !existsSync(join(target, "index.html"))
        )
          return next();
        response.writeHead(301, { Location: `${pathname}/${search}` }).end();
      });
    },
    generateBundle: {
      order: "post",
      async handler(_options, bundle) {
        const entry = bundle["index.html"];
        if (entry?.type !== "asset")
          throw new Error("static routes: the build wrote no index.html");
        const html = String(entry.source);
        if (!APP_ROOT.test(html))
          throw new Error('static routes: index.html has no <meta name="app-root" content="/">');
        for (const route of routesOf(await kits())) {
          const source = routeDocument(html, route);
          if (route === "") entry.source = source;
          else this.emitFile({ type: "asset", fileName: `${route}/index.html`, source });
        }
      },
    },
  };
}
