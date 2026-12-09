import { describe, expect, it } from "vite-plus/test";
import { AtomicStore } from "../../../src/validation/store.ts";
import { contract } from "../../../src/contract/catalog.ts";
import { components, create, data, remove } from "../../support/render.tsx";
import { BREAKS, chat, root, seeded, text } from "../../support/sequences.ts";

const CHATS = 2500;

const errorsOf = (store: AtomicStore, payload: unknown) => {
  const verdict = store.check(payload);
  return verdict.ok ? [] : verdict.errors;
};

const held = (store: AtomicStore) =>
  [...store.processor.getSurfaces().keys()].map((id) => [
    id,
    [...(store.getSurface(id)?.componentsModel.values ?? [])].map((c) => c.id).toSorted(),
  ]);

describe("AtomicStore: the cross-reply rules, one pass and one fail each", () => {
  const shown = () => {
    const store = new AtomicStore(contract);
    expect(store.apply([create("s"), components("s", [root(["a"]), text("a")])]).ok).toBe(true);
    return store;
  };

  it("an update, a data write and a delete of a held surface pass; an update or data write of an unheld one fails, naming it; a delete of one is a no-op", () => {
    const store = shown();
    for (const update of [
      components("s", [text("a")]),
      data("s", "/x", 1),
      remove("s"),
      remove("ghost"),
    ])
      expect(store.check([update]).ok).toBe(true);
    for (const update of [components("ghost", [text("a")]), data("ghost", "/x", 1)])
      expect(errorsOf(store, [update])).toEqual([expect.stringContaining("'ghost'")]);
    expect(store.apply([remove("ghost")]).ok).toBe(true);
    expect(held(store)).toEqual([["s", ["a", "root"]]]);
  });

  it("a later data write that makes a held text's binding hold an object fails; a string passes", () => {
    const store = new AtomicStore(contract);
    store.apply([
      create("s"),
      components("s", [root(["a"]), { id: "a", component: "Label", text: { path: "/v" } }]),
    ]);
    expect(store.check([data("s", "/v", "fine")]).ok).toBe(true);
    expect(errorsOf(store, [data("s", "/v", { no: 1 })])).toEqual([
      expect.stringContaining("binds 'text' to '/v'"),
    ]);
  });

  it("a follow-up may name a component an earlier reply defined, not one no reply defined", () => {
    const store = shown();
    expect(store.check([components("s", [root(["a"])])]).ok).toBe(true);
    expect(errorsOf(store, [components("s", [root(["nowhere"])])])).toEqual([
      expect.stringContaining("'nowhere'"),
    ]);
  });

  it("a surface may be re-created after its delete, not while it is held", () => {
    const store = shown();
    expect(store.check([remove("s"), create("s"), components("s", [text("root")])]).ok).toBe(true);
    expect(errorsOf(store, [create("s"), components("s", [text("root")])])).toEqual([
      expect.stringContaining("already exists"),
    ]);
  });

  it("a reply the store already holds passes check as it did (a history re-render re-validates it); the same bytes as a new reply are checked against the state", () => {
    const store = new AtomicStore(contract);
    const shownReply = [create("s"), components("s", [root(["a"]), text("a")])];
    expect(store.apply(shownReply).ok).toBe(true);
    expect(store.check(shownReply)).toEqual({ ok: true, messages: shownReply });
    expect(store.check(structuredClone(shownReply)).ok).toBe(true);
    expect(errorsOf(new AtomicStore(contract), [data("s", "/x", 1)])).toEqual([
      expect.stringContaining("'s'"),
    ]);
    expect(store.apply(structuredClone(shownReply)).ok).toBe(false);
  });

  it("after a delete the surface is gone: an update of it fails until a reply re-creates it", () => {
    const store = shown();
    expect(store.apply([remove("s")]).ok).toBe(true);
    expect(store.check([data("s", "/x", 1)]).ok).toBe(false);
    expect(store.apply([create("s"), components("s", [text("root")])]).ok).toBe(true);
    expect(store.check([data("s", "/x", 1)]).ok).toBe(true);
  });

  it("check never changes the store; a refused apply neither", () => {
    const store = shown();
    const before = held(store);
    expect(store.check([remove("s")]).ok).toBe(true);
    expect(store.apply([components("s", [root(["nowhere"])])]).ok).toBe(false);
    expect(store.apply([create("s2"), components("s2", [root(["nowhere"])])]).ok).toBe(false);
    expect(held(store)).toEqual(before);
    expect(store.getSurface("s2")).toBeUndefined();
  });

  it("a reply rejected after its messages were applied (topology, bindings, a half-built surface) leaves no trace: the next reply is checked and applied against the clean state", () => {
    const dangling = components("s", [root(["a", "ghost"])]);
    const bound = components("s", [
      root(["a", "b"]),
      { id: "b", component: "Label", text: { path: "/v" } },
    ]);
    const halfBuilt = [create("s2"), components("s2", [root(["nowhere"])])];
    for (const rejected of [[dangling], [bound, data("s", "/v", { no: 1 })], halfBuilt]) {
      const store = shown();
      expect(store.check(rejected).ok).toBe(false);
      expect(store.check([components("s", [text("a")])]).ok).toBe(true);
      expect(store.check([create("s2"), components("s2", [text("root")])]).ok).toBe(true);
      expect(store.apply(rejected).ok).toBe(false);
      expect(store.apply([bound, data("s", "/v", "fine")]).ok).toBe(true);
      expect(store.apply([create("s2"), components("s2", [text("root")]), remove("s2")]).ok).toBe(
        true,
      );
      expect(held(store)).toEqual([["s", ["a", "b", "root"]]]);
    }
  });

  it("[AR5-05] a rejected reply leaves a surface as it was accepted: a component an update unlinked is no orphan for the next reply", () => {
    const store = new AtomicStore(contract);
    store.apply([create("s"), components("s", [root(["a", "x"]), text("a"), text("x")])]);
    expect(store.apply([components("s", [root(["a"])])]).ok).toBe(true);
    expect(store.check([components("s", [root(["a", "nowhere"])])]).ok).toBe(false);
    expect(store.check([components("s", [{ id: "a", component: "Label", text: "b" }])]).ok).toBe(
      true,
    );
  });

  it("[AR5-04] has no undo: taking a reply back is the playground's business, which rebuilds its store from the replies it applied", () => {
    expect(Reflect.has(new AtomicStore(contract), "undo")).toBe(false);
  });
});

describe(`AtomicStore: ${CHATS} generated chats`, () => {
  it("every valid follow-up sequence passes, step by step, and the surfaces it leaves are held", () => {
    let steps = 0;
    for (let seed = 1; seed <= CHATS; seed += 1) {
      const generated = chat(seed);
      const store = new AtomicStore(contract);
      for (const step of generated.steps) {
        const verdict = store.apply(step);
        expect(verdict.ok ? [] : verdict.errors, `chat ${seed} step ${steps}`).toEqual([]);
        steps += 1;
      }
      expect([...store.processor.getSurfaces().keys()].toSorted(), `chat ${seed}`).toEqual(
        [...generated.alive.keys()].toSorted(),
      );
      store.dispose();
    }
    expect(steps).toBeGreaterThan(CHATS * 2);
  });

  for (const [rule, broken] of Object.entries(BREAKS))
    it(`${rule}: fails on every chat that sets it up, and changes nothing`, () => {
      let failed = 0;
      for (let seed = 1; seed <= CHATS; seed += 1) {
        const generated = chat(seed);
        const step = broken(generated, seeded(seed));
        if (step === undefined) continue;
        const store = new AtomicStore(contract);
        for (const earlier of generated.steps) store.apply(earlier);
        const before = held(store);
        expect(store.apply(step).ok, `chat ${seed}: ${JSON.stringify(step)}`).toBe(false);
        expect(held(store), `chat ${seed}`).toEqual(before);
        store.dispose();
        failed += 1;
      }
      expect(failed).toBeGreaterThan(CHATS / 4);
    });
});
