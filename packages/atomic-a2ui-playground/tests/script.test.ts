import { describe, expect, it } from "vite-plus/test";
import { validate } from "atomic-a2ui";
import { atomicScript } from "../src/script.ts";

const prompt = (text: string) => ({ kind: "prompt", text }) as const;

describe("atomic script", () => {
  it("answers a prompt with a card that passes validate", () => {
    const reply = atomicScript()(prompt("покажи карточку"));
    expect(reply.messages?.length).toBe(3);
    expect(validate(reply.messages).ok).toBe(true);
  });

  it("answers a second prompt by updating the same surface in place", () => {
    const script = atomicScript();
    script(prompt("первая"));
    const reply = script(prompt("вторая"));
    expect(reply.messages?.length).toBe(1);
    expect(JSON.stringify(reply.messages)).toContain("вторая");
  });

  it("answers an action with a data-model update of the request surface", () => {
    const reply = atomicScript()({
      kind: "action",
      name: "confirm",
      surfaceId: "request",
      context: {},
      dataModel: undefined,
    });
    expect(JSON.stringify(reply.messages)).toContain("Подтверждено");
  });

  it("without updates in place every card is a new surface and so is the confirmation", () => {
    const script = atomicScript({ updateInPlace: false });
    const first = script(prompt("первая"));
    const second = script(prompt("вторая"));
    const confirmed = script({
      kind: "action",
      name: "confirm",
      surfaceId: "request-1",
      context: {},
      dataModel: undefined,
    });
    const surfaces = [first, second, confirmed].map(
      (reply) =>
        JSON.stringify(reply.messages).match(/"createSurface":\{"surfaceId":"([^"]+)"/)?.[1],
    );
    expect(surfaces).toEqual(["request-1", "request-2", "confirmed-3"]);
    for (const reply of [first, second, confirmed]) {
      expect(reply.messages?.length).toBeGreaterThanOrEqual(2);
      expect(validate(reply.messages).ok).toBe(true);
    }
    expect(JSON.stringify(confirmed.messages)).toContain("Запрос подтверждён");
  });

  it("is slow for «долго» and fails for «сбой»", () => {
    const script = atomicScript();
    expect(script(prompt("Долго думай")).delayMs).toBe(4000);
    expect(script(prompt("сбой")).failure).toBe(503);
  });
});
