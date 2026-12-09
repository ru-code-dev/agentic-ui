import { act, render, waitFor } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { openPreviewChannel, type PreviewChannelMessage } from "../preview/channel.ts";
import { createAgentLog } from "./agent-chat.ts";
import { chatOn, demoOf, outcome, serverFetch, update } from "./test-fixtures.ts";
import { useAgentPreview } from "./use-agent-preview.ts";
import type { UseChat } from "./use-chat.ts";

const [kit] = KITS;
const { messages, surfaceId } = demoOf(kit);

/** The Agent page's hook over a chat, and a second channel end that plays the `/preview` document. */
function setup(prompt: () => ReturnType<typeof outcome>) {
  const { fetch, requests } = serverFetch(
    { prompt, action: () => outcome(update(surfaceId)) },
    kit.contractVersion,
  );
  const chat = chatOn(kit, fetch);
  const log = createAgentLog(chat);
  const seen: PreviewChannelMessage[] = [];
  const preview = openPreviewChannel();
  preview.subscribe((message) => seen.push(message));
  const hook: { toPreview?: (id: string, value: unknown) => void } = {};
  function Page() {
    const state = useSyncExternalStore(chat.subscribe, chat.getState, chat.getState);
    hook.toPreview = useAgentPreview({ ...state, chat } as unknown as UseChat, log);
    return null;
  }
  render(<Page />);
  const sent = (type: PreviewChannelMessage["type"]) =>
    seen.filter((message) => message.type === type);
  return {
    chat,
    log,
    preview,
    seen,
    sent,
    requests,
    toPreview: (id: string, value: unknown) => hook.toPreview?.(id, value),
  };
}

const hello = (preview: ReturnType<typeof openPreviewChannel>) =>
  act(async () => preview.post({ type: "hello", previewId: "p1" }));

describe("the Agent page's preview channel", () => {
  it("renders what the chat applied from a clean state when the preview greets, then sends only what a turn adds", async () => {
    const { chat, preview, sent } = setup(() => outcome(messages));
    await hello(preview);
    await waitFor(() => expect(sent("render")).toHaveLength(1));
    expect(sent("render")[0]).toMatchObject({ messages: [] });
    await act(() => chat.send("покажи"));
    await waitFor(() => expect(sent("reply")).toHaveLength(1));
    expect(sent("reply")[0]).toMatchObject({ messages });
    await act(() => chat.action({ name: "go", surfaceId, dataModel: {} }));
    await waitFor(() => expect(sent("reply")).toHaveLength(2));
    expect(sent("reply")[1]).toMatchObject({ messages: update(surfaceId) });
    await hello(preview);
    await waitFor(() => expect(sent("render")).toHaveLength(2));
    expect(sent("render")[1]).toMatchObject({ messages: [...messages, ...update(surfaceId)] });
    preview.close();
  });

  it("renders from a clean state again for a new chat and says nothing before the preview greeted", async () => {
    const { chat, preview, sent } = setup(() => outcome(messages));
    await act(() => chat.send("покажи"));
    expect(sent("reply")).toHaveLength(0);
    await hello(preview);
    await waitFor(() => expect(sent("render")).toHaveLength(1));
    expect(sent("render")[0]).toMatchObject({ messages });
    await act(() => chat.reset());
    await waitFor(() => expect(sent("render")).toHaveLength(2));
    expect(sent("render")[1]).toMatchObject({ messages: [] });
    preview.close();
  });

  it("takes the preview's actions, data models and errors where the page's own surfaces' went; console errors are not the chat's", async () => {
    const { chat, log, preview, requests } = setup(() => outcome(messages));
    await act(() => chat.send("покажи"));
    await hello(preview);
    const timestamp = "2026-10-27T00:00:00.000Z";
    await act(async () => {
      preview.post({
        type: "action",
        previewId: "p1",
        name: "form.submit",
        surfaceId,
        context: { a: 1 },
        dataModel: { form: 1 },
        timestamp,
      });
      preview.post({ type: "dataModel", previewId: "p1", surfaceId, value: { form: 2 } });
      preview.post({ type: "error", previewId: "p1", source: "console", message: "шум" });
      preview.post({ type: "error", previewId: "p1", source: "render", message: "сломалось" });
      preview.post({ type: "rendered", previewId: "p1", revision: 1 });
    });
    await waitFor(() => expect(requests.map((request) => request.endpoint)).toContain("action"));
    const state = log.useLog.getState();
    expect(state.events.map((event) => [event.kind, event.name])).toContainEqual([
      "action",
      "form.submit",
    ]);
    expect(state.dataModels).toEqual({ [surfaceId]: { form: 2 } });
    expect(state.runtimeErrors).toEqual(["сломалось"]);
    preview.close();
  });

  it("forwards a data-model edit of the Data model tab to the preview", async () => {
    const { preview, sent, toPreview } = setup(() => outcome(messages));
    await hello(preview);
    toPreview(surfaceId, { edited: true });
    await waitFor(() => expect(sent("applyDataModel")).toHaveLength(1));
    expect(sent("applyDataModel")[0]).toMatchObject({ surfaceId, value: { edited: true } });
    preview.close();
  });
});
