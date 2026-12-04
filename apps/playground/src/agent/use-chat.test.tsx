import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { chatOn, serverFetch } from "./test-fixtures.ts";
import { useChat } from "./use-chat.ts";

const [kit] = KITS;
const MODELS = { models: [{ id: "m1", name: "M1" }], current: "m1" };

describe("the Agent page's chat asks for the model list only when a server is there [R2-NOSERVER]", () => {
  it("sends no request while the server is unknown or absent, and asks once it is up", async () => {
    const { fetch, requests } = serverFetch({ models: () => MODELS }, kit.contractVersion);
    const chat = chatOn(kit, fetch);
    const { result, rerender } = renderHook(({ up }) => useChat(chat, up), {
      initialProps: { up: false },
    });
    await Promise.resolve();
    expect(requests).toEqual([]);
    expect(result.current.models).toBeUndefined();
    rerender({ up: true });
    await Promise.resolve();
    await Promise.resolve();
    expect(requests.map((request) => request.endpoint)).toEqual(["models"]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(result.current.models?.list.map((model) => model.id)).toEqual(["m1"]);
  });
});
