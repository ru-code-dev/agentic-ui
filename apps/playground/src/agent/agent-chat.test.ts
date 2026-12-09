import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { agentSession, createAgentLog, notSent } from "./agent-chat.ts";
import { chatOn, outcome, serverFetch } from "./test-fixtures.ts";

const [kit] = KITS;
const messages = kit.compositionDemos[0]?.messages ?? [];

const action = (name: string) => ({
  name,
  surfaceId: "s1",
  context: undefined,
  timestamp: "2026-10-27T00:00:00.000Z",
  dataModel: { form: { name: "Анна" } },
});

describe("Agent page event log [SV-C20, PR-03]", () => {
  it("logs every surface action (a dropped one says so) and a reply event per turn that changed surfaces", async () => {
    const { fetch } = serverFetch(
      { prompt: () => outcome(messages), action: () => outcome([], { text: "только текст" }) },
      kit.contractVersion,
    );
    const chat = chatOn(kit, fetch);
    const log = createAgentLog(chat);
    await chat.send("x");
    log.action(action("form.submit"), true);
    const turn = chat.action({ name: "form.submit", surfaceId: "s1", dataModel: {} });
    log.action(action("form.submit"), false);
    await turn;
    expect(log.useLog.getState().events.map((e) => [e.kind, e.name])).toEqual([
      ["reply", "prompt → ok"],
      ["action", "form.submit"],
      ["action", notSent("form.submit")],
    ]);
    log.error("s1: boom");
    log.error("s1: boom");
    expect(log.useLog.getState().runtimeErrors).toEqual(["s1: boom"]);
    await chat.reset();
    expect(log.useLog.getState()).toMatchObject({ events: [], runtimeErrors: [] });
  });

  it("empties the events on Clear and names a fallback reply", async () => {
    const { fetch } = serverFetch(
      { prompt: () => outcome(messages, { status: "fallback", fallback: true }) },
      kit.contractVersion,
    );
    const chat = chatOn(kit, fetch);
    const log = createAgentLog(chat);
    await chat.send("x");
    expect(log.useLog.getState().events.map((e) => e.name)).toEqual(["prompt → fallback"]);
    log.clear();
    expect(log.useLog.getState().events).toEqual([]);
  });

  it("keeps one chat per kit for the whole session", () => {
    const session = agentSession(kit);
    expect(agentSession(kit)).toBe(session);
    expect(agentSession(KITS.at(-1) ?? kit).chat === session.chat).toBe(KITS.length === 1);
  });
});
