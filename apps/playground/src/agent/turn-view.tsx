import type { UseChat } from "./use-chat.ts";
import type { ChatTurn, TurnResult, TurnState } from "./chat-state.ts";
import { Bot, RotateCcw, Zap } from "lucide-react";
import { Badge } from "../components/ui/badge.tsx";
import { Button } from "../components/ui/button.tsx";
import { useLayout } from "../layout/use-layout.ts";
import { ProblemCard } from "./problem-card.tsx";
import { elapsedLabel } from "./progress-text.ts";

/** SV-C27: every turn state has its own badge (a text-only reply is not "Интерфейс готов"). */
const STATUS: Record<
  TurnState,
  { label: string; variant: "success" | "warning" | "outline" | "error" }
> = {
  ui: { label: "Интерфейс готов", variant: "success" },
  text: { label: "Ответ текстом", variant: "outline" },
  "failed-ui": { label: "Не удалось построить интерфейс", variant: "warning" },
  cancelled: { label: "Отменено", variant: "outline" },
  error: { label: "Ошибка запроса", variant: "error" },
  rejected: { label: "Интерфейс отклонён страницей", variant: "error" },
};

function Result({ result, modelName }: { result: TurnResult; modelName: string | undefined }) {
  const { Bubble } = useLayout();
  const status = STATUS[result.state];
  const details = [
    result.attempts > 0 ? `попыток: ${result.attempts}` : undefined,
    elapsedLabel(result.durationMs),
    modelName,
  ].filter(Boolean);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Bot className="size-3.5 text-muted-foreground" aria-hidden />
        <Badge variant={status.variant} data-testid="turn-status">
          {status.label}
        </Badge>
        <span className="text-[11.5px] text-muted-foreground tabular-nums">
          {details.join(" · ")}
        </span>
      </div>
      {result.text === "" ? null : <Bubble role="assistant">{result.text}</Bubble>}
      {result.problem === undefined ? null : <ProblemCard problem={result.problem} />}
      {result.errors.length === 0 ? null : (
        <details className="text-[12px]">
          <summary className="cursor-pointer text-muted-foreground">
            Последние ошибки ({result.errors.length})
            {result.reason === undefined ? "" : ` · ${result.reason}`}
          </summary>
          <ul className="mt-1 flex flex-col gap-1 pl-4 font-mono text-[11.5px] text-muted-foreground">
            {result.errors.map((error) => (
              <li key={error} className="list-disc break-words">
                {error}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** One turn of the chat: the user's prompt or action, then the agent's outcome. */
export function TurnView({ turn, last, chat }: { turn: ChatTurn; last: boolean; chat: UseChat }) {
  const { request, result } = turn;
  const { Bubble } = useLayout();
  const modelName = chat.models?.list.find((m) => m.id === turn.model)?.name ?? turn.model;
  return (
    <div className="flex flex-col gap-2.5" data-testid="chat-turn">
      <Bubble role="user" testId="turn-request">
        {request.kind === "prompt" ? (
          <p
            className="line-clamp-6 whitespace-pre-wrap"
            data-testid={request.repair ? "repair-request" : undefined}
          >
            {request.repair ? (
              <span className="font-medium text-muted-foreground">Автоисправление: </span>
            ) : null}
            {request.text}
          </p>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-1.5">
            <Zap className="size-3.5 self-center text-brand" aria-hidden />
            Действие <span className="font-mono text-[12px]">{request.name}</span>
            <span className="text-[12px] text-muted-foreground">({request.surfaceId})</span>
          </p>
        )}
      </Bubble>
      {result === undefined ? null : (
        <div className="flex min-w-0 flex-col items-start gap-1.5" data-testid="turn-result">
          <Result result={result} modelName={modelName} />
          {last && (result.state === "error" || result.state === "rejected") ? (
            <Button size="xs" variant="outline" onClick={() => void chat.retry()}>
              <RotateCcw />
              Повторить
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
