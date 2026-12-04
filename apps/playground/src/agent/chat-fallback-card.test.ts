import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { chatOn, demoOf, outcome, serverFetch } from "./test-fixtures.ts";

const CARD = "agent-fallback";

describe.each(KITS)("the fallback card in the Agent chat of the $id kit [FX-02]", (kit) => {
  const { messages, surfaceId } = demoOf(kit);
  const asCard = JSON.parse(JSON.stringify(messages).replaceAll(surfaceId, CARD)) as unknown[];
  const remove = { version: "v0.9", deleteSurface: { surfaceId: CARD } };

  const chatWithCard = async (answer: object) => {
    const answers = [
      outcome(asCard, { status: "fallback", fallback: true, text: "Черновик" }),
      answer,
    ];
    const { fetch } = serverFetch({ prompt: () => answers.shift() ?? {} }, kit.contractVersion);
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    expect(chat.getState().turns[0]?.result?.state).toBe("failed-ui");
    expect(chat.getState().surfaces.processor.getSurface(CARD)).toBeDefined();
    await chat.send("ещё");
    return chat.getState();
  };

  it("`ui = auto`: a text answer whose only message is the card's delete removes the card and is a text answer, not «Интерфейс готов»", async () => {
    const state = await chatWithCard(outcome([remove], { text: "Готово, без интерфейса." }));
    expect(state.turns[1]?.result?.state).toBe("text");
    expect(state.surfaces.processor.getSurface(CARD)).toBeUndefined();
  });

  it("`ui = always`: an answer with UI after the delete removes the card, shows the UI and is a UI answer", async () => {
    const state = await chatWithCard(outcome([remove, ...messages], { text: "Готово" }));
    expect(state.turns[1]?.result?.state).toBe("ui");
    expect(state.surfaces.processor.getSurface(CARD)).toBeUndefined();
    expect(state.surfaces.processor.getSurface(surfaceId)).toBeDefined();
  });
});
