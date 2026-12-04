import type { KitSurface } from "@agentic-ui/kit-settings";
import { Activity, Braces, Database } from "lucide-react";
import { HighlightedCode } from "../code/highlight.tsx";
import { Block } from "../components/block.tsx";
import { Button } from "../components/ui/button.tsx";
import { plural } from "../lib/plural.ts";
import { useDataModels } from "../agent/use-data-models.ts";
import { EmptyHint } from "../workspace/panels/empty-hint.tsx";
import type { LoggedCall } from "./connection.ts";

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
const COPY = "Копировать";
const json = (value: unknown) => JSON.stringify(value, null, 2) ?? "—";

/** Every request of the demo (method, endpoint, body) and its answer (status, body), newest first, each a block. */
export function EventsTab({ calls, clear }: { calls: readonly LoggedCall[]; clear: () => void }) {
  if (calls.length === 0)
    return (
      <EmptyHint
        icon={Activity}
        title="Запросов пока нет"
        hint="Отправьте сообщение или нажмите кнопку в интерфейсе: здесь появятся запросы и ответы."
      />
    );
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between border-b px-4 py-1.5 text-[12px] text-muted-foreground">
        <span data-testid="integration-event-count">
          {plural(calls.length, ["запрос", "запроса", "запросов"])}
        </span>
        <Button size="xs" variant="ghost" onClick={clear}>
          Очистить
        </Button>
      </div>
      <ol>
        {calls.toReversed().map(({ id, ...call }) => (
          <li key={id}>
            <Block
              data-testid="integration-event"
              data-request={call.request}
              data-status={call.status}
              copy={json(call)}
              copyLabel={COPY}
              title={
                <span className="font-mono">
                  <span className="text-muted-foreground">{time(call.time)}</span> {call.request} →{" "}
                  <span data-testid="integration-event-status">{call.status}</span>
                </span>
              }
            >
              <h3 className="px-4 pt-2 font-mono text-[11px] text-muted-foreground">Запрос</h3>
              <HighlightedCode code={json(call.body)} lang="json" wrap />
              <h3 className="px-4 pt-2 font-mono text-[11px] text-muted-foreground">Ответ</h3>
              <HighlightedCode code={json(call.reply)} lang="json" wrap />
            </Block>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The live data model of every surface of the demo, each a block. */
export function DataModelTab({ surfaces }: { surfaces: readonly KitSurface[] }) {
  const models = useDataModels(surfaces);
  const ids = Object.keys(models);
  if (ids.length === 0)
    return (
      <EmptyHint
        icon={Database}
        title="Поверхностей пока нет"
        hint="Модель данных каждой поверхности демо появится здесь, вместе с вводом в поля."
      />
    );
  return (
    <div>
      {ids.map((id) => (
        <Block
          key={id}
          data-testid="integration-data-model"
          data-surface-id={id}
          copy={json(models[id])}
          copyLabel={COPY}
          title={<span className="font-mono text-muted-foreground">{id}</span>}
        >
          <HighlightedCode code={json(models[id])} lang="json" wrap />
        </Block>
      ))}
    </div>
  );
}

/** The server's answers to /prompt and /action exactly as they came, oldest first, each a block. */
export function JsonTab({ calls }: { calls: readonly LoggedCall[] }) {
  const answers = calls.filter(
    (call) => call.status === 200 && /^POST \/(prompt|action)$/.test(call.request),
  );
  if (answers.length === 0)
    return (
      <EmptyHint
        icon={Braces}
        title="Ответов пока нет"
        hint="Ответы сервера на /prompt и /action появятся здесь как есть."
      />
    );
  return (
    <div data-testid="integration-json">
      {answers.map((call) => (
        <Block
          key={call.id}
          data-testid="integration-answer"
          copy={json(call.reply)}
          copyLabel={COPY}
          title={
            <span className="font-mono">
              <span className="text-muted-foreground">{time(call.time)}</span> {call.request}
            </span>
          }
        >
          <HighlightedCode code={json(call.reply)} lang="json" wrap />
        </Block>
      ))}
    </div>
  );
}
