import { afterEach, describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { STORAGE_KEY } from "../state/workspace-store.ts";
import { previewKit, previewUrl } from "./preview-url.ts";

const [first, second] = KITS;
const other = second ?? first;

afterEach(() => history.replaceState(null, "", "/"));

describe("preview url", () => {
  it("names the kit in the link", () => {
    expect(previewUrl(other.id)).toMatch(new RegExp(`/preview/\\?kit=${other.id}$`));
  });

  it("[ATOMIC-R17] links a demo's own preview URL with the kit", () => {
    expect(previewUrl(other.id, "/preview/examples/05-order-checkout")).toMatch(
      new RegExp(`/preview/examples/05-order-checkout/\\?kit=${other.id}$`),
    );
  });

  it("renders with the kit the URL names, whatever the playground shows", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { kit: first.id }, version: 1 }));
    history.replaceState(null, "", `/preview?kit=${other.id}`);
    expect(previewKit().id).toBe(other.id);
  });

  it("renders with the kit the playground shows when the URL names none", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { kit: other.id }, version: 1 }));
    expect(previewKit().id).toBe(other.id);
  });

  it("falls back to the first kit for a kit that is not in the config", () => {
    history.replaceState(null, "", "/preview?kit=gone");
    expect(previewKit().id).toBe(first.id);
  });
});
