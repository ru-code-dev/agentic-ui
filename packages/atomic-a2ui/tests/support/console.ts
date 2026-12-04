import { afterEach, beforeEach, expect, vi, type MockInstance } from "vite-plus/test";

export function failOnConsoleNoise(): void {
  let error: MockInstance;
  let warn: MockInstance;
  beforeEach(() => {
    error = vi.spyOn(console, "error");
    warn = vi.spyOn(console, "warn");
  });
  afterEach(() => {
    expect(error.mock.calls).toEqual([]);
    expect(warn.mock.calls).toEqual([]);
    error.mockRestore();
    warn.mockRestore();
  });
}

/** React reports an error a boundary caught through console.error (jsdom too, as uncaught): the test expected it. */
export function expectCaughtRenderError(): void {
  const logged = vi.mocked(console.error).mock.calls.map((call) => String(call[0]));
  expect(logged.some((line) => line.includes("The above error occurred"))).toBe(true);
  vi.mocked(console.error).mockClear();
}
