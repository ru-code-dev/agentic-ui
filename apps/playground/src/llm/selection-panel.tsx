import type { KitContextSelection, KitSettings } from "@agentic-ui/kit-settings";
import { Button } from "../components/ui/button.tsx";
import { Checkbox } from "../components/ui/checkbox.tsx";
import { Textarea } from "../components/ui/textarea.tsx";
import { cn } from "../lib/utils.ts";
import { inOutput, type Output, type Piece } from "./final-output.ts";

interface Item {
  readonly id: string;
  readonly label: string;
}

/** The props of an element holding items of one kind: dimmed when the chosen output does not hold them. */
const holding = (output: Output, piece: Piece, className: string) => ({
  "data-in-output": inOutput(output, piece),
  className: cn(className, !inOutput(output, piece) && "opacity-50"),
});

function Group({
  title,
  items,
  chosen,
  onChange,
  held,
}: {
  title: string;
  items: readonly Item[];
  chosen: readonly string[];
  onChange: (ids: readonly string[]) => void;
  held: { readonly output: Output; readonly piece: Piece };
}) {
  const count = items.filter((item) => chosen.includes(item.id)).length;
  return (
    <fieldset {...holding(held.output, held.piece, "flex flex-col gap-1.5")} aria-label={title}>
      <div className="flex items-center justify-between">
        <span className="font-medium text-[12px] text-muted-foreground">
          {title} ({count}/{items.length})
        </span>
        <div className="flex gap-1">
          <Button
            size="xs"
            variant="ghost"
            aria-label={`All ${title}`}
            onClick={() => onChange(items.map((item) => item.id))}
          >
            All
          </Button>
          <Button
            size="xs"
            variant="ghost"
            aria-label={`None ${title}`}
            onClick={() => onChange([])}
          >
            None
          </Button>
        </div>
      </div>
      {items.map((item) => (
        <label key={item.id} className="flex items-center gap-2 text-[12.5px]">
          <Checkbox
            checked={chosen.includes(item.id)}
            onCheckedChange={(checked) =>
              onChange(
                checked === true ? [...chosen, item.id] : chosen.filter((id) => id !== item.id),
              )
            }
          />
          {item.label}
        </label>
      ))}
    </fieldset>
  );
}

const RESET_HINT =
  'Back to the selection the server starts from. The server adds its own "Reply transport" section to its system prompt, which is not part of this page.';

const PIECES = [
  { key: "messageTypes", label: "Message types" },
  { key: "styleProps", label: "Style props" },
  { key: "rules", label: "Rules" },
] as const;

/**
 * The checkboxes and the textarea that choose what goes into the context; what the chosen `output` does not hold
 * (everything but the components in Catalog JSON) is dimmed, with a line that says so.
 */
export function SelectionPanel({
  kit,
  selection,
  output,
  onChange,
  onReset,
}: {
  kit: KitSettings;
  selection: KitContextSelection;
  output: Output;
  onChange: (patch: Partial<KitContextSelection>) => void;
  onReset: () => void;
}) {
  const { components, examples } = kit.context;
  const names = Object.keys(components);
  const groups = [...new Set(examples.map((example) => example.group))];
  return (
    <aside className="flex flex-col gap-5" aria-label="Context selection">
      {inOutput(output, "text") ? null : (
        <p className="text-[12px] text-muted-foreground" data-testid="not-in-output-note">
          Catalog JSON holds only the components: the dimmed items are not in this output.
        </p>
      )}
      <fieldset {...holding(output, "text", "flex flex-col gap-1.5")}>
        <legend className="font-medium text-[12px] text-muted-foreground">Prompt</legend>
        <label className="flex items-center gap-2 text-[12.5px]">
          <Checkbox checked disabled />
          Overview
        </label>
        {PIECES.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-2 text-[12.5px]">
            <Checkbox
              checked={selection[key]}
              onCheckedChange={(checked) => onChange({ [key]: checked === true })}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <Group
        title="Components"
        items={names.map((name) => ({ id: name, label: name }))}
        held={{ output, piece: "component" }}
        chosen={selection.components}
        onChange={(ids) => onChange({ components: ids })}
      />
      {groups.map((group) => {
        const items = examples.filter((example) => example.group === group);
        const own = new Set(items.map((item) => item.id));
        return (
          <Group
            key={group}
            title={`Examples: ${group}`}
            items={items.map((example) => ({ id: example.id, label: example.name }))}
            held={{ output, piece: "example" }}
            chosen={selection.examples.filter((id) => own.has(id))}
            onChange={(ids) =>
              onChange({
                examples: [...selection.examples.filter((id) => !own.has(id)), ...ids],
              })
            }
          />
        );
      })}
      <label {...holding(output, "text", "flex flex-col gap-1.5")}>
        <span className="font-medium text-[12px] text-muted-foreground">Your instructions</span>
        <Textarea
          className="h-24 text-[12.5px]"
          placeholder="Ты — ассистент интернет-банка. Отвечай кратко…"
          value={selection.instructions}
          onChange={(event) => onChange({ instructions: event.target.value })}
          data-testid="llm-instructions"
        />
      </label>
      <Button size="sm" variant="outline" title={RESET_HINT} onClick={onReset}>
        Reset to the server's selection
      </Button>
    </aside>
  );
}
