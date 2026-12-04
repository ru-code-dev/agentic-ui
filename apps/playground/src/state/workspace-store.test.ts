import { beforeEach, describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { isEdited, originalOf, SCRATCH_ID, sourceOf } from "./buffers.ts";
import { readPersistedKit, STORAGE_KEY, useWorkspace } from "./workspace-store.ts";

const [first, second] = KITS;
const demo = first.compositionDemos[0]!;
const other = first.compositionDemos[1]!;
const store = () => useWorkspace.getState();
const sourceNow = () => sourceOf(store().buffers, store().activeId);

describe("readPersistedKit", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to the first kit when nothing is stored", () => {
    expect(readPersistedKit()).toBe(first.id);
  });

  it("returns the stored kit of the config", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { kit: (second ?? first).id }, version: 1 }),
    );
    expect(readPersistedKit()).toBe((second ?? first).id);
  });

  it("defaults to the first kit on corrupt JSON", () => {
    localStorage.setItem(STORAGE_KEY, "{not valid json");
    expect(readPersistedKit()).toBe(first.id);
  });

  it("defaults to the first kit when the stored kit is not in the config", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { kit: "other" }, version: 1 }));
    expect(readPersistedKit()).toBe(first.id);
  });
});

describe("persisted workspace", () => {
  beforeEach(() => localStorage.clear());

  it("starts a stored kit alone on its own scratch buffer and mock rules", async () => {
    const kit = second ?? first;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { kit: kit.id }, version: 1 }));
    await useWorkspace.persist.rehydrate();
    expect(store().kit).toBe(kit.id);
    expect(store().activeId).toBe(SCRATCH_ID);
    expect(sourceNow()).toBe("");
    expect(store().mockRules).toHaveLength(kit.mockRules.length);
  });

  it("keeps the stored settings over the kit's fresh state", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { kit: first.id, deviceId: "pixel-8" }, version: 1 }),
    );
    await useWorkspace.persist.rehydrate();
    expect(store().deviceId).toBe("pixel-8");
  });

  it("ignores an editor text an older version stored", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        state: { kit: first.id, source: "[old]", selectedId: demo.id },
        version: 1,
      }),
    );
    await useWorkspace.persist.rehydrate();
    expect(store().activeId).toBe(SCRATCH_ID);
    expect(sourceNow()).toBe("");
    expect(localStorage.getItem(STORAGE_KEY)).not.toContain("[old]");
  });

  it("falls back to the first kit when the stored kit left the config", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { kit: "gone" }, version: 1 }));
    await useWorkspace.persist.rehydrate();
    expect(store().kit).toBe(first.id);
  });

  it("restores the mock rules of every kit and never writes a buffer to localStorage", async () => {
    store().resetAll();
    store().open(demo.id);
    store().setSource("[typed in a buffer]");
    store().addRule({ id: "mine", event: "e" });
    const stored = localStorage.getItem(STORAGE_KEY) ?? "";
    expect(stored).toContain('"mine"');
    expect(stored).not.toContain("typed in a buffer");
    expect(Object.keys(JSON.parse(stored).state).toSorted()).toEqual([
      "deviceId",
      "fitToPane",
      "kit",
      "landscape",
      "mockRules",
      "otherKits",
    ]);
    await useWorkspace.persist.rehydrate();
    expect(store().mockRules.map((rule) => rule.id)).toContain("mine");
    expect(store().activeId).toBe(SCRATCH_ID);
    expect(sourceNow()).toBe("");
  });
});

describe("buffers [PG-15]", () => {
  beforeEach(() => store().resetAll());

  it("opens on an empty scratch buffer", () => {
    expect(store().activeId).toBe(SCRATCH_ID);
    expect(sourceNow()).toBe("");
    expect(isEdited(first, store().buffers, SCRATCH_ID)).toBe(false);
  });

  it("gives each example its own buffer, opened with its original text, keeping its edits", () => {
    store().setSource("typed in the scratch buffer");
    store().open(demo.id);
    expect(sourceNow()).toBe(originalOf(first, demo.id));
    expect(sourceNow()).toBe(JSON.stringify(demo.messages, null, 2));
    store().setSource("[edited demo]");
    store().open(other.id);
    expect(sourceNow()).toBe(originalOf(first, other.id));
    store().open(demo.id);
    expect(sourceNow()).toBe("[edited demo]");
    store().open(SCRATCH_ID);
    expect(sourceNow()).toBe("typed in the scratch buffer");
  });

  it("knows which buffers are edited and resets one to its original", () => {
    store().open(demo.id);
    expect(isEdited(first, store().buffers, demo.id)).toBe(false);
    store().setSource("[edited]");
    expect(isEdited(first, store().buffers, demo.id)).toBe(true);
    expect(isEdited(first, store().buffers, other.id)).toBe(false);
    store().reset(demo.id);
    expect(isEdited(first, store().buffers, demo.id)).toBe(false);
    expect(sourceNow()).toBe(originalOf(first, demo.id));
    store().setSource("scratch text");
    store().open(SCRATCH_ID);
    store().reset(SCRATCH_ID);
    expect(sourceNow()).toBe("");
  });

  it("resets a buffer that is not the active one without touching the active one", () => {
    store().open(demo.id);
    store().setSource("[edited]");
    store().open(other.id);
    store().setSource("[also edited]");
    store().reset(demo.id);
    expect(sourceNow()).toBe("[also edited]");
    store().open(demo.id);
    expect(sourceNow()).toBe(originalOf(first, demo.id));
  });

  it("an id the kit does not know has an empty original", () => {
    expect(originalOf(first, "no-such-demo")).toBe("");
  });

  it("Reset all empties every buffer and returns to the scratch buffer", () => {
    store().open(demo.id);
    store().setSource("[edited]");
    store().resetAll();
    expect(store().activeId).toBe(SCRATCH_ID);
    expect(Object.keys(store().buffers)).toEqual([SCRATCH_ID]);
    expect(sourceNow()).toBe("");
  });
});
