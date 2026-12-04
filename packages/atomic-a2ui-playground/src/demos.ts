import type { KitDemo, KitMockRule } from "@agentic-ui/kit-settings";

type DemoFile = Omit<KitDemo, "id">;
type RuleFile = Omit<KitMockRule, "id">;

const demosOf = <File extends object>(files: Record<string, File>): (File & { id: string })[] =>
  Object.entries(files)
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([path, demo]) => Object.assign({ id: path.replace(/^.*\/|\.json$/g, "") }, demo));

export const componentDemos = demosOf(
  import.meta.glob<DemoFile>("./demos/components/*.json", { eager: true, import: "default" }),
);

export const compositionDemos = demosOf(
  import.meta.glob<DemoFile>("./demos/compositions/*.json", { eager: true, import: "default" }),
);

export const mockRules = demosOf(
  import.meta.glob<RuleFile>("./demos/mock-rules/*.json", { eager: true, import: "default" }),
);
