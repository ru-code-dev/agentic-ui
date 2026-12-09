import type { KitBubbleProps } from "@agentic-ui/kit-settings";
import type { CSSProperties } from "react";
import Markdown from "react-markdown";
import remarkBreaks from "remark-breaks";

const BUBBLE: CSSProperties = {
  maxWidth: "85%",
  margin: 0,
  padding: "8px 14px",
  borderRadius: 16,
  color: "#18181b",
  fontSize: 13,
  lineHeight: 1.6,
  overflowWrap: "anywhere",
};

const OF_ROLE: Record<KitBubbleProps["role"], CSSProperties> = {
  user: {
    alignSelf: "flex-end",
    borderBottomRightRadius: 6,
    background: "rgba(99, 102, 241, 0.15)",
    whiteSpace: "pre-wrap",
  },
  assistant: {
    alignSelf: "flex-start",
    borderBottomLeftRadius: 6,
    background: "rgba(24, 24, 27, 0.05)",
  },
};

const MARKDOWN_CSS = `
  .bubble-md > * { margin: 0; }
  .bubble-md > * + * { margin-top: 8px; }
  .bubble-md ul, .bubble-md ol { padding-left: 20px; }
  .bubble-md ul { list-style: disc; }
  .bubble-md ol { list-style: decimal; }
  .bubble-md a { text-decoration: underline; }
  .bubble-md code { padding: 1px 4px; border-radius: 4px; background: rgba(24, 24, 27, 0.08); font-size: 12px; }
  .bubble-md pre { overflow-x: auto; padding: 8px 10px; border-radius: 8px; background: rgba(24, 24, 27, 0.08); }
  .bubble-md pre code { padding: 0; background: none; }
`;

function MarkdownText({ text }: { text: string }) {
  return (
    <>
      <style>{MARKDOWN_CSS}</style>
      <div className="bubble-md">
        <Markdown
          remarkPlugins={[remarkBreaks]}
          disallowedElements={["img"]}
          unwrapDisallowed
          components={{
            a: ({ href, children }) => (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ),
          }}
        >
          {text}
        </Markdown>
      </div>
    </>
  );
}

/** One text bubble of a chat: the user's on the right in a tint (plain text), the assistant's on the left (its Markdown formatted). */
export function Bubble({ role, children, testId }: KitBubbleProps) {
  const text = role === "assistant" && typeof children === "string" ? children : undefined;
  return (
    <div data-role={role} data-testid={testId} style={{ ...BUBBLE, ...OF_ROLE[role] }}>
      {text === undefined ? children : <MarkdownText text={text} />}
    </div>
  );
}
