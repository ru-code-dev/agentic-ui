import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vite-plus/test";

const here = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "atomic-lint-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
writeFileSync(join(dir, "package.json"), '{ "private": true }\n');
cpSync(join(here, ".oxlintrc.json"), join(dir, ".oxlintrc.json"));
cpSync(join(here, "lint", "oxlint-plugin.mjs"), join(dir, "lint", "oxlint-plugin.mjs"));

const write = (path: string, text: string): string => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
  return path;
};

function lint(file: string, cwd = dir): string[] {
  let out: string;
  try {
    out = execFileSync(
      join(here, "node_modules", ".bin", "vp"),
      ["lint", "-c", ".oxlintrc.json", "--format", "json", file],
      { cwd, encoding: "utf8" },
    );
  } catch (error) {
    out = (error as { stdout: string }).stdout;
  }
  const { diagnostics } = JSON.parse(out) as { diagnostics: { code: string }[] };
  return diagnostics.map((diagnostic) => diagnostic.code);
}

const kit =
  'import { Box } from "@chakra-ui/react";\nimport { css } from "@emotion/react";\nimport { motion } from "framer-motion";\nimport { useState } from "react";\nexport const all = [Box, css, motion, useState];\n';

const render = (specifier: string) =>
  `import type { FC } from "react";\n${specifier}\nexport const X: FC<typeof schema> = () => null;\n`;

const effect = (body: string) =>
  `import { useEffect, useLayoutEffect } from "react";\nexport function F({ end }: { end: { current: HTMLElement | null } }) {\n  useEffect(${body});\n  useLayoutEffect(() => {\n    end.current?.focus();\n  });\n  return null;\n}\n`;

describe("atomic's own lint rules (.oxlintrc.json and lint/oxlint-plugin.mjs)", () => {
  it("[A4b-R1, INT-04, NODE-SAFE] a UI library, CSS-in-JS or CSS file import is an error anywhere in src/ (a component too), and allowed in tests", () => {
    for (const path of ["src/render/x.tsx", "src/components/x/component.tsx"]) {
      expect(lint(write(path, kit)), path).toEqual(Array(3).fill("eslint(no-restricted-imports)"));
    }
    expect(lint(write("src/components/x/schema.ts", kit))).toEqual(
      Array(4).fill("eslint(no-restricted-imports)"),
    );
    expect(lint(write("src/components/x/component.tsx", 'import "./x.css";\n')).toSorted()).toEqual(
      ["eslint(no-restricted-imports)", "import(no-unassigned-import)"],
    );
    expect(lint(write("tests/support/x.tsx", kit))).toEqual([]);
  });

  it("a component.tsx imports its schema as a type only; a schema.ts never imports a style table", () => {
    write("src/components/x/schema.ts", "export default 1;\n");
    write("src/render/schema.ts", "export default 1;\n");
    expect(
      lint(write("src/components/x/component.tsx", render('import schema from "./schema.ts";'))),
    ).toEqual(["atomic(schema-type-only)"]);
    expect(
      lint(
        write(
          "src/components/x/component.tsx",
          render('import { type schema } from "./schema.ts";'),
        ),
      ),
    ).toEqual([]);
    expect(
      lint(
        write("src/components/x/component.tsx", render('import type schema from "./schema.ts";')),
      ),
    ).toEqual([]);
    expect(lint(write("src/render/x.tsx", render('import schema from "./schema.ts";')))).toEqual(
      [],
    );
    expect(
      lint(
        write(
          "src/components/x/schema.ts",
          'import { FONT_SIZE } from "../../styles/tokens.ts";\nexport const all = [FONT_SIZE];\n',
        ),
      ),
    ).toEqual(["eslint(no-restricted-imports)"]);
  });

  it("[NODE-SAFE] a schema.ts imports neither React, @a2ui/react nor a component; zod and web_core are fine", () => {
    const browser =
      'import { createElement } from "react";\nimport { A2uiSurface } from "@a2ui/react/v0_9";\nimport { TitleView } from "./component.tsx";\nexport const all = [createElement, A2uiSurface, TitleView];\n';
    expect(lint(write("src/components/x/schema.ts", browser))).toEqual(
      Array(3).fill("eslint(no-restricted-imports)"),
    );
    const zod =
      'import { DynamicStringSchema } from "@a2ui/web_core/v0_9";\nimport { z } from "zod";\nexport const all = [DynamicStringSchema, z];\n';
    expect(lint(write("src/components/x/schema.ts", zod))).toEqual([]);
  });

  it("[ATOMIC-R17] src/styles/ is imported by src/components/** and tests only: the contract, validation, render, the entries and the scripts never reach it", () => {
    const uses = 'import { cssOf } from "../styles/css.ts";\nexport const all = [cssOf];\n';
    const deeper = 'import { cssOf } from "../../styles/css.ts";\nexport const all = [cssOf];\n';
    const reexport = 'export { cssOf } from "./styles/css.ts";\n';
    for (const path of ["src/contract/x.ts", "src/validation/x.ts", "src/render/x.tsx"])
      expect(lint(write(path, uses)), path).toEqual(["atomic(styles-in-components-only)"]);
    expect(
      lint(
        write(
          "scripts/x.ts",
          'import { cssOf } from "../src/styles/css.ts";\nexport const all = [cssOf];\n',
        ),
      ),
    ).toEqual(["atomic(styles-in-components-only)"]);
    expect(lint(write("src/index.ts", reexport))).toEqual(["atomic(styles-in-components-only)"]);
    expect(
      lint(
        write(
          "src/validate.ts",
          'import type { X } from "./styles/tokens.ts";\nexport const all: X[] = [];\n',
        ),
      ),
    ).toEqual(["atomic(styles-in-components-only)"]);
    const lazy = 'export const css = async () => (await import("../styles/css.ts")).cssOf({});\n';
    expect(lint(write("src/render/lazy.ts", lazy)), "a dynamic import").toEqual([
      "atomic(styles-in-components-only)",
    ]);
    expect(lint(write("src/components/x/component.tsx", deeper))).toEqual([]);
    expect(lint(write("tests/src/styles/x.test.ts", deeper))).toEqual([]);
    expect(
      lint(write("src/contract/plain.ts", 'import { z } from "zod";\nexport const all = [z];\n')),
    ).toEqual([]);
  });

  it("[ATOMIC-R17] the styles guard reads the path inside the linted folder and the import's target: a checkout under a folder named tests, the folder itself, another styles/ folder", () => {
    const uses = 'import { cssOf } from "../styles/css.ts";\nexport const all = [cssOf];\n';
    const checkout = join(dir, "tests", "ci", "atomic");
    cpSync(join(dir, ".oxlintrc.json"), join(checkout, ".oxlintrc.json"));
    cpSync(join(dir, "lint"), join(checkout, "lint"), { recursive: true });
    write("tests/ci/atomic/package.json", '{ "private": true }\n');
    write("tests/ci/atomic/src/contract/x.ts", uses);
    expect(lint("src/contract/x.ts", checkout), "a checkout under a folder named tests").toEqual([
      "atomic(styles-in-components-only)",
    ]);
    const folder = 'import { cssOf } from "../styles";\nexport const all = [cssOf];\n';
    expect(lint(write("src/contract/folder.ts", folder)), "the folder itself").toEqual([
      "atomic(styles-in-components-only)",
    ]);
    const other =
      'import { a } from "../../tests/styles/a.ts";\nimport { b } from "@acme/styles/b";\nexport const all = [a, b];\n';
    expect(lint(write("src/contract/other.ts", other)), "another styles/ folder").toEqual([]);
    expect(
      lint(
        write(
          "src/styles/x.ts",
          'import { RADIUS } from "./tokens.ts";\nexport const all = [RADIUS];\n',
        ),
      ),
      "the folder's own files",
    ).toEqual([]);
    const inner = 'import { cssOf } from "../../styles/css.ts";\nexport const all = [cssOf];\n';
    expect(lint(write("src/contract/tests/x.ts", inner)), "a tests/ folder inside src/").toEqual([
      "atomic(styles-in-components-only)",
    ]);
  });

  it("`import * as` is an error everywhere, the generated registry included", () => {
    const text = 'import * as every from "./every.ts";\nexport const all = every;\n';
    expect(lint(write("src/x.ts", text))).toEqual(["import(no-namespace)"]);
    expect(lint(write("src/components/schemas.generated.ts", text))).toEqual([
      "import(no-namespace)",
    ]);
  });

  it("`export * from` and `export * as` are errors, in a barrel too", () => {
    expect(lint(write("src/star.ts", 'export * from "./a.ts";\n'))).toEqual([
      "atomic(no-export-star)",
    ]);
    expect(lint(write("src/index.ts", 'export * as a from "./a.ts";\n'))).toEqual([
      "atomic(no-export-star)",
    ]);
    expect(lint(write("src/named.ts", 'export { a } from "./a.ts";\n'))).toEqual([]);
  });

  it("an effect callback needs a block body", () => {
    expect(lint(write("src/effect.tsx", effect("() => end.current?.focus()")))).toEqual([
      "atomic(effect-block-body)",
    ]);
    expect(lint(write("src/ok.tsx", effect("() => {\n    end.current?.focus();\n  }")))).toEqual(
      [],
    );
  });
});
