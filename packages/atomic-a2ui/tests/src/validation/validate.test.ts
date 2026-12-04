import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import {
  errorLines,
  validate,
  validateAfter,
  type ValidationResult,
} from "../../../src/validation/validate.ts";
import { create, components, data, remove } from "../../support/render.tsx";

const title = (text: unknown, extra: object = {}) =>
  components("s", [{ id: "root", component: "Title", text, ...extra }]);

const themed = (theme: object) => ({
  version: "v0.9",
  createSurface: { surfaceId: "s", catalogId: "urn:atomic-a2ui:v1", theme },
});

const errorsOf = (result: ValidationResult) => (result.ok ? [] : result.errors).join(" ");

const ROOT = { id: "root", component: "Flex", direction: "column", children: ["c"] };
const surface = (...list: object[]) => [create("s"), components("s", list)];
const child = (component: string, props: object) => ({ id: "c", component, ...props });

/** One accepted instance per component, then one break per rule of its schema (a pass and a fail per rule). */
const CATALOG_RULES: Record<
  string,
  { readonly pass: object; readonly fails: Record<string, object> }
> = {
  Grid: {
    pass: { id: "root", component: "Grid", columns: 2, gap: "4", children: [] },
    fails: {
      "columns out of range": { id: "root", component: "Grid", columns: 13 },
      "columns not an integer": { id: "root", component: "Grid", columns: 1.5 },
      "gap not a spacing token": { id: "root", component: "Grid", gap: "7" },
      "children not ids": { id: "root", component: "Grid", children: [1] },
    },
  },
  Flex: {
    pass: { id: "root", component: "Flex", direction: "row", align: "center", justify: "end" },
    fails: {
      "direction not row|column": { id: "root", component: "Flex", direction: "diagonal" },
      "align unknown": { id: "root", component: "Flex", align: "middle" },
      "justify unknown": { id: "root", component: "Flex", justify: "apart" },
      "width neither token nor pixels": { id: "root", component: "Flex", w: "wide" },
    },
  },
  Button: {
    pass: { id: "root", component: "Button", label: "Go", color: "danger", size: "sm", w: "240px" },
    fails: {
      "label missing": { id: "root", component: "Button" },
      "color unknown": { id: "root", component: "Button", label: "Go", color: "pink" },
      "action without an event": { id: "root", component: "Button", label: "Go", action: {} },
      "padding not allowed": { id: "root", component: "Button", label: "Go", p: "4" },
    },
  },
  Title: {
    pass: { id: "root", component: "Title", text: { path: "/t" }, size: "xxl", mt: "2" },
    fails: {
      "text missing": { id: "root", component: "Title", size: "md" },
      "size unknown": { id: "root", component: "Title", text: "x", size: "huge" },
      "text bound without a path": { id: "root", component: "Title", text: { bind: "/t" } },
      "gap not allowed": { id: "root", component: "Title", text: "x", gap: "2" },
    },
  },
  Text: {
    pass: { id: "root", component: "Text", text: "Body", size: "xs", mb: "16" },
    fails: {
      "text missing": { id: "root", component: "Text" },
      "text not a string": { id: "root", component: "Text", text: 5 },
      "margin not a spacing token": { id: "root", component: "Text", text: "x", mb: "7" },
    },
  },
  Caption: {
    pass: { id: "root", component: "Caption", text: "Note", size: "xxs" },
    fails: {
      "text missing": { id: "root", component: "Caption" },
      "size unknown": { id: "root", component: "Caption", text: "x", size: "tiny" },
      "unknown prop": { id: "root", component: "Caption", text: "x", bogus: 1 },
    },
  },
};

describe("validate: atomic's catalog, one pass and one fail per rule", () => {
  for (const [name, { pass, fails }] of Object.entries(CATALOG_RULES)) {
    it(`${name}: a well-formed instance passes`, () => {
      expect(validate(surface(pass))).toEqual({ ok: true, messages: surface(pass) });
    });
    for (const [rule, broken] of Object.entries(fails))
      it(`${name}: ${rule} fails`, () => {
        expect(validate(surface(broken)).ok).toBe(false);
      });
  }

  it("rejects an unknown component, naming it", () => {
    expect(errorsOf(validate(surface(child("Nope", {}))))).toContain("Nope");
  });

  it("rejects an unknown prop and a wrong token, naming the prop", () => {
    expect(errorsOf(validate([create("s"), title("Hi", { bogus: 1 })]))).toContain("bogus");
    expect(validate([create("s"), title("Hi", { size: "huge" })]).ok).toBe(false);
  });

  it("accepts an empty theme and rejects a theme with properties", () => {
    expect(validate([themed({})]).ok).toBe(true);
    expect(errorsOf(validate([themed({ primaryColor: "#ff0000" })]))).toContain("primaryColor");
  });

  it("rejects a function call: atomic has no functions", () => {
    expect(validate(surface(ROOT, child("Text", { text: { call: "f", args: {} } }))).ok).toBe(
      false,
    );
  });

  it("rejects another protocol version, an unknown catalog and a message that is no object", () => {
    expect(validate([{ ...create("s"), version: "v1.0" }]).ok).toBe(false);
    expect(
      validate([{ version: "v0.9", createSurface: { surfaceId: "s", catalogId: "urn:x" } }]).ok,
    ).toBe(false);
    expect(validate(["hi"]).ok).toBe(false);
  });
});

describe("validate: references and surfaces inside one reply", () => {
  it("accepts a child a later message of the same reply defines", () => {
    expect(
      validate([
        create("s"),
        components("s", [ROOT]),
        components("s", [child("Text", { text: "c" })]),
      ]).ok,
    ).toBe(true);
  });

  it("rejects a dangling child, a missing root and an unreachable component", () => {
    expect(errorsOf(validate(surface(ROOT)))).toContain("'c'");
    expect(validate(surface(child("Text", { text: "no root" }))).ok).toBe(false);
    expect(
      validate(
        surface(ROOT, child("Text", { text: "c" }), { id: "lost", component: "Text", text: "x" }),
      ).ok,
    ).toBe(false);
  });

  it("rejects a list template whose componentId no message defines", () => {
    const list = {
      id: "root",
      component: "Flex",
      children: { componentId: "row", path: "/items" },
    };
    expect(validate(surface(list)).ok).toBe(false);
    expect(
      validate(surface(list, { id: "row", component: "Text", text: { path: "name" } })).ok,
    ).toBe(true);
  });

  it("store-blind: rejects a component or data update of a surface the same data does not create; a delete of one is a no-op", () => {
    for (const update of [title("x"), data("s", "/x", 1)]) {
      const result = validate([update]);
      expect(result.ok).toBe(false);
      expect(errorsOf(result)).toContain("'s'");
      expect(errorsOf(result)).not.toContain("not in the store");
    }
    expect(validate([remove("s")])).toEqual({ ok: true, messages: [remove("s")] });
  });

  it("store-blind: accepts updates and a delete of a surface the same data creates, in order", () => {
    expect(validate([create("s"), title("x"), data("s", "/x", 1), remove("s")]).ok).toBe(true);
    expect(validate([create("s"), title("x"), remove("s"), title("y")]).ok).toBe(false);
  });

  it("rejects an empty or blank surfaceId on every action (the renderer cannot address it; the server's rule, A4-30)", () => {
    const text = (id: string) => components(id, [{ id: "root", component: "Text", text: "x" }]);
    for (const id of ["", " ", " \t", "\u00a0"]) {
      for (const reply of [[create(id), text(id)], [remove(id)], [data(id, "/x", 1)]]) {
        const result = validate(reply);
        expect(result.ok).toBe(false);
        expect(errorsOf(result)).toContain("surfaceId must not be empty or blank");
      }
    }
    expect(validate([create("x y"), text("x y"), remove("x y")]).ok).toBe(true);
  });
});

describe("validate: shape of the result", () => {
  it("returns the typed messages, wrapping a single message", () => {
    const result = validate([create("s"), title("Hello")]);
    expect(result.ok).toBe(true);
    if (result.ok) expectTypeOf(result.messages).toEqualTypeOf<A2uiMessage[]>();
    const one = create("s");
    expect(validate(one)).toEqual({ ok: true, messages: [one] });
  });

  it("never mutates the caller's messages", () => {
    const messages = [
      create("s"),
      title({ path: "/t" }),
      data("s", "/t", "Hi"),
      data("s", "/t", "Bye"),
    ];
    const snapshot = JSON.parse(JSON.stringify(messages)) as unknown;
    validate(messages);
    validateAfter([messages], [data("s", "/t", "Later")]);
    expect(messages).toEqual(snapshot);
  });

  it("splits Error messages into trimmed lines and stringifies non-Errors", () => {
    expect(errorLines(new Error("one\n two \n"))).toEqual(["one", "two"]);
    expect(errorLines("boom")).toEqual(["boom"]);
  });
});
