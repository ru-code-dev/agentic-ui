import { describe, expect, it } from "vite-plus/test";
import { createRuntime } from "../src/runtime.ts";
import { components, create, data } from "./support/render.tsx";
import { TEXTUAL } from "./support/sample.ts";

describe("atomic runtime", () => {
  it("creates surfaces from pushed messages and leaves the pushed messages untouched", () => {
    const runtime = createRuntime();
    const messages = [
      create("s"),
      components("s", [{ id: "root", component: TEXTUAL, text: "Hi" }]),
    ];
    const before = structuredClone(messages);
    runtime.push(messages);
    expect(runtime.processor.getSurface("s")?.componentsModel.get("root")?.type).toBe(TEXTUAL);
    expect(messages).toEqual(before);
    runtime.dispose();
  });

  it("applies later pushes on top of the earlier state", () => {
    const runtime = createRuntime();
    runtime.push([create("s")]);
    runtime.push([data("s", "/label", "Done")]);
    expect(runtime.processor.getSurface("s")?.dataModel.get("/label")).toBe("Done");
    runtime.dispose();
  });

  it("throws when a message names a component the catalog lacks", () => {
    const runtime = createRuntime();
    runtime.push([create("s")]);
    expect(() => runtime.push([components("s", [{ id: "root", component: "Nope" }])])).toThrow();
    runtime.dispose();
  });
});
