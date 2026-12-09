import { componentName } from "./naming.mjs";

export const sourcesOf = (files: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(files).map(([path, code]) => [path.replace(/^(\.\.\/)+/, ""), code]),
  );

/** The source text of each component's `component.tsx` and `schema.ts`, keyed by path inside the package (`src/components/title/schema.ts`). */
export const componentSources = sourcesOf({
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

/** One source file of a component: its path inside the package and its text. */
export interface ComponentFile {
  readonly path: string;
  readonly code: string;
}

const COMPONENT_FILE = /^src\/components\/([^/]+)\/([^/]+)$/;

/**
 * The files of one component among `sources` (`componentSources`, or any map keyed like it): those of the folder the
 * registry derives `name` from (`key-value-table` for `KeyValueTable`), by the one naming rule of `scripts/naming.mjs`.
 * @param sources - source texts keyed by path inside the package, as `componentSources`.
 * @param name - the component's name as the registry lists it.
 * @returns the files, in the order of `sources`; none for a name no folder maps to.
 */
export const componentFiles = (
  sources: Readonly<Record<string, string>>,
  name: string,
): readonly ComponentFile[] =>
  Object.entries(sources).flatMap(([path, code]) => {
    const folder = COMPONENT_FILE.exec(path)?.[1];
    return folder !== undefined && componentName(folder) === name ? [{ path, code }] : [];
  });
