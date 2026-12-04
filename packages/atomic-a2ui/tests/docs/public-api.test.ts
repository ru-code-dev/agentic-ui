import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vite-plus/test";
import {
  commentsOf,
  declarationOf,
  jsdocProblems,
  publicNames,
  publicRanges,
} from "../support/public-api.ts";

const root = process.cwd();
const names = publicNames(root);

const sources = (folder: string): string[] =>
  readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
    .filter((path) => /\.tsx?$/.test(path))
    .map((path) => join(root, folder, path));

describe("the public exports of atomic-a2ui (the consumer entry, ./tooling and ./raw-text)", () => {
  it("are exactly the documented ones", () => {
    expect(names.map(({ name }) => name).toSorted()).toEqual(
      [
        "A2UIAction",
        "A2UIFailure",
        "A2UISurface",
        "A2UISurfaceProps",
        "A2UIStore",
        "AtomicStore",
        "CATALOG_ID",
        "INCREMENTAL_VALIDATION",
        "PROMPT_EXAMPLES",
        "PromptExample",
        "PromptPart",
        "PropInfo",
        "ValidationResult",
        "componentSection",
        "componentSources",
        "contract",
        "createdSurfaceIds",
        "describeComponents",
        "promptParts",
        "rawText",
        "renderCatalog",
        "updatedSurfaceIds",
        "useA2UIStore",
        "validate",
      ].toSorted(),
    );
  });

  it("each carry a JSDoc: a description, and for a function a @param per parameter and a @returns", () => {
    const problems = names.flatMap((entry) =>
      jsdocProblems(declarationOf(entry)).map((problem) => `${entry.name} ${problem}`),
    );
    expect(problems).toEqual([]);
  });

  it("are the only things with a comment: the rest of src/ and scripts/ has none", () => {
    const stray = [...sources("src"), ...sources("scripts")].flatMap((file) => {
      const own = publicRanges(
        file,
        names.filter((entry) => entry.file === file).map((entry) => entry.name),
      );
      return commentsOf(file)
        .filter(
          ({ jsdoc, pos }) => !jsdoc || !own.some(([start, end]) => pos >= start && pos < end),
        )
        .map(({ line }) => `${file.slice(root.length + 1)}:${line}`);
    });
    expect(stray).toEqual([]);
  });
});

describe("the JSDoc check itself", () => {
  const dir = mkdtempSync(join(tmpdir(), "public-api-"));
  mkdirSync(dir, { recursive: true });
  const fixture = join(dir, "x.ts");
  writeFileSync(
    fixture,
    [
      "// a line comment",
      "export const bare = 1;",
      "/** Adds. */",
      "export function add(a: number, b: number) {",
      "  return a + b; /* inline */",
      "}",
      "/**",
      " * Doubles.",
      " * @param n - the number.",
      " * @returns n twice.",
      " */",
      "export const twice = (n: number) => n * 2;",
      "/** @returns nothing */",
      "export const nameless = () => 1;",
      "",
    ].join("\n"),
  );
  const problemsOf = (name: string) => jsdocProblems(declarationOf({ file: fixture, name }));

  it("fails an export without JSDoc, a function without @param / @returns, a missing description", () => {
    expect(problemsOf("bare")).toEqual(["has no JSDoc"]);
    expect(problemsOf("add")).toEqual(["has no @param a", "has no @param b", "has no @returns"]);
    expect(problemsOf("nameless")).toEqual(["has no description"]);
    expect(problemsOf("twice")).toEqual([]);
  });

  it("finds every comment with its line, and tells a JSDoc inside a public declaration from the others", () => {
    expect(commentsOf(fixture).map(({ line, jsdoc }) => [line, jsdoc])).toEqual([
      [1, false],
      [3, true],
      [5, false],
      [7, true],
      [13, true],
    ]);
    const [add] = publicRanges(fixture, ["add"]);
    expect(
      commentsOf(fixture).filter(({ pos }) => add && pos >= add[0] && pos < add[1]).length,
    ).toBe(2);
  });

  it("rejects an export it cannot find", () => {
    expect(() => declarationOf({ file: fixture, name: "missing" })).toThrow(
      /no exported declaration/,
    );
    expect(ts.version).toMatch(/^5\./);
  });
});
