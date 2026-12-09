import { act, renderHook } from "@testing-library/react";
import { atomicKit } from "atomic-a2ui-playground";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useAnalysis } from "./use-analysis.ts";

const messages = (text: string) =>
  JSON.stringify([
    { version: "v0.9", createSurface: { surfaceId: "s", catalogId: atomicKit.catalogId } },
    {
      version: "v0.9",
      updateComponents: { surfaceId: "s", components: [{ id: "root", component: "Text", text }] },
    },
  ]);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useAnalysis [PG-05]", () => {
  it("analyses a text after the debounce, and a blank one is empty rather than an error to fix", () => {
    const { result, rerender } = renderHook(({ source }) => useAnalysis(source, atomicKit, "a"), {
      initialProps: { source: "" },
    });
    expect(result.current.empty).toBe(true);
    rerender({ source: messages("one") });
    expect(result.current.empty).toBe(true);
    act(() => vi.advanceTimersByTime(300));
    expect(result.current.empty).toBe(false);
    expect(result.current.parse.ok).toBe(true);
    expect(result.current.issue).toBeUndefined();
  });

  it("analyses another buffer's text at once, never the previous buffer's, and yields a new result for equal text", () => {
    const { result, rerender } = renderHook(
      ({ source, buffer }) => useAnalysis(source, atomicKit, buffer),
      { initialProps: { source: messages("one"), buffer: "a" } },
    );
    const before = result.current;
    expect(before.parse.ok).toBe(true);
    rerender({ source: "[{", buffer: "b" });
    expect(result.current.parse.ok).toBe(false);
    expect(result.current.empty).toBe(false);
    rerender({ source: "", buffer: "c" });
    expect(result.current.empty).toBe(true);
    rerender({ source: messages("one"), buffer: "d" });
    expect(result.current.parse.ok).toBe(true);
    expect(result.current).not.toBe(before);
  });

  it("does not analyse again when the debounce settles on what it already shows", () => {
    const { result } = renderHook(() => useAnalysis(messages("one"), atomicKit, "a"));
    const before = result.current;
    act(() => vi.advanceTimersByTime(300));
    expect(result.current).toBe(before);
  });
});
