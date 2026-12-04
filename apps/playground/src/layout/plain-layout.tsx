import type {
  KitBubbleProps,
  KitChatContainerProps,
  KitLayout,
  KitPreviewPageProps,
  KitSettings,
} from "@agentic-ui/kit-settings";

function PlainBubble({ role, children, testId }: KitBubbleProps) {
  return (
    <div
      data-role={role}
      data-testid={testId}
      style={{
        alignSelf: role === "user" ? "flex-end" : "flex-start",
        maxWidth: "85%",
        overflowWrap: "anywhere",
        whiteSpace: "pre-wrap",
      }}
    >
      {children}
    </div>
  );
}

/** The plain piece of each layout file, for a kit that leaves it out: the kit's provider and nothing else. */
export function plainLayout({ Provider }: KitSettings): Required<KitLayout> {
  return {
    PreviewPage: ({ children }: KitPreviewPageProps) => (
      <Provider>
        <div data-testid="preview-root">{children}</div>
      </Provider>
    ),
    ChatContainer: ({
      children,
      empty,
      busy,
      Scroll,
      emptyHint,
      endRef,
    }: KitChatContainerProps) => (
      <Provider>
        <Scroll fill={empty}>
          {empty ? emptyHint : null}
          <div
            data-testid="host-messages"
            style={{
              display: empty ? "none" : "flex",
              flexDirection: "column",
              gap: 8,
              padding: 16,
            }}
          >
            {children}
            {busy ? (
              <PlainBubble role="assistant" testId="host-busy">
                …
              </PlainBubble>
            ) : null}
            <div ref={endRef} data-chat-end />
          </div>
        </Scroll>
      </Provider>
    ),
    Bubble: PlainBubble,
  };
}
