import type { ScriptRequest } from "@agentic-ui/kit-settings";
import { describe, expect, it } from "vite-plus/test";
import { scriptedServer } from "./scripted-server.ts";

const post = (fetch: typeof globalThis.fetch, endpoint: string, body: object) =>
  fetch(`/scripted/${endpoint}`, { method: "POST", body: JSON.stringify(body) }).then(
    async (response) =>
      [response.status, (await response.json()) as Record<string, unknown>] as const,
  );

describe("the scripted server, like the reference one, runs one conversation per chat and holds only the chats it saw", () => {
  it("answers a continued request of an unknown chat with 409 unknown_chat, then runs the history's turns through the chat's own script", async () => {
    const seen: ScriptRequest[] = [];
    const fetch = scriptedServer(
      () => {
        let turns = 0;
        return (request) => {
          seen.push(request);
          turns += 1;
          return { text: `reply ${turns}`, messages: [] };
        };
      },
      { contractVersion: "v", delayMs: 1 },
    );
    const [lost, body] = await post(fetch, "prompt", { chatId: "c1", text: "x", continued: true });
    expect([lost, body["error"], body["contractVersion"]]).toEqual([409, "unknown_chat", "v"]);
    expect(seen).toEqual([]);
    const history = {
      replies: [[{ version: "v0.9" }]],
      turns: [
        { request: { kind: "prompt", text: "earlier" }, text: "r" },
        {
          request: { kind: "action", surfaceId: "s", event: { name: "go", context: { a: 1 } } },
          text: "r",
        },
      ],
    };
    const [resent, replied] = await post(fetch, "prompt", {
      chatId: "c1",
      text: "x",
      continued: true,
      history,
    });
    expect([resent, replied["status"], replied["text"]]).toEqual([200, "ok", "reply 3"]);
    expect(seen).toEqual([
      { kind: "prompt", text: "earlier" },
      { kind: "action", name: "go", surfaceId: "s", context: { a: 1 }, dataModel: undefined },
      { kind: "prompt", text: "x" },
    ]);
    const [again] = await post(fetch, "action", {
      chatId: "c1",
      surfaceId: "s",
      event: { name: "go" },
      continued: true,
    });
    expect(again).toBe(200);
    expect(seen).toHaveLength(4);
    const [fresh, started] = await post(fetch, "prompt", { chatId: "c2", text: "new chat" });
    expect([fresh, started["text"]]).toEqual([200, "reply 1"]);
    const [known, next] = await post(fetch, "prompt", {
      chatId: "c2",
      text: "next",
      continued: true,
    });
    expect([known, next["text"]]).toEqual([200, "reply 2"]);
  });
});
