import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { A2UIStore } from "../../../src/render/store.tsx";
import { AtomicStore } from "../../../src/validation/store.ts";
import { contract } from "../../../src/contract/catalog.ts";
import { A2UISurface } from "../../../src/render/surface.tsx";
import {
  validate,
  validateAfter,
  type ValidationResult,
} from "../../../src/validation/validate.ts";
import { components, data, surface } from "../../support/render.tsx";

const errorsOf = (result: ValidationResult) => (result.ok ? [] : result.errors).join(" ");
const json = (text: string): unknown => JSON.parse(text);
const BASE = surface("s", [
  { id: "root", component: "Box", children: ["t"] },
  { id: "t", component: "Label", text: "Hi" },
]);
const patch = (entry: object) => [components("s", [entry])];

describe("atomic rejects a __proto__ key anywhere in a value", () => {
  const poisoned = {
    "a data value": json('{"__proto__": {"x": 1}}'),
    "a nested data value": json('{"a": {"b": [1, {"__proto__": 1}]}}'),
    "an item of a data array": [json('{"__proto__": null}')],
  };

  for (const [name, value] of Object.entries(poisoned)) {
    it(`rejects ${name}, by validate and by the store`, () => {
      const reply = [...BASE, data("s", "/form", value)];
      expect(errorsOf(validate(reply))).toContain("__proto__");
      expect(errorsOf(validateAfter([BASE], [data("s", "/form", value)]))).toContain("__proto__");
      const store = new AtomicStore(contract);
      expect(store.apply(BASE).ok).toBe(true);
      expect(errorsOf(store.check([data("s", "/form", value)]))).toContain("__proto__");
      expect(errorsOf(store.apply([data("s", "/form", value)]))).toContain("__proto__");
    });
  }

  it("rejects it in the data a list template repeats over", () => {
    const list = surface("s", [
      { id: "root", component: "Box", children: { componentId: "row", path: "/items" } },
      { id: "row", component: "Label", text: { path: "name" } },
    ]);
    const items = [json('{"name": "a", "__proto__": {"name": "b"}}')];
    expect(validate([...list, data("s", "/items", items)]).ok).toBe(false);
  });

  it("rejects it in a component's properties", () => {
    const text = json('{"id": "t", "component": "Label", "text": "a", "__proto__": "x"}');
    expect(validate([...BASE, ...patch(text as object)]).ok).toBe(false);
  });

  it("accepts keys that merely look like it, and data without it", () => {
    const like = { proto: 1, __proto: 2, __proto__x: 3, a: [{ b: "__proto__" }] };
    expect(validate([...BASE, data("s", "/form", like)]).ok).toBe(true);
    expect(validate([...BASE, data("s", "/form", [1, null, "x", { a: [] }])]).ok).toBe(true);
  });

  it("reports it through the surface's onError", () => {
    const onError = vi.fn();
    const reply = [...BASE, data("s", "/form", json('{"__proto__": 1}'))] as A2uiMessage[];
    render(
      <A2UIStore>
        <A2UISurface data={reply} onError={onError} />
      </A2UIStore>,
    );
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0]![0]).toMatchObject({ kind: "invalid" });
    expect(errorsOf({ ok: false, errors: onError.mock.calls[0]![0].errors })).toContain(
      "__proto__",
    );
  });
});

describe("atomic rejects an update patch whose component is not a string", () => {
  for (const component of [5, null, true, ["Label"], { name: "Label" }]) {
    it(`rejects ${JSON.stringify(component)}, by validate and by the store`, () => {
      const entry = { id: "t", component, text: "x" };
      expect(errorsOf(validateAfter([BASE], patch(entry)))).toContain("must be a string");
      expect(validate([...BASE, ...patch(entry)]).ok).toBe(false);
      const store = new AtomicStore(contract);
      expect(store.apply(BASE).ok).toBe(true);
      expect(store.check(patch(entry)).ok).toBe(false);
      expect(store.apply(patch(entry)).ok).toBe(false);
      expect(store.check(patch({ id: "t", text: "ok" })).ok).toBe(true);
    });
  }

  it("accepts a patch without a component, and one that repeats the held type", () => {
    expect(validateAfter([BASE], patch({ id: "t", text: "x" })).ok).toBe(true);
    expect(validateAfter([BASE], patch({ id: "t", component: "Label", text: "x" })).ok).toBe(true);
  });

  it("skips an update whose components are no list", () => {
    for (const body of [{ surfaceId: "s", components: "t" }, { surfaceId: "s" }]) {
      const odd = { version: "v0.9", updateComponents: body };
      expect(errorsOf(validateAfter([BASE], [odd]))).not.toContain("must be a string");
      expect(validateAfter([BASE], [odd]).ok).toBe(false);
    }
  });
});

describe("atomic rejects every function call: its catalog declares no functions", () => {
  const calls: Record<string, object> = {
    "a call with args": { call: "formatString", args: { value: "x" }, returnType: "string" },
    "a call without args": { call: "f" },
    "an @call": { "@call": "f", args: {} },
    "a function key": { function: "f", args: {} },
    "a functionCall wrapper": { functionCall: { call: "f", args: {} } },
    "a call nested in args": { call: "f", args: { v: { call: "g", args: {} } } },
    "a call six deep": [1, 2, 3, 4, 5, 6].reduce<object>(
      (inner) => ({ call: "f", args: { v: inner } }),
      { call: "f" },
    ),
    "a call with 1001 args": {
      call: "f",
      args: Object.fromEntries(Array.from({ length: 1001 }, (_, i) => [`a${i}`, i])),
    },
  };
  const slots: Record<string, (value: object) => object> = {
    "a Label's text": (value) => ({ id: "t", component: "Label", text: value }),
    "a Press's label": (value) => ({
      id: "t",
      component: "Press",
      label: value,
      action: { event: { name: "go" } },
    }),
    "an action's context value": (value) => ({
      id: "t",
      component: "Press",
      label: "l",
      action: { event: { name: "go", context: { k: value } } },
    }),
    "a children list": (value) => ({ id: "t", component: "Box", children: [value] }),
  };

  for (const [callName, call] of Object.entries(calls)) {
    for (const [slotName, slot] of Object.entries(slots)) {
      it(`rejects ${callName} in ${slotName}, by validate and by the store`, () => {
        const entry = slot(call);
        const reply = surface("s", [{ id: "root", component: "Box", children: ["t"] }, entry]);
        expect(validate(reply).ok).toBe(false);
        const store = new AtomicStore(contract);
        expect(store.check(reply).ok).toBe(false);
        expect(store.apply(reply).ok).toBe(false);
        expect(store.apply(BASE).ok).toBe(true);
        expect(store.check(patch(entry)).ok).toBe(false);
      });
    }
  }

  it("names the function as unknown", () => {
    const reply = surface("s", [
      { id: "root", component: "Label", text: calls["a call without args"] },
    ]);
    expect(errorsOf(validate(reply))).toContain("Unrecognized function 'f'");
  });

  it("keeps an object that is data, not a call, in the data model", () => {
    expect(validate([...BASE, data("s", "/x", { call: "f", args: {} })]).ok).toBe(true);
  });
});
