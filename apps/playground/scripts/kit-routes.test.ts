import { describe, expect, it } from "vite-plus/test";
import { KIT_PACKAGES, readKitRoutes } from "./kit-routes.ts";
import { KITS } from "../src/kits.ts";

describe("kit routes: the static build reads each kit's routes.json instead of loading the kit", () => {
  it("[NODE-SAFE, R2-STATIC] lists one package per kit of src/kits.ts, and each routes.json names that kit's pages", () => {
    expect(KIT_PACKAGES).toHaveLength(KITS.length);
    const routes = readKitRoutes(import.meta.url);
    expect(routes.map((kit) => kit.componentDemos)).toEqual(
      KITS.map((kit) => kit.componentDemos.map(({ id }) => ({ id }))),
    );
    expect(routes.map((kit) => kit.compositionDemos)).toEqual(
      KITS.map((kit) => kit.compositionDemos.map(({ id }) => ({ id }))),
    );
    expect(routes.map((kit) => kit.integrations)).toEqual(
      KITS.map((kit) => kit.integrations.map(({ slug }) => ({ slug }))),
    );
  });
});
