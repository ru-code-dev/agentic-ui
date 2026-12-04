import { Activity, Trash2 } from "lucide-react";
import { HighlightedCode } from "../../code/highlight.tsx";
import { Block } from "../../components/block.tsx";
import { Badge } from "../../components/ui/badge.tsx";
import { Button } from "../../components/ui/button.tsx";
import type { LoggedEvent } from "../../state/session-store.ts";
import { EmptyHint } from "./empty-hint.tsx";
import { EVENTS_EN, type EventsText } from "./panel-text.ts";

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

/** Outgoing actions and agent replies (simulated or real), newest first, each a block that opens to its context and data model (PG-11). */
export function EventsPanel({
  events,
  onClear: clear,
  text = EVENTS_EN,
}: {
  events: readonly LoggedEvent[];
  onClear: () => void;
  text?: EventsText;
}) {
  if (events.length === 0) {
    return <EmptyHint icon={Activity} title={text.emptyTitle} hint={text.emptyHint} />;
  }
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between border-b px-4 py-1.5">
        <span className="text-[12px] text-muted-foreground">{text.count(events.length)}</span>
        <Button size="xs" variant="ghost" onClick={clear}>
          <Trash2 />
          {text.clear}
        </Button>
      </div>
      <div data-testid="events-list">
        {events.toReversed().map(({ id, ...event }) => {
          const text = JSON.stringify(event, null, 2);
          return (
            <Block
              key={id}
              data-testid="event-row"
              copy={text}
              title={
                <>
                  <span className="font-mono text-muted-foreground tabular-nums">
                    {time(event.time)}
                  </span>
                  <Badge variant={event.kind === "action" ? "info" : "success"}>{event.kind}</Badge>
                  <span className="font-mono">{event.surfaceId}</span>
                  <span className="truncate font-mono" data-testid="event-name">
                    {event.name}
                  </span>
                </>
              }
            >
              <HighlightedCode code={text} lang="json" wrap />
            </Block>
          );
        })}
      </div>
    </div>
  );
}
