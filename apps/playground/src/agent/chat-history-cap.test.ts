import { describe, expect, it } from "vite-plus/test";
import { hostHistoryOf, resentNote } from "../integration/host-chat-history.ts";
import { KITS } from "../kits.ts";
import { bytesOf, contextNotes, historyFor, historyOf, newestTurns } from "./chat-history-data.ts";
import type { HistoryTurn } from "./client.ts";
import type { ChatTurn } from "./chat-state.ts";

const SERVER_REPLIES = 500;
const SERVER_TURNS = 40;
const SERVER_TURN_CHARS = 20_000;
const SERVER_BODY = 1_048_576;

const bytes = bytesOf;
const newestReplies = (replies: readonly (readonly unknown[])[]) =>
  historyFor(replies, [], 0).replies;
const PASTE = "id;name;amount\n1;Иван;100\n".repeat(1000);

describe("the replies of a resent chat", () => {
  it("are the newest ones, at most 500 and 640 KiB, oldest first", () => {
    const small = Array.from({ length: 600 }, (_, i) => [{ n: i }]);
    expect(newestReplies(small)).toEqual(small.slice(100));
    const big = Array.from({ length: 4 }, (_, i) => [{ n: i, pad: "x".repeat(300_000) }]);
    expect(newestReplies(big)).toEqual(big.slice(2));
    expect(newestReplies([])).toEqual([]);
  });

  it("are measured in bytes: text of two-byte characters fills the body twice as fast", () => {
    const cyrillic = Array.from({ length: 4 }, (_, i) => [{ n: i, pad: "я".repeat(200_000) }]);
    const kept = newestReplies(cyrillic);
    expect(kept).toEqual(cyrillic.slice(3));
    expect(bytes(kept)).toBeLessThan(SERVER_BODY);
  });
});

const prompt = (text: string, answer = "ok"): HistoryTurn => ({
  request: { kind: "prompt", text },
  text: answer,
});
const action = (context?: unknown): HistoryTurn => ({
  request: {
    kind: "action",
    surfaceId: "s",
    event: context === undefined ? { name: "go" } : { name: "go", context },
  },
  text: "ok",
});
const chatTurn = (id: number, text: string, answer = "ok"): ChatTurn => ({
  id,
  request: { kind: "prompt", text },
  model: undefined,
  result: {
    state: "text",
    text: answer,
    surfaceIds: [],
    messages: [],
    attempts: 1,
    durationMs: 1,
    errors: [],
  },
});

describe("the turns of a resent chat keep the server's caps (40 turns of 20000 characters, the body)", () => {
  it("a prompt or an answer longer than 20000 characters is cut to 20000, by characters never half a pair", () => {
    const long = `${PASTE}😀`;
    const [first] = newestTurns([prompt(long, long)]);
    expect(first?.request.kind === "prompt" && [...first.request.text]).toHaveLength(
      SERVER_TURN_CHARS,
    );
    expect([...(first?.text ?? "")]).toHaveLength(SERVER_TURN_CHARS);
    const emoji = "😀".repeat(SERVER_TURN_CHARS + 1);
    const [pairs] = newestTurns([prompt(emoji)]);
    const text = pairs?.request.kind === "prompt" ? pairs.request.text : "";
    expect([...text]).toHaveLength(SERVER_TURN_CHARS);
    expect(text).toBe("😀".repeat(SERVER_TURN_CHARS));
    expect(text.at(-1)).toBe("\ude00");
  });

  it("a turn that fits is passed on untouched", () => {
    const turns = [prompt("a"), action({ a: 1 }), prompt("б".repeat(SERVER_TURN_CHARS))];
    expect(newestTurns(turns)).toEqual(turns);
  });

  it("an action whose context would not fit the server's line loses the context, keeps the event name", () => {
    const [cut] = newestTurns([action({ rows: "x".repeat(15_000) })]);
    expect(cut).toEqual({
      request: { kind: "action", surfaceId: "s", event: { name: "go" } },
      text: "ok",
    });
    const small = action({ rows: "x".repeat(100) });
    expect(newestTurns([small])).toEqual([small]);
  });

  it("the newest 40 turns are kept, oldest first", () => {
    const turns = Array.from({ length: 60 }, (_, i) => prompt(`ход ${i}`));
    expect(newestTurns(turns)).toEqual(turns.slice(-SERVER_TURNS));
  });

  it("many long turns: the newest ones that fit 200 KiB, never the oldest", () => {
    const turns = Array.from({ length: 40 }, (_, i) => prompt(`${i} ${PASTE}`, PASTE));
    const kept = newestTurns(turns);
    expect(bytes(kept)).toBeLessThanOrEqual(200 * 1024);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(40);
    expect(kept.at(-1)?.request).toMatchObject({ text: expect.stringContaining("39 ") });
  });

  it("a turn nothing of which fits leaves the context empty rather than breaking the request", () => {
    expect(
      newestTurns([prompt("\0".repeat(SERVER_TURN_CHARS), "\0".repeat(SERVER_TURN_CHARS))]),
    ).toEqual([]);
  });

  it("the Agent page's history and the host chat's history both follow", () => {
    const turns = Array.from({ length: 3 }, (_, i) => chatTurn(i + 1, `${PASTE}😀`, PASTE));
    const host = turns.map(() => prompt(`${PASTE}😀`, PASTE));
    for (const history of [historyOf(turns, 0), hostHistoryOf([], host, 0)]) {
      expect(history.turns).toHaveLength(3);
      for (const turn of history.turns) {
        expect(turn.request.kind === "prompt" && [...turn.request.text].length).toBe(
          SERVER_TURN_CHARS,
        );
        expect([...turn.text].length).toBeLessThanOrEqual(SERVER_TURN_CHARS);
      }
    }
  });
});

describe("what the user is told about the turns the model got", () => {
  it("all turns, untouched: the model got all of them", () => {
    const all = [prompt("a"), prompt("b")];
    expect(contextNotes(all, newestTurns(all))).toEqual(["модели переданы все: 2 хода"]);
  });

  it("trimmed turns: the last N of M", () => {
    const all = Array.from({ length: 45 }, (_, i) => prompt(`${i}`));
    expect(contextNotes(all, newestTurns(all))).toEqual([
      "модели переданы последние 40 из 45 ходов (ограничение размера)",
    ]);
  });

  it("cut turns: how many were cut, by the same words on both pages", () => {
    const all = [prompt("a"), prompt(PASTE), prompt(PASTE, PASTE)];
    const notes = contextNotes(all, newestTurns(all));
    expect(notes).toEqual([
      "модели переданы все: 3 хода",
      "в 2 из 3 ходов содержимое обрезано до 20000 символов",
    ]);
    expect(resentNote(all, { replies: [], turns: newestTurns(all) })).toBe(
      `Сервер не знал этот чат: история отправлена заново (ответов применено снова: 0; ${notes.join("; ")})`,
    );
  });
});

describe.each(KITS)("a very long chat of the $id kit resent after unknown_chat", (kit) => {
  const demo = kit.compositionDemos.at(-1)?.messages ?? [];
  const turns: ChatTurn[] = Array.from({ length: 600 }, (_, i) => ({
    ...chatTurn(i + 1, `ход ${i} ${PASTE}`, PASTE),
    result: {
      state: "ui",
      text: PASTE,
      surfaceIds: [],
      messages: demo,
      attempts: 1,
      durationMs: 1,
      errors: [],
    },
  }));
  const histories = {
    "the Agent page": historyOf(turns, 6),
    "the host chat": hostHistoryOf(
      turns.map((_turn, i) => ({
        id: `a-${i}`,
        role: "assistant",
        parts: [{ type: "a2ui", data: demo }],
      })),
      turns.map((turn) => ({
        request: { kind: "prompt", text: turn.request.kind === "prompt" ? turn.request.text : "" },
        text: turn.result?.text ?? "",
      })),
      6,
    ),
  };

  it.each(Object.entries(histories))("stays within the server's caps (%s)", (_page, history) => {
    const body = JSON.stringify({
      chatId: "chat-0123456789abcdef",
      text: "дальше",
      continued: true,
      history,
    });
    expect(history.replies.length).toBeLessThanOrEqual(SERVER_REPLIES);
    expect(history.turns.length).toBeLessThanOrEqual(SERVER_TURNS);
    for (const turn of history.turns) {
      expect([...turn.text].length).toBeLessThanOrEqual(SERVER_TURN_CHARS);
      if (turn.request.kind === "prompt")
        expect([...turn.request.text].length).toBeLessThanOrEqual(SERVER_TURN_CHARS);
    }
    expect(new TextEncoder().encode(body).length).toBeLessThan(SERVER_BODY - 150_000);
  });
});

describe("the history of a resent chat leaves the new request its room in the body", () => {
  const replies = Array.from({ length: 20 }, (_, i) => [{ n: i, rows: "я".repeat(17_500) }]);
  const earlier = replies.map((_reply, i) => prompt(`ход ${i}`, "готово"));
  const requestBody = (text: string, history: unknown) =>
    bytes({ chatId: "chat-0123456789abcdef", text, continued: true, history });

  it("a 467 KB paste after a 700 KB chat: the replies give way, the body stays under the limit", () => {
    const text = PASTE.repeat(10) + "я".repeat(80_000);
    const asked = bytes(text);
    expect(asked).toBeGreaterThan(400_000);
    const unaware = historyFor(replies, earlier, 0);
    expect(requestBody(text, unaware)).toBeGreaterThan(SERVER_BODY);
    const history = historyFor(replies, earlier, asked);
    expect(requestBody(text, history)).toBeLessThanOrEqual(SERVER_BODY);
    expect(history.replies.length).toBeGreaterThan(0);
    expect(history.replies.length).toBeLessThan(unaware.replies.length);
    expect(history.replies).toEqual(replies.slice(-history.replies.length));
    expect(history.turns).toEqual(earlier);
  });

  it("a small request takes the replies' full 640 KiB; a request that fills the body leaves none", () => {
    expect(bytes(historyFor(replies, earlier, 10).replies)).toBeGreaterThan(600 * 1024);
    expect(historyFor(replies, earlier, SERVER_BODY).replies).toEqual([]);
  });

  it("the host chat's history takes the same room", () => {
    const messages = replies.map((data, i) => ({
      id: `a-${i}`,
      role: "assistant" as const,
      parts: [{ type: "a2ui" as const, data }],
    }));
    const asked = 467_545;
    const history = hostHistoryOf(messages, earlier, asked);
    expect(history).toEqual(historyFor(replies, earlier, asked));
    expect(history.replies.length).toBeLessThan(historyFor(replies, earlier, 0).replies.length);
    expect(bytes(history) + asked).toBeLessThan(SERVER_BODY);
  });
});
