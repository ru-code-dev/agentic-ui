import type { ReactComponentImplementation } from "@a2ui/react/v0_9";
import type { SurfaceModel } from "@a2ui/web_core/v0_9";
import type { ComponentType } from "react";

/** What the scripted agent is asked: a user message or a surface action (with the surface's data model). */
export type ScriptRequest =
  | { readonly kind: "prompt"; readonly text: string }
  | {
      readonly kind: "action";
      readonly name: string;
      readonly surfaceId: string;
      readonly context: unknown;
      readonly dataModel: unknown;
    };

/** Its reply: the text always, A2UI messages when the turn needs UI; `fallback` = UI failed. */
export interface ScriptReply {
  readonly text: string;
  readonly messages?: readonly unknown[];
  readonly status?: "ok" | "fallback";
  /** The request fails with this HTTP status (the page shows an error turn). */
  readonly failure?: number;
  /** This reply takes longer than the server's default (time to press Cancel). */
  readonly delayMs?: number;
}

/** A deterministic agent: the same request (in the same chat state) always gets the same reply. */
export type Script = (request: ScriptRequest) => ScriptReply;

export interface ScriptOptions {
  /** false: every reply shows its own new surface; the host's chat has no store to update an earlier one (default true). */
  readonly updateInPlace?: boolean;
}

export type KitSurface = SurfaceModel<ReactComponentImplementation>;

/** What a kit's integration page gets from the playground shell (the rest of a demo is plain consumer code). */
export interface KitConnection {
  /** The agent server's base: Live = `/api`, Scripted = the in-browser scripted server. */
  readonly endpoint: string;
  readonly fetch: typeof globalThis.fetch;
  /** A host's own LLM call: the raw model reply (text with `<a2ui-json>` blocks). */
  readonly llm: (text: string) => Promise<string>;
}

export interface KitIntegrationProps {
  readonly connection: KitConnection;
  /** Playground only: the demo's live surfaces for the Data model tab (a demo that cannot reach them never calls it). */
  readonly showSurfaces: (surfaces: readonly KitSurface[]) => void;
}

export interface HostTextPart {
  readonly type: "text";
  readonly text: string;
}

/** The element of a reply the host decided is A2UI: `data` = plain A2UI messages. */
export interface HostA2uiPart {
  readonly type: "a2ui";
  readonly data: unknown;
}

export type HostPart = HostTextPart | HostA2uiPart;

export interface HostMessage {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly parts: readonly HostPart[];
}

/** A surface's action as the host posts it to its server (the plain A2UI client action fits). */
export interface HostAction {
  readonly surfaceId: string;
  readonly name: string;
  readonly context?: unknown;
}

/**
 * The host's own chat, as a host app keeps one (here: the Integration shell's plumbing): its messages, what it
 * sends to its server, and the note it adds when a reply's interface cannot be shown.
 */
export interface HostChat {
  readonly messages: readonly HostMessage[];
  /** A reply is on its way. */
  readonly busy: boolean;
  send(text: string): void;
  sendAction(action: HostAction): void;
  notify(text: string): void;
}

/** What a host-chat integration gets: the host's chat and the host's own bubble for a text part. */
export interface KitHostChatProps {
  readonly chat: HostChat;
  readonly RegularMessage: ComponentType<{
    readonly role: HostMessage["role"];
    readonly part: HostTextPart;
  }>;
}

interface KitIntegrationBase {
  readonly slug: string;
  readonly title: string;
  /** What the page shows and what to try. */
  readonly summary: string;
  /** What Live mode needs from the server. */
  readonly live: string;
  /** Where `source` lives, shown above it. */
  readonly file: string;
  readonly source: string;
  /** Passed to the kit's script for this page's Scripted mode. */
  readonly scriptOptions?: ScriptOptions;
  /** false: the server has only /prompt and /action (a minimal server). */
  readonly optionalEndpoints: boolean;
}

/**
 * One Integration page: how a host wires the kit in, with the readable source of what runs. A `page` draws
 * everything itself from the connection; a `host-chat` renders only the messages of the shell's host chat.
 */
export type KitIntegration =
  | (KitIntegrationBase & {
      readonly kind: "page";
      readonly Demo: ComponentType<KitIntegrationProps>;
    })
  | (KitIntegrationBase & {
      readonly kind: "host-chat";
      readonly Demo: ComponentType<KitHostChatProps>;
    });
