import { Spinner as ChakraSpinner, type SpinnerProps } from "@chakra-ui/react";
import type { KitChatContainerProps } from "@agentic-ui/kit-settings";
import type { ComponentType, CSSProperties } from "react";
import { LightProvider } from "../light-provider.tsx";
import { Bubble } from "./bubble.tsx";

const CSS = `
.atomic-messages > :not([data-role], [role="alert"], [data-chat-end]) {
  display: block !important;
  align-self: flex-start;
  width: 100%;
  overflow: hidden;
  border: 1px solid rgba(0, 0, 0, 0.09);
  border-radius: 12px;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}
.atomic-messages > [role="alert"] {
  align-self: flex-start;
  max-width: 85%;
  margin: 0;
  padding: 8px 14px;
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 16px 16px 16px 6px;
  background: rgba(239, 68, 68, 0.07);
  color: #dc2626;
  font-size: 12.5px;
  line-height: 1.6;
}
`;

const Spinner: ComponentType<Omit<SpinnerProps, "as">> = ChakraSpinner;

const COLUMN: CSSProperties = { flexDirection: "column", gap: 12, padding: "20px 16px" };

/** The own-chat container an integration mounts into: provider, scroll area, message column, busy line, hint. */
export function ChatContainer({
  children,
  empty,
  busy,
  Scroll,
  emptyHint,
  endRef,
}: KitChatContainerProps) {
  return (
    <LightProvider>
      <style>{CSS}</style>
      <Scroll fill={empty}>
        {empty ? emptyHint : null}
        <div
          className="atomic-messages"
          data-testid="host-messages"
          style={{ ...COLUMN, display: empty ? "none" : "flex" }}
        >
          {children}
          {busy ? (
            <Bubble role="assistant" testId="host-busy">
              <Spinner size="xs" label="" mr={2} />
              Хост ждёт ответа…
            </Bubble>
          ) : null}
          <div ref={endRef} data-chat-end />
        </div>
      </Scroll>
    </LightProvider>
  );
}
