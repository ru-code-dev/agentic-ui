import { describe, expect, it } from "vite-plus/test";
import { AtomicStore } from "../../../src/validation/store.ts";
import { contract } from "../../../src/contract/catalog.ts";
import { components, create, data } from "../../support/render.tsx";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const reply = (i: number) => [
  create(`s${i}`),
  components(`s${i}`, [
    { id: "root", component: "Box", children: ["a", "b"] },
    { id: "a", component: "Label", text: `t${i}` },
    { id: "b", component: "Label", text: { path: "/x" } },
  ]),
  data(`s${i}`, "/x", `v${i}`),
];
const timed = (run: () => void): number => {
  const start = performance.now();
  run();
  return performance.now() - start;
};
const BUDGET_MS = 1500;

describe("AtomicStore cost on a long chat (400 replies)", () => {
  const replies = Array.from({ length: 400 }, (_, i) => reply(i));

  it("restoring the chat through apply costs one validation per reply, not a replay of the history", () => {
    const store = new AtomicStore(contract);
    const applyAll = timed(() => {
      for (const next of replies) expect(store.apply(next).ok).toBe(true);
    });
    const recheck = timed(() => {
      for (const next of replies) expect(store.check(clone(next)).ok).toBe(true);
    });
    console.log(`400 replies: apply ${applyAll.toFixed(0)} ms, re-check ${recheck.toFixed(0)} ms`);
    expect(applyAll).toBeLessThan(BUDGET_MS);
    expect(recheck).toBeLessThan(BUDGET_MS);
    store.dispose();
  });

  it("validating the chat in one render pass, before any reply is applied, costs the same", () => {
    const store = new AtomicStore(contract);
    const checkAll = timed(() => {
      for (const next of replies) expect(store.check(next).ok).toBe(true);
    });
    console.log(`400 replies: first-pass check ${checkAll.toFixed(0)} ms`);
    expect(checkAll).toBeLessThan(BUDGET_MS);
    store.dispose();
  });

  it("rejected replies cost one validation each per render pass and after a newly accepted reply, never a replay", async () => {
    const store = new AtomicStore(contract);
    for (const next of replies) store.apply(next);
    const rejected = Array.from({ length: 40 }, (_, i) =>
      i % 2 === 0
        ? [components(`s${i}`, [{ id: "root", component: "Box", children: ["missing"] }])]
        : [data(`s${i}`, "/x", { no: "string" })],
    );
    const pass = () => {
      for (const next of replies) expect(store.check(clone(next)).ok).toBe(true);
      for (const next of rejected) expect(store.check(clone(next)).ok).toBe(false);
    };
    const passes = timed(() => {
      for (let i = 0; i < 10; i += 1) pass();
    });
    await Promise.resolve();
    const added = timed(() => {
      for (let i = 0; i < 10; i += 1) {
        expect(store.apply(reply(400 + i)).ok).toBe(true);
        pass();
      }
    });
    console.log(
      `400 replies, 40 rejected: 10 passes ${passes.toFixed(0)} ms, 10 × add one reply + pass ${added.toFixed(0)} ms`,
    );
    expect(passes).toBeLessThan(BUDGET_MS);
    expect(added).toBeLessThan(BUDGET_MS);
    expect(store.check([data("s0", "/x", "fine")]).ok).toBe(true);
    store.dispose();
  });
});
