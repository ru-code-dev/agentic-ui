import type { ReactComponentImplementation } from "@a2ui/react/v0_9";
import type {
  A2uiMessage,
  Catalog,
  ComponentApi,
  FunctionApi,
  MessageProcessor,
} from "@a2ui/web_core/v0_9";
import type { ComponentType, ReactNode } from "react";
import type { KitIntegration, Script, ScriptOptions } from "./integration.ts";
import type { KitLayout } from "./layout.ts";

export type {
  HostA2uiPart,
  HostAction,
  HostChat,
  HostMessage,
  HostPart,
  HostTextPart,
  KitConnection,
  KitHostChatProps,
  KitIntegration,
  KitIntegrationProps,
  KitSurface,
  Script,
  ScriptOptions,
  ScriptReply,
  ScriptRequest,
} from "./integration.ts";

export type {
  KitBubbleProps,
  KitChatContainerProps,
  KitLayout,
  KitPreviewPageProps,
} from "./layout.ts";

export interface KitDemo {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly messages: readonly unknown[];
}

export interface KitMockRule {
  readonly id: string;
  readonly event: string;
  readonly messages: readonly unknown[];
}

export type KitValidation =
  | { readonly ok: true; readonly messages: A2uiMessage[] }
  | { readonly ok: false; readonly errors: string[] };

export interface KitTheme {
  readonly mode: "light" | "dark";
  /** The kit's page background: the backdrop behind its previews. */
  readonly background: string;
}

/** A message processor of the kit's renderer, fed like an agent feeds a surface. */
export interface KitRuntime {
  readonly processor: MessageProcessor<ReactComponentImplementation>;
  /** Applies messages on top of the current state; throws when the processor rejects them. */
  push(messages: readonly unknown[]): void;
  dispose(): void;
}

export type KitApplied =
  | {
      readonly ok: true;
      /** The surfaces the reply created, then the ones it changed in place. */
      readonly surfaceIds: readonly string[];
    }
  | { readonly ok: false; readonly errors: readonly string[] };

/** One chat's surfaces: every reply is checked against what earlier replies left, then applied in place. */
export interface KitChatSurfaces {
  /** The live surfaces, rendered by the kit's renderer; read it again after `undoReply` (a kit may rebuild it). */
  readonly processor: KitRuntime["processor"];
  /** Checks `messages` on top of the chat's surfaces; a valid reply is applied, an invalid one changes nothing. */
  apply(messages: readonly unknown[]): KitApplied;
  /** DEC-064: drops the last applied reply when nothing was applied since, and rebuilds what is shown; false when there is none. */
  undoReply(): boolean;
  /** A host's own data-model edit, checked like a reply; throws the reason (nothing changes then). */
  editDataModel(surfaceId: string, value: unknown): void;
  dispose(): void;
}

export interface KitBadge {
  readonly label: string;
  readonly tone: "outline" | "muted" | "secondary" | "info";
  readonly mono?: boolean;
}

export interface KitPropDoc {
  readonly name: string;
  readonly required: boolean;
  /** Interactive props (two-way, trigger, action) are marked next to the name. */
  readonly kind?: string | undefined;
  readonly type: string;
  /** The accepted values, under the type. */
  readonly values: string;
  readonly description: string;
}

export interface KitSource {
  readonly label: string;
  readonly title: string;
  readonly lang: "json" | "tsx" | "typescript" | "markdown";
  readonly code: string;
}

/** What a component page shows besides the demo: header, props and the kit's own source tabs. */
export interface KitComponentDoc {
  readonly name: string;
  /** The component's URL segment (`/components/<slug>/`), lower-case words joined by `-`: the folder of its sources and the file name of its demo. */
  readonly slug: string;
  readonly description: string;
  readonly tags: readonly KitBadge[];
  readonly cardTags: readonly KitBadge[];
  readonly props: readonly KitPropDoc[];
  readonly sources: readonly KitSource[];
}

/** A few-shot example the context page can add to the prompt. */
export interface KitContextExample {
  readonly id: string;
  readonly name: string;
  /** The list it is shown in on the page. */
  readonly group: string;
  /** What one example of that list is called, in the tag of its card. */
  readonly kind: string;
  readonly messages: readonly unknown[];
}

/** What goes into the prompt: the context page's checkboxes and textarea. */
export interface KitContextSelection {
  readonly messageTypes: boolean;
  readonly styleProps: boolean;
  readonly rules: boolean;
  /** Names of the components the prompt documents. */
  readonly components: readonly string[];
  /** Ids of the examples the prompt shows. */
  readonly examples: readonly string[];
  readonly instructions: string;
}

/** The kit's system prompt as the pieces the context page lets one choose from. */
export interface KitContext {
  /** The selection that gives the prompt the agent server sends. */
  readonly defaults: KitContextSelection;
  /** The prompt text of each fixed piece: the lines the model reads. */
  readonly texts: {
    readonly overview: string;
    readonly messageTypes: string;
    readonly styleProps: string;
    readonly rules: string;
  };
  /** The prompt text of each component, by name, in catalog order. */
  readonly components: Readonly<Record<string, string>>;
  readonly examples: readonly KitContextExample[];
  /** The system prompt for a selection; for `defaults` exactly the one the agent server sends. */
  prompt(selection: KitContextSelection): string;
}

export interface KitProviderProps {
  readonly children: ReactNode;
}

export interface KitSettings {
  readonly id: string;
  readonly label: string;
  readonly catalogId: string;
  /** `<catalogId> sha256:<12 hex>` of the contract, embedded when the kit's package is built: every server answer must name it. */
  readonly contractVersion: string;
  readonly theme: KitTheme;
  readonly catalog: Catalog<ComponentApi, FunctionApi>;
  /** Wraps a preview that sits inside the playground's own page (the catalog cards). */
  readonly Provider: ComponentType<KitProviderProps>;
  readonly layout?: KitLayout;
  readonly validate: (payload: unknown) => KitValidation;
  readonly context: KitContext;
  readonly componentDocs: readonly KitComponentDoc[];
  readonly createRuntime: () => KitRuntime;
  /** A new chat's surfaces (cross-turn updates of earlier surfaces behave as the kit's own state does). */
  readonly createChatSurfaces: () => KitChatSurfaces;
  readonly componentDemos: readonly KitDemo[];
  readonly compositionDemos: readonly KitDemo[];
  readonly mockRules: readonly KitMockRule[];
  readonly integrations: readonly KitIntegration[];
  readonly script: (options?: ScriptOptions) => Script;
}
