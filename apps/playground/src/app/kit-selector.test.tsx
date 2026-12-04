import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("../kits.ts", async () => {
  const { atomicKit } = await import("atomic-a2ui-playground");
  return {
    KITS: [
      atomicKit,
      {
        ...atomicKit,
        id: "second",
        label: "second",
        compositionDemos: atomicKit.compositionDemos.slice(1),
      },
    ],
  };
});

const { KITS } = await import("../kits.ts");
const { useWorkspace } = await import("../state/workspace-store.ts");
const { SCRATCH_ID, sourceOf } = await import("../state/buffers.ts");

const sourceNow = () => sourceOf(useWorkspace.getState().buffers, useWorkspace.getState().activeId);

beforeEach(() => useWorkspace.getState().resetAll());

describe("kit selection with more than one kit", () => {
  it("defaults to the first kit of the config", () => {
    expect(useWorkspace.getState().kit).toBe(KITS[0].id);
  });

  it("switches to every kit of the config and back", () => {
    for (const kit of [...KITS.slice(1), KITS[0]]) {
      useWorkspace.getState().setKit(kit.id);
      expect(useWorkspace.getState().kit).toBe(kit.id);
    }
  });

  it("gives each kit its own buffers and mock rules, kept while another kit is shown", () => {
    const [first, ...others] = KITS;
    const store = useWorkspace.getState();
    store.setKit(first.id);
    store.open(first.compositionDemos[0]?.id ?? "");
    store.setSource("[edited]");
    for (const other of others) {
      store.setKit(other.id);
      expect(useWorkspace.getState().activeId, other.id).toBe(SCRATCH_ID);
      expect(sourceNow(), other.id).toBe("");
      expect(
        useWorkspace.getState().mockRules.map((rule) => rule.id),
        other.id,
      ).toEqual(other.mockRules.map((rule) => rule.id));
    }
    useWorkspace.getState().setKit(first.id);
    expect(useWorkspace.getState().activeId).toBe(first.compositionDemos[0]?.id);
    expect(sourceNow()).toBe("[edited]");
  });

  it("choosing the kit already shown keeps its editor", () => {
    const store = useWorkspace.getState();
    store.setKit(KITS[0].id);
    store.setSource("[still edited]");
    store.setKit(KITS[0].id);
    expect(sourceNow()).toBe("[still edited]");
  });
});
