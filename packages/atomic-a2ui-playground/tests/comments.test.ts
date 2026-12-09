import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const src = join(process.cwd(), "src");
const files = readdirSync(src, { recursive: true, encoding: "utf8" })
  .filter((path) => /\.tsx?$/.test(path))
  .toSorted();
const linesOf = (path: string): string[] => readFileSync(join(src, path), "utf8").split("\n");
const COMMENT = /^\s*(\/\/|\/\*|\*)/;

describe("the sources of the kit settings package", () => {
  it("carry no comment but the one-line JSDoc of each layout file", () => {
    const comments = files.flatMap((path) =>
      linesOf(path)
        .map((line, index) => ({ line, at: `${path}:${index + 1}` }))
        .filter(({ line }) => COMMENT.test(line))
        .filter(({ line }) => !/^\/\*\* .+ \*\/$/.test(line))
        .map(({ at }) => at),
    );
    expect(comments).toEqual([]);
  });

  it("describe each layout piece in one JSDoc line directly above its component", () => {
    const pieces = files.filter((path) => /^layout\/(?!index)[^/]+\.tsx$/.test(path));
    expect(pieces).toEqual([
      "layout/bubble.tsx",
      "layout/chat-container.tsx",
      "layout/preview-page.tsx",
    ]);
    for (const path of pieces) {
      const lines = linesOf(path);
      const docs = lines.flatMap((line, index) => (line.startsWith("/**") ? [index] : []));
      expect(docs, path).toHaveLength(1);
      expect(lines[(docs[0] ?? 0) + 1], path).toMatch(/^export function [A-Z]/);
      expect(lines[docs[0] ?? 0], path).toMatch(/^\/\*\* .+ \*\/$/);
    }
    expect(
      files
        .filter((path) => !pieces.includes(path))
        .flatMap((path) => linesOf(path).filter((line) => line.includes("/**"))),
    ).toEqual([]);
  });
});
