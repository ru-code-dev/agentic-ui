import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { historyOf, restoredSurfaces } from "./chat-history-data.ts";
import { REPAIR_DELAY_MS } from "./repair.ts";
import { chatOn, demoOf, outcome, serverFetch } from "./test-fixtures.ts";

const settle = () => new Promise((done) => setTimeout(done, REPAIR_DELAY_MS + 150));

const componentsOf = (surface: unknown) =>
  JSON.stringify(
    [
      ...(surface as { componentsModel: { entries: Iterable<[string, { properties: unknown }]> } })
        .componentsModel.entries,
    ].map(([id, model]) => [id, model.properties]),
  );

describe.each(KITS)("Agent chat of the $id kit after a render-error repair", (kit) => {
  it("restores and resends the repaired reply only, never the dropped one", async () => {
    const { messages, surfaceId } = demoOf(kit);
    const repairedMessages = JSON.parse(
      JSON.stringify(messages).replace(/"text":"([^"]+)"/, '"text":"REPAIRED"'),
    ) as unknown[];
    expect(JSON.stringify(repairedMessages)).not.toBe(JSON.stringify(messages));
    const replies = [
      outcome(messages, { turnId: "t1" }),
      outcome(repairedMessages, { turnId: "t2" }),
    ];
    const { fetch } = serverFetch(
      { prompt: () => replies.shift() ?? outcome([]) },
      kit.contractVersion,
    );
    const chat = chatOn(kit, fetch);
    await chat.send("покажи");
    chat.reportRenderError("X «x»: boom");
    await settle();
    const { turns, surfaces } = chat.getState();
    expect(turns.map((turn) => turn.result?.state)).toEqual(["ui", "ui"]);
    const live = componentsOf(surfaces.processor.getSurface(surfaceId));
    expect(live).toContain("REPAIRED");
    const restored = restoredSurfaces(kit, turns);
    expect(componentsOf(restored.processor.getSurface(surfaceId))).toBe(live);
    expect(historyOf(turns, 0).replies).toEqual([repairedMessages]);
    chat.dispose();
  });
});
