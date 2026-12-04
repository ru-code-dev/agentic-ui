import { SendHorizontal } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { Button } from "../components/ui/button.tsx";
import { Textarea } from "../components/ui/textarea.tsx";
import { cn } from "../lib/utils.ts";

/**
 * The input of every playground chat, pinned under the messages: the bordered text field and, under it, the page's
 * tools, the shortcut hint and the send button; sends with the button or Enter (Shift+Enter inserts a new line).
 */
export function ChatInput({
  value,
  onChange,
  onSend,
  busy,
  label,
  placeholder,
  sendLabel,
  mono = false,
  tools,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  busy: boolean;
  label: string;
  placeholder: string;
  sendLabel: string;
  mono?: boolean;
  tools?: ReactNode;
}) {
  const empty = value.trim() === "";
  const send = () => {
    if (!busy && !empty) onSend();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };
  return (
    <form
      className="shrink-0 border-t bg-background p-3"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <div className="flex flex-col gap-2">
        <Textarea
          aria-label={label}
          placeholder={placeholder}
          className={cn(
            "[&_textarea]:max-h-56 [&_textarea]:min-h-20 [&_textarea]:resize-none [&_textarea]:px-3 [&_textarea]:py-2.5",
            mono && "font-mono text-[12.5px]",
          )}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          spellCheck={!mono}
        />
        <div className="flex items-center gap-2">
          {tools}
          <span className="ml-auto text-[11px] text-muted-foreground">
            Enter — отправить, Shift+Enter — новая строка
          </span>
          <Button size="sm" type="submit" disabled={busy || empty}>
            <SendHorizontal />
            {sendLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
