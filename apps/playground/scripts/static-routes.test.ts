import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vite-plus/test";
import { rootOf, routeDocument, routesOf, staticRoutes } from "./static-routes.ts";

const ENTRY = `<!doctype html>
<html>
  <head>
    <meta name="app-root" content="/" />
    <script type="module" crossorigin src="./assets/main-1.js"></script>
    <link rel="modulepreload" crossorigin href="./assets/kit-2.js">
    <link rel="stylesheet" crossorigin href="./assets/app-3.css">
  </head>
  <body><a href="https://example.com/">out</a></body>
</html>`;

const kit = {
  componentDemos: [{ id: "button" }, { id: "flex" }],
  compositionDemos: [{ id: "01-client-card" }],
  integrations: [{ slug: "byo-chat" }],
};

describe("static routes [R2-STATIC]", () => {
  it("[ATOMIC-R17] lists a document for the fixed pages and, per kit, for every Workspace and full-screen URL of its demos, every component page and every integration page, once, whatever the folder's name", () => {
    const other = {
      componentDemos: [{ id: "button" }, { id: "detail-card-variant-1" }],
      compositionDemos: [],
      integrations: [],
    };
    expect(routesOf([kit, other])).toEqual([
      "",
      "workspace",
      "components",
      "llm-context",
      "agent",
      "integration",
      "preview",
      "workspace/examples/01-client-card",
      "workspace/components/button",
      "workspace/components/flex",
      "preview/examples/01-client-card",
      "preview/components/button",
      "preview/components/flex",
      "components/button",
      "components/flex",
      "integration/byo-chat",
      "workspace/components/detail-card-variant-1",
      "preview/components/detail-card-variant-1",
      "components/detail-card-variant-1",
    ]);
  });

  it("names the way up from a route's document to the deployed folder", () => {
    expect(rootOf("")).toBe("./");
    expect(rootOf("agent")).toBe("../");
    expect(rootOf("components/flex")).toBe("../../");
    expect(rootOf("workspace/examples/01-client-card")).toBe("../../../");
  });

  it("rewrites the entry document by depth: asset URLs, the app root, the trailing-slash redirect", () => {
    const deep = routeDocument(ENTRY, "components/flex");
    expect(deep).toContain('src="../../assets/main-1.js"');
    expect(deep).toContain('href="../../assets/kit-2.js"');
    expect(deep).toContain('href="../../assets/app-3.css"');
    expect(deep).toContain('<meta name="app-root" content="../../">');
    expect(deep).toContain('href="https://example.com/"');
    expect(deep).toContain("<head><script>if(!/(\\/|\\.html)$/.test(location.pathname))");
    const root = routeDocument(ENTRY, "");
    expect(root).toContain('src="./assets/main-1.js"');
    expect(root).toContain('content="./"');
  });

  it("writes the documents next to the entry in a build, and refuses an entry it cannot rewrite", async () => {
    const emitted: { fileName: string; source: string }[] = [];
    const plugin = staticRoutes(async () => [kit]);
    const applies = plugin.apply as (config: object, env: object) => boolean;
    expect(applies({}, { command: "build" })).toBe(true);
    expect(applies({}, { command: "serve", isPreview: true })).toBe(true);
    expect(applies({}, { command: "serve", mode: "development" })).toBe(false);
    const { handler } = plugin.generateBundle as unknown as {
      handler: (
        this: { emitFile: (file: { fileName: string; source: string }) => void },
        options: object,
        bundle: Record<string, { type: string; source: string }>,
      ) => Promise<void>;
    };
    const entry = { type: "asset", source: ENTRY };
    await handler.call({ emitFile: (file) => emitted.push(file) }, {}, { "index.html": entry });
    expect(emitted.map((file) => file.fileName)).toEqual([
      "workspace/index.html",
      "components/index.html",
      "llm-context/index.html",
      "agent/index.html",
      "integration/index.html",
      "preview/index.html",
      "workspace/examples/01-client-card/index.html",
      "workspace/components/button/index.html",
      "workspace/components/flex/index.html",
      "preview/examples/01-client-card/index.html",
      "preview/components/button/index.html",
      "preview/components/flex/index.html",
      "components/button/index.html",
      "components/flex/index.html",
      "integration/byo-chat/index.html",
    ]);
    expect(entry.source).toContain('content="./"');
    await expect(handler.call({ emitFile: () => {} }, {}, {})).rejects.toThrow(/no index.html/);
    await expect(
      handler.call(
        { emitFile: () => {} },
        {},
        { "index.html": { type: "asset", source: "<html>" } },
      ),
    ).rejects.toThrow(/app-root/);
  });

  it("`vp preview` redirects a folder URL to its slash and leaves files and unknown paths alone", () => {
    const folder = mkdtempSync(join(tmpdir(), "static-routes-"));
    mkdirSync(join(folder, "dist", "agent"), { recursive: true });
    writeFileSync(join(folder, "dist", "agent", "index.html"), "x");
    writeFileSync(join(folder, "dist", "app.js"), "x");
    const use = vi.fn();
    const hook = staticRoutes(async () => []).configurePreviewServer as (server: object) => void;
    hook({ config: { root: folder, build: { outDir: "dist" } }, middlewares: { use } });
    const [middleware] = use.mock.calls[0] as [
      (request: object, response: object, next: () => void) => void,
    ];
    const ask = (url: string) => {
      const end = vi.fn();
      const writeHead = vi.fn(() => ({ end }));
      const next = vi.fn();
      middleware({ url }, { writeHead }, next);
      return { writeHead, next };
    };
    const folderUrl = ask("/agent?kit=atomic");
    expect(folderUrl.writeHead).toHaveBeenCalledWith(301, { Location: "/agent/?kit=atomic" });
    expect(folderUrl.next).not.toHaveBeenCalled();
    for (const url of ["/agent/", "/app.js", "/nothing", "/../outside"])
      expect(ask(url).next, url).toHaveBeenCalled();
  });
});
