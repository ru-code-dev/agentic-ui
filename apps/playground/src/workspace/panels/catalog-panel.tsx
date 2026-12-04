import { Blocks } from "lucide-react";
import { useMemo, useState } from "react";
import { HighlightedCode } from "../../code/highlight.tsx";
import { Block } from "../../components/block.tsx";
import { CopyButton } from "../../components/copy-button.tsx";
import { useKit } from "../../state/use-kit.ts";
import type { Analysis } from "../use-analysis.ts";
import { EmptyHint } from "./empty-hint.tsx";
import { usedComponents } from "./used-components.ts";

const json = (value: unknown) => JSON.stringify(value, null, 2);

/** The messages of the buffer's latest text that parsed: the list stays put while an edit is half typed. */
function useParsedMessages(analysis: Analysis, buffer: string): readonly unknown[] {
  const parsed = analysis.parse.ok ? analysis.parse.messages : undefined;
  const [kept, setKept] = useState({ buffer, messages: parsed ?? [] });
  const messages = parsed ?? (kept.buffer === buffer ? kept.messages : []);
  if (kept.buffer !== buffer || kept.messages !== messages) setKept({ buffer, messages });
  return messages;
}

/**
 * The catalog components the active buffer's JSON uses, each once, in order of first use: a collapsed block per
 * component that opens to its schema from catalog.json, with copy buttons for one schema, the used ones, and the
 * whole catalog (PG-13).
 */
export function CatalogPanel({ analysis, buffer }: { analysis: Analysis; buffer: string }) {
  const kit = useKit();
  const messages = useParsedMessages(analysis, buffer);
  const catalog = useMemo(() => kit.catalog.toJson(), [kit]);
  const used = useMemo(
    () => usedComponents(messages, catalog.components as Record<string, unknown>),
    [messages, catalog],
  );
  const fullCatalog = useMemo(() => json(catalog), [catalog]);
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 border-b px-4 py-1.5">
        <span className="text-[12px] text-muted-foreground">{used.length} used</span>
        <span className="ml-auto flex items-center gap-1">
          <CopyButton
            label="Copy used"
            text={json(Object.fromEntries(used.map(({ name, schema }) => [name, schema])))}
          >
            Copy used
          </CopyButton>
          <CopyButton label="Copy full catalog" text={fullCatalog}>
            Copy full catalog
          </CopyButton>
        </span>
      </div>
      {used.length === 0 ? (
        <EmptyHint
          icon={Blocks}
          title="No components used"
          hint="The components of the JSON in the editor appear here, each once, in order of first use."
        />
      ) : (
        <div data-testid="catalog-used">
          {used.map(({ name, schema }) => (
            <Block
              key={name}
              data-testid="catalog-block"
              copy={json(schema)}
              copyLabel={`Copy ${name} schema`}
              title={<span className="font-mono">{name}</span>}
            >
              <HighlightedCode code={json(schema)} lang="json" wrap />
            </Block>
          ))}
        </div>
      )}
    </div>
  );
}
