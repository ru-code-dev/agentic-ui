import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { navigate, onPathname } from "./router.tsx";

afterEach(() => {
  history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

describe("router", () => {
  it("[ATOMIC-R17] navigating to the page already shown pushes no history entry and tells no listener (a click on the active item)", () => {
    history.replaceState(null, "", "/workspace/");
    const push = vi.spyOn(history, "pushState");
    const seen: string[] = [];
    const off = onPathname((pathname) => seen.push(pathname));
    const before = history.length;
    navigate("/workspace");
    expect(push).not.toHaveBeenCalled();
    expect(history.length).toBe(before);
    expect(seen).toEqual([]);
    navigate("/agent");
    expect(push).toHaveBeenCalledTimes(1);
    expect(history.length).toBe(before + 1);
    expect(seen).toEqual(["/agent"]);
    off();
  });
});
