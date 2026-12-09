import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { describe, expect, it } from "vite-plus/test";
import {
  createdSurfaceIds,
  forbiddenPaths,
  keyOf,
  updatedSurfaceIds,
} from "../../../src/validation/messages.ts";
import { components, create, data, remove } from "../../support/render.tsx";

describe("message surface ids", () => {
  it("reads the ids of created surfaces and ignores other message types", () => {
    const messages = [create("a"), components("a", []), create("b")] as A2uiMessage[];
    expect(createdSurfaceIds(messages)).toEqual(["a", "b"]);
  });

  it("reads the ids touched by component and data updates, not by creates or deletes", () => {
    const messages = [
      create("a"),
      components("a", []),
      data("a", "/x", 1),
      remove("b"),
    ] as A2uiMessage[];
    expect(updatedSurfaceIds(messages)).toEqual(["a", "a"]);
  });

  it("skips a message whose op carries no string surfaceId", () => {
    const malformed = { version: "v0.9", updateComponents: {} } as unknown as A2uiMessage;
    expect(updatedSurfaceIds([malformed])).toEqual([]);
    expect(createdSurfaceIds([malformed])).toEqual([]);
  });

  it("skips a message whose surfaceId is not a string", () => {
    const numeric = {
      version: "v0.9",
      updateComponents: { surfaceId: 7 },
    } as unknown as A2uiMessage;
    expect(updatedSurfaceIds([numeric])).toEqual([]);
  });

  it("skips null messages and messages with null op bodies", () => {
    const nullMsg = null as unknown as A2uiMessage;
    const nullBody = { version: "v0.9", updateComponents: null } as unknown as A2uiMessage;
    expect(updatedSurfaceIds([nullMsg, nullBody])).toEqual([]);
    expect(createdSurfaceIds([nullMsg, nullBody])).toEqual([]);
  });
});

const FORBIDDEN = ["__proto__", "constructor", "prototype"];
const PLACES = (segment: string) => [
  `/${segment}`,
  `/a/${segment}/b`,
  `${segment}/x`,
  `a/${segment}`,
];

describe("forbiddenPaths", () => {
  it.each(FORBIDDEN)(
    "names '%s' as a segment of a path or @path, wherever it stands",
    (segment) => {
      for (const key of ["path", "@path"])
        for (const path of PLACES(segment))
          expect(forbiddenPaths({ list: [{ deep: { [key]: path } }] })).toEqual([
            `Forbidden path segment '${segment}' in path '${path}'.`,
          ]);
    },
  );

  it("accepts paths whose segments only contain or escape such words", () => {
    for (const path of [
      "/constructors",
      "/a/prototypes",
      "/a~1constructor",
      "/~0prototype",
      "/__proto",
      "",
    ])
      expect(forbiddenPaths({ path, "@path": path })).toEqual([]);
  });

  it("ignores a path that is not a string", () => {
    expect(forbiddenPaths({ path: ["__proto__"], "@path": 1 })).toEqual([]);
  });

  it("scans the whole value, past undefined, null and primitive entries", () => {
    const bad = { "@path": "constructor/x" };
    expect(forbiddenPaths([undefined, bad])).toHaveLength(1);
    expect(forbiddenPaths({ a: undefined, b: null, c: 1, d: "s", e: bad })).toHaveLength(1);
    expect(forbiddenPaths([[undefined], [null, [undefined, bad]], bad])).toHaveLength(2);
    expect(forbiddenPaths(undefined)).toEqual([]);
  });
});

describe("keyOf", () => {
  it("is always a string, also for values JSON does not serialize", () => {
    for (const value of [
      undefined,
      () => 1,
      Symbol("s"),
      1n,
      JSON.parse("[".repeat(20000) + "]".repeat(20000)),
    ])
      expect(typeof keyOf(value)).toBe("string");
  });
});
