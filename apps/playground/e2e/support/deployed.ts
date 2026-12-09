import { expect, type Browser, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { serveFolder, type HostOptions, type StaticHost } from "./static-host.ts";

/**
 * R2-STATIC / R2-OFFLINE: the BUILT playground folder (`pnpm build`, apps/playground/dist) is copied into a plain static
 * host (`static-host.ts`: no rules, no agent server) under a sub-path and at the server root, and the browser's every
 * request is recorded.
 */
export const DIST = fileURLToPath(new URL("../../dist", import.meta.url));
export const PLACES = [
  { name: "a sub-path", prefix: "/atomic-a2ui/playground" },
  { name: "the server root", prefix: "" },
] as const;

export interface Deployment {
  readonly host: StaticHost;
  readonly page: Page;
  /** Every URL the browser asked for, the iframes' too. */
  readonly urls: readonly string[];
  readonly prefix: string;
}

/** Runs `body` against a fresh deployment of the folder under `prefix`; the browser has no other network. */
export async function deployed(
  browser: Browser,
  prefix: string,
  body: (deployment: Deployment) => Promise<void>,
  options?: HostOptions,
): Promise<void> {
  const host = await serveFolder(DIST, prefix, options);
  const context = await browser.newContext({
    baseURL: `${host.origin}${prefix}/`,
    viewport: { width: 1280, height: 800 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const urls: string[] = [];
  context.on("request", (request) => urls.push(request.url()));
  try {
    await body({ host, page: await context.newPage(), urls, prefix });
  } finally {
    await context.close();
    await host.close();
  }
}

export const apiCalls = ({ urls, prefix }: Deployment) =>
  urls.filter((url) => new URL(url).pathname.startsWith(`${prefix}/api/`));

/** Every request stayed inside the folder: this origin, under the prefix, files that exist, no `api/`. */
export function expectOnlyTheFolder(deployment: Deployment): void {
  const { host, prefix, urls } = deployment;
  expect(urls.length).toBeGreaterThan(5);
  for (const url of urls) {
    if (/^(data|blob|about):/.test(url)) continue;
    const { origin, pathname } = new URL(url);
    expect(origin, url).toBe(host.origin);
    expect(`${pathname}/`.startsWith(`${prefix}/`), url).toBe(true);
    expect(pathname.startsWith(`${prefix}/api/`), url).toBe(false);
  }
  expect(host.requests.filter(({ status }) => status >= 400)).toEqual([]);
}
