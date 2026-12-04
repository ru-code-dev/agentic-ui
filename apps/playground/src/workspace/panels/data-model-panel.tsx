import { Database } from "lucide-react";
import { useState } from "react";
import { Block } from "../../components/block.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Textarea } from "../../components/ui/textarea.tsx";
import { cn } from "../../lib/utils.ts";
import { EmptyHint } from "./empty-hint.tsx";
import { DATA_MODEL_EN, type DataModelText } from "./panel-text.ts";

/** One surface's live data model: edit the JSON and Apply to send `updateDataModel`. */
function DataModelBlock({
  surfaceId,
  model,
  onApply,
  text,
}: {
  surfaceId: string;
  model: unknown;
  onApply: (surfaceId: string, value: unknown) => void;
  text: DataModelText;
}) {
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const live = JSON.stringify(model, null, 2);
  const apply = () => {
    try {
      onApply(surfaceId, JSON.parse(draft ?? live));
      setDraft(undefined);
      setError(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    }
  };
  return (
    <Block
      data-testid="data-model-block"
      data-surface-id={surfaceId}
      copy={live}
      title={<span className="truncate font-mono">{surfaceId}</span>}
    >
      <div className="flex h-64 min-w-0 flex-col gap-2 p-3">
        <Textarea
          aria-label={text.editorLabel(surfaceId)}
          data-testid="data-model-editor"
          className="min-h-0 flex-1 font-mono text-[12px] leading-relaxed [&_textarea]:h-full"
          value={draft ?? live}
          onChange={(event) => setDraft(event.target.value)}
          spellCheck={false}
        />
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={apply} disabled={draft === undefined}>
            {text.apply}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setDraft(undefined)}
            disabled={draft === undefined}
          >
            {text.revert}
          </Button>
          <span
            className={cn(
              "text-[12px]",
              error ? "text-destructive-foreground" : "text-muted-foreground",
            )}
          >
            {error ?? (draft === undefined ? text.live : text.edited)}
          </span>
        </div>
      </div>
    </Block>
  );
}

/** Live data model per surface, each a block that opens to an editor (PG-10). */
export function DataModelPanel({
  dataModels,
  onApply,
  text = DATA_MODEL_EN,
}: {
  dataModels: Readonly<Record<string, unknown>>;
  onApply: (surfaceId: string, value: unknown) => void;
  text?: DataModelText;
}) {
  const surfaces = Object.keys(dataModels);
  if (surfaces.length === 0) {
    return <EmptyHint icon={Database} title={text.emptyTitle} hint={text.emptyHint} />;
  }
  return (
    <div className="h-full overflow-auto">
      {surfaces.map((surfaceId) => (
        <DataModelBlock
          key={surfaceId}
          surfaceId={surfaceId}
          model={dataModels[surfaceId]}
          onApply={onApply}
          text={text}
        />
      ))}
    </div>
  );
}
