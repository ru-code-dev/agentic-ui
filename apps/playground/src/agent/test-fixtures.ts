import type { KitSettings } from "@agentic-ui/kit-settings";
import { vi } from "vite-plus/test";
import { createChat } from "./chat.ts";
import type { Outcome } from "./client.ts";

/** Shared fixtures of the Agent page unit tests (not part of the app bundle: only tests import it). */
export const VERSION = "urn:test sha256:0123456789ab";

/** A body as the server sends it: with the contract version of the kit the page runs. */
export const versioned = <T extends object>(body: T, contractVersion = VERSION) => ({
  contractVersion,
  ...body,
});

/** An ok outcome whose UI is `messages`. */
export const outcome = (messages: readonly unknown[], over: Partial<Outcome> = {}) => ({
  chatId: "x",
  status: "ok",
  messages,
  text: "",
  fallback: false,
  errors: [],
  attempts: 1,
  durationMs: 1,
  ...over,
});

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

export interface Request {
  readonly endpoint: string;
  readonly body: Record<string, unknown>;
}

type Reply = Response | object | Promise<Response | object>;

/**
 * A server for `fetch`: each endpoint answers with its handler (an object is a 200 body with the page's contract
 * version, a Response goes through as is); an endpoint without a handler is a 404 like a server without it.
 */
export function serverFetch(
  routes: Partial<Record<string, (request: Request) => Reply>>,
  contractVersion = VERSION,
) {
  const requests: Request[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const url = new URL(String(input), "http://page");
    const endpoint = url.pathname.split("/").at(-1) ?? "";
    const body: Record<string, unknown> =
      init?.body === undefined
        ? Object.fromEntries(url.searchParams)
        : JSON.parse(String(init.body));
    const request = { endpoint, body };
    requests.push(request);
    const reply = await routes[endpoint]?.(request);
    if (reply === undefined) return new Response("Not Found", { status: 404 });
    return reply instanceof Response ? reply : json(versioned(reply, contractVersion));
  });
  return { fetch, requests };
}

/** A chat of `kit` on a scripted server. */
export const chatOn = (kit: KitSettings, fetch: typeof globalThis.fetch, pollMs = 5) =>
  createChat({ kit, endpoint: "/api", fetch, pollMs });

/** A composition demo of the kit: valid messages and the surface they create. */
export const demoOf = (kit: KitSettings) => {
  const messages = kit.compositionDemos[0]?.messages ?? [];
  const surfaceId = messages
    .map(
      (message) => (message as { createSurface?: { surfaceId?: string } }).createSurface?.surfaceId,
    )
    .find((id) => id !== undefined);
  return { messages, surfaceId: surfaceId ?? "" };
};

/** A reply that changes the data model of a surface. */
export const update = (surfaceId: string) => [
  { version: "v0.9", updateDataModel: { surfaceId, path: "/", value: { touched: true } } },
];
