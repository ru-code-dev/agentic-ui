const sources = (files: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(files).map(([path, code]) => [path.replace(/^(\.\.\/)+/, ""), code]),
  );

/** The source text of each component's `component.tsx` and `schema.ts`, keyed by path inside the package (`src/components/title/schema.ts`). */
export const componentSources = sources({
  ...import.meta.glob<string>("../src/components/*/component.tsx", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
  ...import.meta.glob<string>("../src/components/*/schema.ts", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
});
