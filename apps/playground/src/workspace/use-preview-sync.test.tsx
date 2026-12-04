import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { PreviewChannelMessage } from "../preview/channel.ts";
import { useSession } from "../state/session-store.ts";
import type { Analysis } from "./use-analysis.ts";
import { usePreviewSync } from "./use-preview-sync.ts";

const channel = vi.hoisted(() => {
  const posted: PreviewChannelMessage[] = [];
  return { posted, post: (message: PreviewChannelMessage) => void posted.push(message) };
});
vi.mock("../preview/use-channel.ts", () => ({ useChannel: () => channel.post }));
const { posted } = channel;

const valid = (...messages: unknown[]): Analysis => ({
  parse: { ok: true, messages, format: "array" },
  issue: undefined,
  empty: false,
});
const broken: Analysis = {
  parse: { ok: false, error: { message: "bad", line: 1, column: 1 } },
  issue: undefined,
  empty: false,
};
const blank: Analysis = {
  parse: { ok: false, error: { message: "The editor is empty", line: 1, column: 1 } },
  issue: undefined,
  empty: true,
};
const lastRender = () =>
  posted.findLast((message) => message.type === "render") as Extract<
    PreviewChannelMessage,
    { type: "render" }
  >;

beforeEach(() => {
  posted.length = 0;
  useSession.setState({ validRender: false, previewErrors: [], dataModels: {}, revision: 0 });
});

describe("the preview of the active buffer [PG-24]", () => {
  it("renders a text that parses, and a buffer switch to a blank one empties the frame", () => {
    const { rerender } = renderHook(({ analysis, buffer }) => usePreviewSync(analysis, buffer), {
      initialProps: { analysis: valid({ a: 1 }), buffer: "a" },
    });
    expect(lastRender().messages).toEqual([{ a: 1 }]);
    expect(useSession.getState().validRender).toBe(true);
    rerender({ analysis: blank, buffer: "b" });
    expect(lastRender().messages).toEqual([]);
    expect(useSession.getState().validRender).toBe(false);
  });

  it("never falls back to the previous buffer's last valid render while the new text is broken", () => {
    const { rerender } = renderHook(({ analysis, buffer }) => usePreviewSync(analysis, buffer), {
      initialProps: { analysis: valid({ a: 1 }), buffer: "a" },
    });
    rerender({ analysis: broken, buffer: "b" });
    expect(lastRender().messages).toEqual([]);
    expect(useSession.getState().validRender).toBe(false);
    rerender({ analysis: valid({ b: 1 }), buffer: "b" });
    rerender({ analysis: broken, buffer: "b" });
    expect(lastRender().messages).toEqual([{ b: 1 }]);
    expect(useSession.getState().validRender).toBe(true);
  });

  it("shows nothing for a buffer the user emptied: no render, no data model, and no going back to an older text [PG-05]", () => {
    const { rerender } = renderHook(({ analysis, buffer }) => usePreviewSync(analysis, buffer), {
      initialProps: { analysis: valid({ a: 1 }), buffer: "a" },
    });
    useSession.getState().setDataModel("s1", { x: 1 });
    rerender({ analysis: blank, buffer: "a" });
    expect(lastRender().messages).toEqual([]);
    expect(useSession.getState().validRender).toBe(false);
    expect(useSession.getState().dataModels).toEqual({});
    rerender({ analysis: broken, buffer: "a" });
    expect(lastRender().messages).toEqual([]);
    expect(useSession.getState().validRender).toBe(false);
  });

  it("clears the previous buffer's errors and data models with the switch", () => {
    const { rerender } = renderHook(({ analysis, buffer }) => usePreviewSync(analysis, buffer), {
      initialProps: { analysis: valid({ a: 1 }), buffer: "a" },
    });
    useSession.getState().reportError("render", "boom");
    useSession.getState().setDataModel("s", { x: 1 });
    rerender({ analysis: valid({ b: 1 }), buffer: "b" });
    expect(useSession.getState().previewErrors).toEqual([]);
    expect(useSession.getState().dataModels).toEqual({});
  });
});
