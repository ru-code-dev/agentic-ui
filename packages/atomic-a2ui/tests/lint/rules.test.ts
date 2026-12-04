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

function lint(file: string): string[] {
  let out: string;
  try {
    out = execFileSync(
      join(here, "node_modules", ".bin", "vp"),
      ["lint", "-c", ".oxlintrc.json", "--format", "json", file],
      {
        cwd: dir,
        encoding: "utf8",
      },
    );
  } catch (error) {
    out = (error as { stdout: string }).stdout;
  }
  const { diagnostics } = JSON.parse(out) as { diagnostics: { code: string }[] };
  return diagnostics.map((diagnostic) => diagnostic.code);
}

const kit =
  'import { Box } from "@chakra-ui/react";\nimport { css } from "@emotion/react";\nimport { motion } from "framer-motion";\nimport { useState } from "react";\nexport const all = [Box, css, motion, useState];\n';

const effect = (body: string) =>
  `import { useEffect, useLayoutEffect } from "react";\nexport function F({ end }: { end: { current: HTMLElement | null } }) {\n  useEffect(${body});\n  useLayoutEffect(() => {\n    end.current?.focus();\n  });\n  return null;\n}\n`;

describe("atomic's own lint rules (.oxlintrc.json and lint/oxlint-plugin.mjs)", () => {
  it("[A4b-R1, INT-04] a kit import (Chakra, Emotion, framer-motion) is an error outside src/components/ and allowed there and in tests", () => {
    for (const path of ["src/render/x.tsx", "src/validation/x.tsx"]) {
      expect(lint(write(path, kit)), path).toEqual(Array(3).fill("eslint(no-restricted-imports)"));
    }
    expect(lint(write("src/components/x.tsx", kit))).toEqual([]);
    expect(lint(write("tests/support/x.tsx", kit))).toEqual([]);
  });

  it("`import * as` is an error except in the two component indexes", () => {
    const text = 'import * as every from "./every.ts";\nexport const all = every;\n';
    expect(lint(write("src/x.ts", text))).toEqual(["import(no-namespace)"]);
    expect(lint(write("src/components/index.ts", text))).toEqual([]);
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
