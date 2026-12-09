import { afterEach, describe, expect, it, vi } from "vite-plus/test";

/** Loads the module as a page does: its `<meta name="app-root">` (relative to the page URL) is read at import. */
async function load(root: string | undefined, pathname: string) {
  document.head.innerHTML = root === undefined ? "" : `<meta name="app-root" content="${root}">`;
  history.replaceState(null, "", pathname);
  vi.resetModules();
  return import("./base-path.ts");
}

afterEach(() => {
  document.head.innerHTML = "";
  history.replaceState(null, "", "/");
});

describe("base path [R2-STATIC]", () => {
  it("is a no-op without a meta (the dev server serves from /)", async () => {
    const { toAppPath, toUrlPath, publicUrl } = await load(undefined, "/components/Flex");
    expect(toUrlPath("/components")).toBe("/components");
    expect(toAppPath("/llm-context")).toBe("/llm-context");
    expect(toAppPath("/")).toBe("/");
    expect(publicUrl("tokenizers/qwen2.5/tokenizer.json")).toBe(
      "/tokenizers/qwen2.5/tokenizer.json",
    );
  });

  it("finds the deployed folder from the depth of the route's own index.html", async () => {
    const deep = await load("../..", "/atomic-a2ui/playground/components/Flex/");
    expect(deep.toUrlPath("/preview")).toBe("/atomic-a2ui/playground/preview");
    expect(deep.publicUrl("tokenizers/t.json")).toBe("/atomic-a2ui/playground/tokenizers/t.json");
    const shallow = await load("../", "/atomic-a2ui/playground/agent/");
    expect(shallow.toUrlPath("/api")).toBe("/atomic-a2ui/playground/api");
    const top = await load("./", "/x/");
    expect(top.toUrlPath("/agent")).toBe("/x/agent");
    const root = await load("./", "/");
    expect(root.toUrlPath("/agent")).toBe("/agent");
  });

  it("makes the URL of a page with the trailing slash, so a reload loads the folder's own index.html [R2-STATIC]", async () => {
    const { toPageUrl } = await load("../", "/x/agent/");
    expect(toPageUrl("/components/Flex")).toBe("/x/components/Flex/");
    expect(toPageUrl("/preview/")).toBe("/x/preview/");
    expect(toPageUrl("/")).toBe("/x/");
    const dev = await load(undefined, "/components");
    expect(dev.toPageUrl("/components")).toBe("/components/");
    expect(dev.toPageUrl("/")).toBe("/");
  });

  it("maps the URL path of a route, with or without the trailing slash, to its app path", async () => {
    const { toAppPath } = await load("../", "/agentic-ui/agent/");
    expect(toAppPath("/agentic-ui/components/Button")).toBe("/components/Button");
    expect(toAppPath("/agentic-ui/components/Button/")).toBe("/components/Button");
    expect(toAppPath("/agentic-ui/preview/")).toBe("/preview");
    expect(toAppPath("/agentic-ui")).toBe("/");
    expect(toAppPath("/agentic-ui/")).toBe("/");
    expect(toAppPath("/agentic-ui/index.html")).toBe("/");
    expect(toAppPath("/agentic-ui/agent/index.html")).toBe("/agent");
    expect(toAppPath("/agentic-uix/components")).toBe("/agentic-uix/components");
  });

  it("[ATOMIC-R17] reads a segment the browser percent-encodes as the file name it names (a demo file named in Cyrillic or with a space)", async () => {
    const { toAppPath, toPageUrl } = await load("../", "/agentic-ui/agent/");
    expect(toAppPath("/agentic-ui/workspace/examples/07-%D0%B7%D0%B0%D0%BA%D0%B0%D0%B7/")).toBe(
      "/workspace/examples/07-заказ",
    );
    expect(toAppPath("/agentic-ui/workspace/examples/07%20order")).toBe(
      "/workspace/examples/07 order",
    );
    expect(toAppPath(new URL(toPageUrl("/workspace/examples/07-заказ"), "http://h").pathname)).toBe(
      "/workspace/examples/07-заказ",
    );
    expect(toAppPath("/agentic-ui/workspace/examples/%E0%A4%A")).toBe(
      "/workspace/examples/%E0%A4%A",
    );
  });
});
