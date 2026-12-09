import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { fonts, importCss, rewriteFontUrls } from "../scripts/fonts.ts";

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "kit-fonts-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const emitted = () => {
  const files: { fileName: string; source: Uint8Array }[] = [];
  const emit = (file: { type: "asset"; fileName: string; source: Uint8Array }) => {
    files.push(file);
    return String(files.length);
  };
  return { files, emit };
};

const css = join(dir, "src", "theme", "site.css");
mkdirSync(join(dir, "src", "theme", "files"), { recursive: true });
mkdirSync(join(dir, "src", "other"), { recursive: true });
writeFileSync(join(dir, "src", "theme", "files", "a.woff2"), "AAAA");
writeFileSync(join(dir, "src", "b.ttf"), "BBBB");
writeFileSync(join(dir, "src", "theme", "bare.woff"), "RRRR");
writeFileSync(join(dir, "src", "theme", "files", "My Font.otf"), "MMMM");
writeFileSync(join(dir, "src", "other", "a.woff2"), "CCCC");

describe("the kit build's fonts plugin", () => {
  it("emits every font a relative url() of a CSS file names (./, ../, no dot, bare, a quoted name with a space) into fonts/ and writes the url quoted, relative to dist/index.css", () => {
    const code = [
      "@font-face { src: url(./files/a.woff2) format('woff2'), url(\"../b.ttf\"), url( './files/a.woff2' ); }",
      '@font-face { src: url(files/a.woff2), url(bare.woff), url("files/My Font.otf"); }',
      "p { background: url(https://host/x.png); list-style: url(data:image/png;base64,AA==); }",
      "q { src: url(/fonts/absolute.woff2), url(#fragment.woff2), url(HTTPS://host/y.woff2); }",
    ].join("\n");
    const { files, emit } = emitted();
    const out = rewriteFontUrls(code, css, emit);
    expect(out.fonts).toEqual(["a.woff2", "b.ttf", "bare.woff", "My Font.otf"]);
    expect(out.code).toBe(
      [
        '@font-face { src: url("./fonts/a.woff2") format(\'woff2\'), url("./fonts/b.ttf"), url("./fonts/a.woff2"); }',
        '@font-face { src: url("./fonts/a.woff2"), url("./fonts/bare.woff"), url("./fonts/My Font.otf"); }',
        "p { background: url(https://host/x.png); list-style: url(data:image/png;base64,AA==); }",
        "q { src: url(/fonts/absolute.woff2), url(#fragment.woff2), url(HTTPS://host/y.woff2); }",
      ].join("\n"),
    );
    expect(files.map(({ fileName, source }) => [fileName, Buffer.from(source).toString()])).toEqual(
      [
        ["fonts/a.woff2", "AAAA"],
        ["fonts/b.ttf", "BBBB"],
        ["fonts/bare.woff", "RRRR"],
        ["fonts/My Font.otf", "MMMM"],
      ],
    );
  });

  it("refuses a url() naming no file, with the url and the file", () => {
    expect(() => rewriteFontUrls("src: url(files/none.woff2);", css, emitted().emit)).toThrow(
      /site\.css: url\(files\/none\.woff2\) names no file \(.*files\/none\.woff2\)/,
    );
  });

  it("leaves a relative url() that names no font (an image, a file without a font extension) in place and carries nothing for it, whether or not the file exists", () => {
    writeFileSync(join(dir, "src", "theme", "files", "logo.svg"), "<svg/>");
    const code =
      "p { background: url(./files/logo.svg), url(files/none.png), url('../other/a.woff2.map'); }";
    const { files, emit } = emitted();
    expect(rewriteFontUrls(code, css, emit)).toEqual({ code, fonts: [] });
    expect(files).toEqual([]);
  });

  it("ignores a url() inside a CSS comment: a commented-out rule naming a missing font does not fail the build, and a comment's font is not carried", () => {
    const code = [
      "/* @font-face { src: url(files/none.woff2); } */",
      "@font-face { src: url(./files/a.woff2); /* was url(../other/a.woff2) */ }",
      "/* url(bare.woff) */ q { src: url(bare.woff); }",
    ].join("\n");
    const { files, emit } = emitted();
    expect(rewriteFontUrls(code, css, emit)).toEqual({
      code: [
        "/* @font-face { src: url(files/none.woff2); } */",
        '@font-face { src: url("./fonts/a.woff2"); /* was url(../other/a.woff2) */ }',
        '/* url(bare.woff) */ q { src: url("./fonts/bare.woff"); }',
      ].join("\n"),
      fonts: ["a.woff2", "bare.woff"],
    });
    expect(files.map(({ fileName }) => fileName)).toEqual(["fonts/a.woff2", "fonts/bare.woff"]);
  });

  it("refuses two different files of one name, within one CSS file and across CSS files of one build (they would overwrite each other in dist/fonts)", () => {
    expect(() =>
      rewriteFontUrls("src: url(./files/a.woff2), url(../other/a.woff2);", css, emitted().emit),
    ).toThrow(/two fonts named a\.woff2 \(.*theme\/files\/a\.woff2 and .*other\/a\.woff2\)/);
    const { files, emit } = emitted();
    fonts.buildStart();
    fonts.transform.call({ emitFile: emit }, "src: url(./files/a.woff2);", css);
    expect(() =>
      fonts.transform.call(
        { emitFile: emit },
        "src: url(./a.woff2);",
        join(dir, "src", "other", "x.css"),
      ),
    ).toThrow(
      /other\/x\.css: two fonts named a\.woff2 \(.*theme\/files\/a\.woff2 and .*other\/a\.woff2\)/,
    );
    expect(
      fonts.transform.call(
        { emitFile: emit },
        "src: url(../theme/files/a.woff2);",
        join(dir, "src", "other", "y.css"),
      ),
    ).toEqual({ code: 'src: url("./fonts/a.woff2");', map: null });
    expect(files.map(({ fileName }) => fileName)).toEqual(["fonts/a.woff2"]);
  });

  it("marks a carried font url external, fails on a font it did not carry, and leaves every other module to the bundler", () => {
    fonts.buildStart();
    expect(() => fonts.resolveId("./fonts/a.woff2", css)).toThrow(
      /site\.css: the font \.\/fonts\/a\.woff2 was not carried into dist\/fonts/,
    );
    fonts.transform.call({ emitFile: emitted().emit }, "src: url(./files/a.woff2);", css);
    expect(fonts.resolveId("./fonts/a.woff2", css)).toEqual({
      id: "./fonts/a.woff2",
      external: true,
    });
    expect(() => fonts.resolveId("bare.woff2", css)).toThrow(
      /the font bare\.woff2 was not carried/,
    );
    expect(() => fonts.resolveId("./x.eot")).toThrow(
      /the bundle: the font \.\/x\.eot was not carried/,
    );
    expect(fonts.resolveId("/served/by/the/host.woff2", css)).toEqual({
      id: "/served/by/the/host.woff2",
      external: true,
    });
    expect(fonts.resolveId("https://host/y.ttf", css)).toEqual({
      id: "https://host/y.ttf",
      external: true,
    });
    expect(fonts.resolveId("./x.ts")).toBeNull();
    expect(fonts.resolveId("react")).toBeNull();
    const { emit } = emitted();
    expect(fonts.transform.call({ emitFile: emit }, "export {}", "/a/b.ts")).toBeNull();
    expect(fonts.transform.call({ emitFile: emit }, "p { color: red }", "/a/b.css")).toEqual({
      code: "p { color: red }",
      map: null,
    });
  });

  it("prepends the import of each CSS file to the JavaScript entry chunk, never to a declaration file", () => {
    const bundle = {
      "index.mjs": { type: "chunk" as const, fileName: "index.mjs", isEntry: true, code: "x();\n" },
      "index.d.mts": { type: "chunk" as const, fileName: "index.d.mts", isEntry: true, code: "" },
      "chunk-1.mjs": { type: "chunk" as const, fileName: "chunk-1.mjs", isEntry: false, code: "" },
      "index.css": { type: "asset" as const, fileName: "index.css" },
      "fonts/a.woff2": { type: "asset" as const, fileName: "fonts/a.woff2" },
    };
    expect(importCss(bundle)).toEqual(["index.mjs"]);
    expect(bundle["index.mjs"].code).toBe('import "./index.css";\nx();\n');
    expect(bundle["index.d.mts"].code).toBe("");
    expect(bundle["chunk-1.mjs"].code).toBe("");
    const plain = {
      "index.mjs": { type: "chunk" as const, fileName: "index.mjs", isEntry: true, code: "y();\n" },
    };
    fonts.generateBundle(undefined, plain);
    expect(plain["index.mjs"].code).toBe("y();\n");
  });

  it("the built dist (when present) carries the CSS, imported by index.mjs, and every font it names under dist/fonts, quoted; a URL left to the host (absolute, a scheme) is not one", () => {
    const dist = join(root, "dist");
    if (!existsSync(join(dist, "index.css"))) return;
    expect(
      readFileSync(join(dist, "index.mjs"), "utf8").startsWith('import "./index.css";\n'),
    ).toBe(true);
    const urls = [...readFileSync(join(dist, "index.css"), "utf8").matchAll(/url\(([^)]*)\)/g)]
      .map((m) => m[1] ?? "")
      .filter((url) => !/^["']?(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(url));
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url, "quoted, relative to dist/index.css").toMatch(/^"\.\/fonts\/[^/"]+"$/);
      expect(existsSync(join(dist, url.slice(1, -1))), url).toBe(true);
    }
  });
});
