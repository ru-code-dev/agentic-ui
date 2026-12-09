import { describe, expect, it } from "vite-plus/test";
import { createChatSurfaces } from "../src/chat-surfaces.ts";
import { components, create, data, remove } from "./support/render.tsx";
import { TEXTUAL } from "./support/sample.ts";

const text = (surfaceId: string, value: string) =>
  components(surfaceId, [{ id: "root", component: TEXTUAL, text: value }]);

describe("atomic chat surfaces", () => {
  it("applies a reply and names the surfaces it created", () => {
    const surfaces = createChatSurfaces();
    expect(surfaces.apply([create("a"), text("a", "Привет")])).toEqual({
      ok: true,
      surfaceIds: ["a"],
    });
    expect(surfaces.processor.getSurface("a")?.componentsModel.get("root")?.type).toBe(TEXTUAL);
    surfaces.dispose();
  });

  it("updates an earlier surface in place and names it after the created ones", () => {
    const surfaces = createChatSurfaces();
    surfaces.apply([create("a"), text("a", "Привет")]);
    const reply = surfaces.apply([create("b"), data("a", "/status", "готово")]);
    expect(reply).toEqual({ ok: true, surfaceIds: ["b", "a"] });
    expect(surfaces.processor.getSurface("a")?.dataModel.get("/status")).toBe("готово");
    surfaces.dispose();
  });

  it("does not name a surface the reply deleted", () => {
    const surfaces = createChatSurfaces();
    surfaces.apply([create("a")]);
    expect(surfaces.apply([remove("a")])).toEqual({ ok: true, surfaceIds: [] });
    surfaces.dispose();
  });

  it("refuses an update of a surface that was never created, and changes nothing", () => {
    const surfaces = createChatSurfaces();
    const reply = surfaces.apply([data("a", "/status", "готово")]);
    expect(reply.ok).toBe(false);
    expect(reply.ok ? [] : reply.errors).toEqual([expect.stringContaining("'a'")]);
    expect(surfaces.processor.getSurfaces().size).toBe(0);
    surfaces.dispose();
  });

  it("refuses a component the catalog does not have", () => {
    const surfaces = createChatSurfaces();
    const reply = surfaces.apply([
      create("a"),
      components("a", [{ id: "root", component: "Nope" }]),
    ]);
    expect(reply.ok).toBe(false);
    surfaces.dispose();
  });

  it("refuses a __proto__ key in data and a patch whose component is not a string, and changes nothing", () => {
    const surfaces = createChatSurfaces();
    surfaces.apply([create("a"), text("a", "Привет")]);
    const poisoned = JSON.parse('{"__proto__": {"x": 1}}') as unknown;
    const verdicts = [
      surfaces.apply([data("a", "/form", poisoned)]),
      surfaces.apply([components("a", [{ id: "root", component: 5, text: "x" }])]),
    ];
    expect(verdicts.map((verdict) => verdict.ok)).toEqual([false, false]);
    expect(() => surfaces.editDataModel("a", poisoned)).toThrow("__proto__");
    expect(surfaces.processor.getSurface("a")?.dataModel.get("/form")).toBeUndefined();
    expect(surfaces.processor.getSurface("a")?.componentsModel.get("root")?.type).toBe(TEXTUAL);
    surfaces.dispose();
  });

  it("replaces the whole data model of a surface for an edit and throws why a bad edit fails", () => {
    const surfaces = createChatSurfaces();
    surfaces.apply([create("a")]);
    surfaces.editDataModel("a", { form: { name: "Анна" } });
    expect(surfaces.processor.getSurface("a")?.dataModel.get("/form/name")).toBe("Анна");
    expect(() => surfaces.editDataModel("missing", {})).toThrow("'missing'");
    surfaces.dispose();
  });

  it("undoes only the last applied reply and rebuilds what the earlier replies left", () => {
    const surfaces = createChatSurfaces();
    surfaces.apply([create("a"), text("a", "Привет")]);
    surfaces.apply([create("b"), text("b", "Второй"), data("a", "/status", "готово")]);
    expect(surfaces.undoReply()).toBe(true);
    expect([...surfaces.processor.getSurfaces().keys()]).toEqual(["a"]);
    expect(surfaces.processor.getSurface("a")?.dataModel.get("/status")).toBeUndefined();
    expect(surfaces.undoReply()).toBe(false);
    surfaces.dispose();
  });

  it("[AR5-04] undoes a reply by rebuilding its store from the replies it applied: a host's edit stays and the chat goes on", () => {
    const surfaces = createChatSurfaces();
    surfaces.apply([create("a")]);
    surfaces.editDataModel("a", { form: { name: "Анна" } });
    const before = surfaces.processor;
    surfaces.apply([create("b"), text("b", "Второй")]);
    expect(surfaces.undoReply()).toBe(true);
    expect(surfaces.processor).not.toBe(before);
    expect([...surfaces.processor.getSurfaces().keys()]).toEqual(["a"]);
    expect(surfaces.processor.getSurface("a")?.dataModel.get("/form/name")).toBe("Анна");
    expect(surfaces.apply([create("b"), text("b", "Заново")])).toEqual({
      ok: true,
      surfaceIds: ["b"],
    });
    expect([...surfaces.processor.getSurfaces().keys()]).toEqual(["a", "b"]);
    surfaces.dispose();
  });

  it("does not undo a reply after the host edited a data model", () => {
    const surfaces = createChatSurfaces();
    surfaces.apply([create("a")]);
    surfaces.editDataModel("a", { form: { name: "Анна" } });
    expect(surfaces.undoReply()).toBe(false);
    expect(surfaces.processor.getSurface("a")?.dataModel.get("/form/name")).toBe("Анна");
    surfaces.dispose();
  });
});
