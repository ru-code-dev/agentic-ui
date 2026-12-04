import type { ModelInfo } from "../agent/client.ts";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select.tsx";

/** SV-C25: the chat's model from GET /models, the same control in every playground chat. */
export function ModelPicker({
  list,
  current,
  pending,
  error,
  disabled,
  choose,
}: {
  list: readonly ModelInfo[];
  current: string;
  pending: boolean;
  error: string | undefined;
  disabled: boolean;
  choose: (id: string) => void;
}) {
  const name = (id: string) => list.find((model) => model.id === id)?.name ?? id;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Select
        value={current}
        onValueChange={(value) => choose(String(value))}
        disabled={disabled || pending}
      >
        <SelectTrigger size="sm" className="h-7 w-36 min-w-0 text-[12.5px]" aria-label="Модель">
          <SelectValue>{(value: string) => name(value)}</SelectValue>
        </SelectTrigger>
        <SelectPopup>
          {list.map((model) => (
            <SelectItem key={model.id} value={model.id}>
              <span className="flex w-full flex-col">
                {model.name}
                {model.description ? (
                  <span className="text-[11px] text-muted-foreground">{model.description}</span>
                ) : null}
              </span>
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
      {pending ? (
        <span data-testid="model-pending" className="shrink-0 text-[12px] text-muted-foreground">
          применяю…
        </span>
      ) : null}
      {error === undefined ? null : (
        <span
          role="alert"
          data-testid="model-error"
          title={error}
          className="min-w-0 truncate text-[12px] text-destructive"
        >
          {error}
        </span>
      )}
    </span>
  );
}
