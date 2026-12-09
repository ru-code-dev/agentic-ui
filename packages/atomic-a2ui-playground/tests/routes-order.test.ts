// @vitest-environment node
import { describe, expect, it, vi } from "vite-plus/test";
import { routesOf } from "../scripts/routes.ts";

// The file system's listing, in no order a sort could be mistaken for: a real readdir comes sorted on some file
// systems, which would hide a dropped sort. (Node-side: the jsdom environment does not mock a builtin an imported
// module reads.)
vi.mock("node:fs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs")>()),
  readdirSync: () => ["text.json", "notes.txt", "text-field.json", "button.json", "caption.json"],
}));

describe("routes.json's demo ids", () => {
  it("[ATOMIC-R17] come in id order whatever order the file system lists the files in (`text` before `text-field`)", () => {
    const ids = routesOf("/nowhere").componentDemos.map(({ id }) => id);
    expect(ids).toEqual(["button", "caption", "text", "text-field"]);
    expect(routesOf("/nowhere").compositionDemos.map(({ id }) => id)).toEqual(ids);
  });
});
