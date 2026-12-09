import { useDeferredValue, useMemo } from "react";
import { Block } from "../components/block.tsx";
import { HighlightedCode } from "../code/highlight.tsx";
import { useKit } from "../state/use-kit.ts";
import { useContextSelection, useOutput } from "./context-store.ts";
import { finalOutput } from "./final-output.ts";
import { ItemCards } from "./item-cards.tsx";
import { SelectionPanel } from "./selection-panel.tsx";
import { TopBar } from "./top-bar.tsx";
import { useCounter } from "./use-counter.ts";

/**
 * `/llm-context`: the context builder (PG-26). Checkboxes choose what the model receives, a card shows each chosen
 * item, and the exact assembled text with its token count sits below; the selection is for copying only.
 */
export function LlmContextPage() {
  const kit = useKit();
  const { selection, change, reset } = useContextSelection(kit);
  const [output, setOutput] = useOutput();
  const final = useMemo(() => finalOutput(kit, selection, output), [kit, selection, output]);
  const counter = useCounter();
  const text = useDeferredValue(final.text);
  const tokens = useMemo(() => counter?.count(text), [counter, text]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TopBar
        kitLabel={kit.label}
        output={output}
        onOutput={setOutput}
        final={final}
        tokens={tokens}
      />
      <div className="grid min-h-0 flex-1 grid-cols-[300px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)]">
        <div className="min-h-0 overflow-auto border-r p-5">
          <SelectionPanel
            kit={kit}
            selection={selection}
            output={output}
            onChange={change}
            onReset={reset}
          />
        </div>
        <div className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 overflow-auto p-5">
          <ItemCards kit={kit} selection={selection} output={output} />
          <Block
            data-testid="final-output"
            className="overflow-clip rounded-lg border bg-card"
            title={
              <>
                <span className="font-medium">Final output</span>
                <span className="text-[11px] text-muted-foreground">{final.file}</span>
              </>
            }
            copy={final.text}
            copyLabel="Copy final output"
          >
            <div className="max-h-[640px] overflow-auto">
              <HighlightedCode code={final.text} lang={final.lang} wrap />
            </div>
          </Block>
        </div>
      </div>
    </div>
  );
}
