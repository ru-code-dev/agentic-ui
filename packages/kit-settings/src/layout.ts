import type { ComponentType, ReactNode, Ref } from "react";

/** The A2UI result of a preview, already rendered: the kit's page wraps it. */
export interface KitPreviewPageProps {
  readonly children: ReactNode;
}

/** One text bubble of a chat. */
export interface KitBubbleProps {
  readonly role: "user" | "assistant";
  readonly children: ReactNode;
  readonly testId?: string | undefined;
}

/** What the playground hands the kit's own-chat container: the messages and ready-made pieces. */
export interface KitChatContainerProps {
  /** The chat's messages (the kit's integration code). */
  readonly children: ReactNode;
  readonly empty: boolean;
  /** A reply is on its way. */
  readonly busy: boolean;
  /** The playground's scroll area; `fill` stretches its content over it. */
  readonly Scroll: ComponentType<{ readonly children: ReactNode; readonly fill: boolean }>;
  /** The playground's hint for an empty chat. */
  readonly emptyHint: ReactNode;
  /** Goes on the marker at the end of the messages: the chat follows its end through it. */
  readonly endRef: Ref<HTMLDivElement>;
}

/**
 * The elements between a playground panel and the A2UI result, owned by the kit (plain files the kit's owner edits);
 * a piece the kit leaves out gets the playground's plain default.
 */
export interface KitLayout {
  /** The whole `/preview` page inside the device frame: page CSS, provider, every element around the result. */
  readonly PreviewPage?: ComponentType<KitPreviewPageProps>;
  /** The own-chat container an integration mounts into: provider, scroll area, message column, busy line, hint. */
  readonly ChatContainer?: ComponentType<KitChatContainerProps>;
  /** One text bubble, in the own-chat pages and the Agent page's chat column. */
  readonly Bubble?: ComponentType<KitBubbleProps>;
}
