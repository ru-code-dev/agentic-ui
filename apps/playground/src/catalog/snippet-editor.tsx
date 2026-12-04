import type { KitDemo, KitSettings } from "@agentic-ui/kit-settings";
import { useEffect, useState } from "react";
import { CopyButton } from "../components/copy-button.tsx";
import { Badge } from "../components/ui/badge.tsx";
import { schemaIssue } from "../editor/diagnose.ts";
import { JsonEditor } from "../editor/json-editor.tsx";
import { useAnalysis, type Analysis } from "../workspace/use-analysis.ts";
import { formatSource } from "../workspace/format-source.ts";

export interface Snippet {
  readonly source: string;
  readonly setSource: (source: string) => void;
  readonly analysis: Analysis;
  /** What the preview shows: the last messages the kit's validator accepted. */
  readonly messages: readonly unknown[];
  readonly format: () => void;
  /** Ctrl/Cmd+Enter: the preview renders the messages again from a clean state. */
  readonly rerender: () => void;
}

/** The demo's JSON as an editable source; the preview keeps the last valid messages while an edit is broken. */
export function useSnippet(kit: KitSettings, demo: KitDemo): Snippet {
  const [source, setSource] = useState(() => JSON.stringify(demo.messages, null, 2));
  const [messages, setMessages] = useState(demo.messages);
  const analysis = useAnalysis(source, kit);
  useEffect(() => {
    if (analysis.parse.ok && analysis.issue === undefined) setMessages(analysis.parse.messages);
  }, [analysis]);
  return {
    source,
    setSource,
    analysis,
    messages,
    format: () => setSource(formatSource(source)),
    rerender: () => setMessages((current) => [...current]),
  };
}

function Status({ analysis }: { analysis: Analysis }) {
  if (!analysis.parse.ok)
    return (
      <Badge variant="error" data-testid="snippet-status">
        Invalid JSON · line {analysis.parse.error.line} · {analysis.parse.error.message}
      </Badge>
    );
  if (analysis.issue !== undefined)
    return (
      <Badge variant="warning" data-testid="snippet-status">
        Schema error · line {analysis.issue.line} · {analysis.issue.message}
      </Badge>
    );
  return (
    <Badge variant="success" data-testid="snippet-status">
      Valid
    </Badge>
  );
}

/** The JSON tab of a component page: an editor whose valid content re-renders the live preview above. */
export function SnippetEditor({
  kit,
  snippet,
  title,
}: {
  kit: KitSettings;
  snippet: Snippet;
  title: string;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border bg-panel">
      <div className="flex h-9 shrink-0 items-center gap-3 border-b px-3">
        <span className="truncate font-mono text-[11px] text-muted-foreground uppercase tracking-wide">
          {title}
        </span>
        <span
          className="ml-auto flex min-w-0 items-center gap-2"
          title="Edits re-render the live preview"
        >
          <Status analysis={snippet.analysis} />
          <CopyButton text={snippet.source} label="Copy JSON" />
        </span>
      </div>
      <div className="min-h-0 flex-1" data-testid="snippet-editor">
        <JsonEditor
          key={kit.id}
          mode={kit.theme.mode}
          value={snippet.source}
          onChange={snippet.setSource}
          onFormat={snippet.format}
          onForceRender={snippet.rerender}
          diagnose={schemaIssue(kit.validate)}
        />
      </div>
    </div>
  );
}
